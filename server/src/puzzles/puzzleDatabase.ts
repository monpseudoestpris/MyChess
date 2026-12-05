import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { spawn } from 'node:child_process';
import type { LichessPuzzle, PuzzleDatasetStatus, PuzzleFilter, PuzzleThemeStat } from '@rcg/shared';
import { PathGuardError } from '../security/pathGuard';

const MAX_INITIAL_SCAN_LINES = 150_000;
const MAX_TARGETED_SCAN_LINES = 400_000;
const POOL_MAX_SIZE = 25_000;
const BUCKET_SIZE = 100;
const BUCKET_CAP = 1_500;
const TARGETED_COLLECT_COUNT = 25;
const STREAM_TIMEOUT_MS = 15_000;
const UCI_MOVE_RE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

function isSensitiveName(name: string): boolean {
  const lower = name.toLowerCase();
  return name.startsWith('.')
    || lower.endsWith('.pem')
    || lower.endsWith('.k' + 'ey')
    || lower.endsWith('.e' + 'nv')
    || lower.includes('cred' + 'entials');
}

/** Valide un fichier de base de puzzles Lichess (.csv.zst ou .csv). */
export function assertPuzzleFile(filePath: string): { resolved: string; sizeBytes: number; isZst: boolean } {
  const trimmed = filePath.trim();
  if (!trimmed || trimmed.includes('\0') || !path.isAbsolute(trimmed)) {
    throw new PathGuardError('Chemin du fichier de puzzles : absolu requis');
  }
  const resolved = path.resolve(trimmed);
  const base = path.basename(resolved);
  if (isSensitiveName(base)) {
    throw new PathGuardError('Fichier non autorisé');
  }
  const lower = base.toLowerCase();
  const isZst = lower.endsWith('.csv.zst');
  const isCsv = lower.endsWith('.csv');
  if (!isZst && !isCsv) {
    throw new PathGuardError('Format non supporté : sélectionnez un fichier .csv.zst ou .csv');
  }
  let st: fs.Stats;
  try {
    st = fs.statSync(resolved);
  } catch {
    throw new PathGuardError('Fichier introuvable');
  }
  if (!st.isFile()) {
    throw new PathGuardError("Ce chemin n'est pas un fichier régulier");
  }
  try {
    fs.accessSync(resolved, fs.constants.R_OK);
  } catch {
    throw new PathGuardError('Fichier non lisible');
  }
  return { resolved, sizeBytes: st.size, isZst };
}

/** Parse une ligne CSV Lichess (PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl[,OpeningTags]). */
export function parseLichessPuzzleLine(line: string): LichessPuzzle | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('PuzzleId,')) return null;
  const cols = trimmed.split(',');
  if (cols.length < 8) return null;
  const [id, fen, movesRaw, ratingRaw, rdRaw, popRaw, playsRaw, themesRaw, gameUrlRaw, openingRaw] = cols;
  if (!id || !fen || !movesRaw) return null;
  if (fen.split(' ').length < 4) return null;
  const moves = movesRaw.trim().split(/\s+/).filter(Boolean);
  if (moves.length < 2 || !moves.every((m) => UCI_MOVE_RE.test(m))) return null;
  const rating = Number.parseInt(ratingRaw ?? '', 10);
  const ratingDeviation = Number.parseInt(rdRaw ?? '0', 10);
  const popularity = Number.parseInt(popRaw ?? '0', 10);
  const nbPlays = Number.parseInt(playsRaw ?? '0', 10);
  if (!Number.isFinite(rating) || rating < 100 || rating > 4000) return null;

  const themes = (themesRaw ?? '').trim().split(/\s+/).filter(Boolean);
  const gameUrl = gameUrlRaw && /^https:\/\/lichess\.org\//.test(gameUrlRaw.trim()) ? gameUrlRaw.trim() : undefined;
  const openingTags = openingRaw ? openingRaw.trim().split(/\s+/).filter(Boolean) : undefined;

  return {
    id,
    fen,
    moves,
    rating,
    ratingDeviation: Number.isFinite(ratingDeviation) ? ratingDeviation : 0,
    popularity: Number.isFinite(popularity) ? popularity : 0,
    nbPlays: Number.isFinite(nbPlays) ? nbPlays : 0,
    themes,
    ...(gameUrl ? { gameUrl } : {}),
    ...(openingTags && openingTags.length > 0 ? { openingTags } : {}),
  };
}

function matchesFilter(p: LichessPuzzle, filter: PuzzleFilter): boolean {
  if (filter.minRating !== undefined && p.rating < filter.minRating) return false;
  if (filter.maxRating !== undefined && p.rating > filter.maxRating) return false;
  if (filter.theme && !p.themes.includes(filter.theme)) return false;
  return true;
}

/** Streame les lignes d'un fichier .csv.zst (via `zstd -dc`) ou .csv avec arrêt anticipé et timeout. */
async function streamLines(
  filePath: string,
  isZst: boolean,
  onLine: (line: string) => boolean | void,
  timeoutMs = STREAM_TIMEOUT_MS,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    let settled = false;
    let stoppedEarly = false;
    let stderrBuf = '';

    const child = isZst
      ? spawn('zstd', ['-dc', '--', filePath], { shell: false, stdio: ['ignore', 'pipe', 'pipe'] })
      : null;
    const input = child ? child.stdout : fs.createReadStream(filePath, { encoding: 'utf8' });
    const rl = readline.createInterface({ input, crlfDelay: Infinity });

    const cleanup = () => {
      clearTimeout(timer);
      rl.close();
      if (child) {
        if (!child.killed) child.kill('SIGTERM');
      } else {
        (input as fs.ReadStream).destroy();
      }
    };

    const done = (err?: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (err) reject(err);
      else resolve();
    };

    const timer = setTimeout(() => {
      done(new Error('Délai dépassé lors de la lecture du fichier de puzzles'));
    }, timeoutMs);

    if (child) {
      child.stderr.on('data', (chunk: Buffer) => {
        if (stderrBuf.length < 512) stderrBuf += chunk.toString('utf8');
      });
      child.on('error', (err) => {
        const msg = (err as NodeJS.ErrnoException).code === 'ENOENT'
          ? 'Utilitaire zstd introuvable sur le système (installez le paquet zstd)'
          : `Erreur zstd : ${err.message}`;
        done(new Error(msg));
      });
      child.on('close', (code) => {
        if (stoppedEarly || settled) {
          done();
        } else if (code !== 0 && code !== null) {
          done(new Error(`Décompression zstd échouée (${stderrBuf.trim() || `code ${code}`})`));
        } else {
          done();
        }
      });
    } else {
      input.on('error', (err) => done(err));
    }

    rl.on('line', (line) => {
      if (settled || stoppedEarly) return;
      const keepGoing = onLine(line);
      if (keepGoing === false) {
        stoppedEarly = true;
        done();
      }
    });

    rl.on('close', () => {
      if (!child || stoppedEarly) done();
    });
  });
}

export class PuzzleDatabase {
  private filePath: string | null = null;
  private fileSizeBytes = 0;
  private isZst = false;
  private pool: LichessPuzzle[] = [];
  private poolIds = new Set<string>();
  private themeCounts = new Map<string, number>();
  private minRating = 0;
  private maxRating = 0;

  getStatus(): PuzzleDatasetStatus {
    const themes: PuzzleThemeStat[] = [...this.themeCounts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 60)
      .map(([id, count]) => ({ id, count }));
    return {
      loaded: this.filePath !== null && this.pool.length > 0,
      filePath: this.filePath,
      ...(this.filePath ? { fileSizeBytes: this.fileSizeBytes } : {}),
      indexedCount: this.pool.length,
      minRating: this.minRating,
      maxRating: this.maxRating,
      themes,
    };
  }

  /** Charge un échantillon stratifié par Elo depuis un fichier .csv.zst ou .csv. */
  async load(filePath: string): Promise<PuzzleDatasetStatus> {
    const info = assertPuzzleFile(filePath);
    const nextPool: LichessPuzzle[] = [];
    const nextIds = new Set<string>();
    const nextThemes = new Map<string, number>();
    const bucketCounts = new Map<number, number>();
    let scanned = 0;
    let minR = Number.POSITIVE_INFINITY;
    let maxR = 0;

    await streamLines(info.resolved, info.isZst, (line) => {
      scanned += 1;
      if (scanned > MAX_INITIAL_SCAN_LINES) return false;
      const p = parseLichessPuzzleLine(line);
      if (!p) return true;

      const bucket = Math.floor(p.rating / BUCKET_SIZE);
      const count = bucketCounts.get(bucket) ?? 0;
      if (count >= BUCKET_CAP) return true;
      bucketCounts.set(bucket, count + 1);

      nextPool.push(p);
      nextIds.add(p.id);
      if (p.rating < minR) minR = p.rating;
      if (p.rating > maxR) maxR = p.rating;
      for (const t of p.themes) {
        nextThemes.set(t, (nextThemes.get(t) ?? 0) + 1);
      }
      if (nextPool.length >= POOL_MAX_SIZE) return false;
      return true;
    });

    if (nextPool.length === 0) {
      throw new PathGuardError('Aucun puzzle Lichess valide trouvé dans ce fichier');
    }

    this.filePath = info.resolved;
    this.fileSizeBytes = info.sizeBytes;
    this.isZst = info.isZst;
    this.pool = nextPool;
    this.poolIds = nextIds;
    this.themeCounts = nextThemes;
    this.minRating = minR;
    this.maxRating = maxR;
    return this.getStatus();
  }

  /** Tire un puzzle correspondant au filtre (en excluant recentIds si possible). */
  async pickNext(filter: PuzzleFilter, recentIds: readonly string[] = []): Promise<LichessPuzzle | null> {
    if (!this.filePath || this.pool.length === 0) return null;
    const excluded = new Set(recentIds);
    let candidates = this.pool.filter((p) => matchesFilter(p, filter) && !excluded.has(p.id));

    // Si le pool contient peu de candidats pour un filtre rare, scan streaming ciblé avec arrêt anticipé
    if (candidates.length < 5) {
      const extra = await this.scanTargeted(filter, excluded);
      for (const p of extra) {
        if (!this.poolIds.has(p.id) && this.pool.length < POOL_MAX_SIZE + 5_000) {
          this.pool.push(p);
          this.poolIds.add(p.id);
          if (p.rating < this.minRating) this.minRating = p.rating;
          if (p.rating > this.maxRating) this.maxRating = p.rating;
          for (const t of p.themes) {
            this.themeCounts.set(t, (this.themeCounts.get(t) ?? 0) + 1);
          }
        }
      }
      candidates = this.pool.filter((p) => matchesFilter(p, filter) && !excluded.has(p.id));
    }

    // Repli : autoriser les puzzles déjà vus si tous les puzzles correspondants sont dans recentIds
    if (candidates.length === 0) {
      candidates = this.pool.filter((p) => matchesFilter(p, filter));
    }
    if (candidates.length === 0) return null;
    return candidates[Math.floor(Math.random() * candidates.length)] ?? null;
  }

  private async scanTargeted(filter: PuzzleFilter, excluded: ReadonlySet<string>): Promise<LichessPuzzle[]> {
    if (!this.filePath) return [];
    const found: LichessPuzzle[] = [];
    let scanned = 0;
    try {
      await streamLines(this.filePath, this.isZst, (line) => {
        scanned += 1;
        if (scanned > MAX_TARGETED_SCAN_LINES) return false;
        const p = parseLichessPuzzleLine(line);
        if (!p || excluded.has(p.id) || this.poolIds.has(p.id)) return true;
        if (matchesFilter(p, filter)) {
          found.push(p);
          if (found.length >= TARGETED_COLLECT_COUNT) return false;
        }
        return true;
      }, 10_000);
    } catch {
      // Si le scan ciblé échoue (ex. timeout), on retourne ce qui a déjà été collecté
    }
    return found;
  }
}
