import fs from 'node:fs';
import path from 'node:path';
import type {
  EngineInstallPhase,
  StartSyzygyInstallRequest,
  SyzygyPackId,
  SyzygyStatusSnapshot,
} from '@rcg/shared';
import { PathGuardError } from '../security/pathGuard';
import type { EngineStore } from '../storage/engineStore';
import { validateInstallDir } from './archiveExtractor';
import { downloadToFile, type DownloadFileOptions } from './safeDownload';

export const SYZYGY_PIECES = ['Q', 'R', 'B', 'N', 'P'] as const;
export const SYZYGY_FILE_RE = /^K[QRBNP]{0,4}vK[QRBNP]{0,4}\.rtb[wz]$/;
export const MAX_SYZYGY_FILE_BYTES = 32 * 1024 * 1024;
const MAX_LOG_LINES = 120;

export const LICHESS_SYZYGY_WDL_BASE = 'https://tablebase.lichess.ovh/tables/standard/3-4-5-wdl';
export const LICHESS_SYZYGY_DTZ_BASE = 'https://tablebase.lichess.ovh/tables/standard/3-4-5-dtz';
export const LICHESS_SYZYGY_UNIFIED_BASE = 'https://tablebase.lichess.ovh/tables/standard/3-4-5';

/** Génère toutes les combinaisons triées de `count` pièces choisies avec remise dans Q > R > B > N > P. */
function combinationsWithReplacement(count: number, startIdx = 0): string[] {
  if (count === 0) return [''];
  const out: string[] = [];
  for (let i = startIdx; i < SYZYGY_PIECES.length; i++) {
    const head = SYZYGY_PIECES[i]!;
    for (const tail of combinationsWithReplacement(count - 1, i)) {
      out.push(`${head}${tail}`);
    }
  }
  return out;
}

function pieceOrderRank(combo: string): number[] {
  return [...combo].map((ch) => SYZYGY_PIECES.indexOf(ch as (typeof SYZYGY_PIECES)[number]));
}

/** Retourne <= 0 si `a` doit précéder ou égaler `b` dans l'ordre canonique Syzygy (Q > R > B > N > P). */
function compareSameLengthCombos(a: string, b: string): number {
  const ra = pieceOrderRank(a);
  const rb = pieceOrderRank(b);
  for (let i = 0; i < ra.length; i++) {
    if (ra[i]! !== rb[i]!) return ra[i]! - rb[i]!;
  }
  return 0;
}

/**
 * Énumère les noms canoniques exacts des tables Syzygy :
 * - `'3-4'` : 5 tables à 3 pièces + 30 tables à 4 pièces = 35 tables (70 fichiers .rtbw/.rtbz)
 * - `'5'`   : 35 tables 4v1 + 75 tables 3v2 = 110 tables (220 fichiers .rtbw/.rtbz)
 */
export function enumerateSyzygyTableNames(pack: SyzygyPackId): string[] {
  const names: string[] = [];
  if (pack === '3-4') {
    // 3 pièces : K+1 vs K (5 tables)
    for (const a of combinationsWithReplacement(1)) {
      names.push(`K${a}vK`);
    }
    // 4 pièces (3v1) : K+2 vs K (15 tables)
    for (const a of combinationsWithReplacement(2)) {
      names.push(`K${a}vK`);
    }
    // 4 pièces (2v2) : K+1 vs K+1 sans doublons symétriques (15 tables)
    const c1 = combinationsWithReplacement(1);
    for (let i = 0; i < c1.length; i++) {
      for (let j = i; j < c1.length; j++) {
        names.push(`K${c1[i]}vK${c1[j]}`);
      }
    }
    return names;
  }

  // 5 pièces (4v1) : K+3 vs K (35 tables)
  for (const a of combinationsWithReplacement(3)) {
    names.push(`K${a}vK`);
  }
  // 5 pièces (3v2) : K+2 vs K+1 (15 * 5 = 75 tables)
  const c2 = combinationsWithReplacement(2);
  const c1 = combinationsWithReplacement(1);
  for (const a of c2) {
    for (const b of c1) {
      if (a.length > b.length || compareSameLengthCombos(a, b) <= 0) {
        names.push(`K${a}vK${b}`);
      }
    }
  }
  return names;
}

export const SYZYGY_3_4_TABLES: readonly string[] = enumerateSyzygyTableNames('3-4');
export const SYZYGY_5_TABLES: readonly string[] = enumerateSyzygyTableNames('5');

export function isSyzygyPackId(v: unknown): v is SyzygyPackId {
  return v === '3-4' || v === '5';
}

function isValidExistingTableFile(filePath: string): boolean {
  try {
    const st = fs.statSync(filePath);
    if (!st.isFile() || st.size < 16) return false;
    const fd = fs.openSync(filePath, 'r');
    const head = Buffer.alloc(16);
    const read = fs.readSync(fd, head, 0, 16, 0);
    fs.closeSync(fd);
    if (read < 16) return false;
    const ascii = head.toString('utf8').trimStart().toLowerCase();
    if (ascii.startsWith('<!doctype') || ascii.startsWith('<html')) return false;
    return true;
  } catch {
    return false;
  }
}

export interface SyzygyInstallerDeps {
  downloadFile: (
    url: string,
    destFile: string,
    opts?: DownloadFileOptions,
  ) => Promise<{ bytesDownloaded: number }>;
}

const DEFAULT_SYZYGY_DEPS: SyzygyInstallerDeps = {
  downloadFile: downloadToFile,
};

export class SyzygyInstallerService {
  private activeDir: string;
  private phase: EngineInstallPhase = 'idle';
  private stepLabel = '';
  private progress: number | null = null;
  private filesCompleted = 0;
  private filesTotal = 0;
  private bytesDownloaded = 0;
  private error: string | undefined;
  private logs: string[] = [];
  private updatedAt = Date.now();
  private abortController: AbortController | null = null;

  constructor(
    private readonly store: EngineStore,
    defaultSyzygyDir: string,
    private readonly deps: SyzygyInstallerDeps = DEFAULT_SYZYGY_DEPS,
  ) {
    this.activeDir = path.resolve(defaultSyzygyDir);
    // Si un moteur Stockfish a déjà un SyzygyPath valide, on s'aligne dessus au démarrage
    const existingOpt = this.store
      .list()
      .map((e) => e.options?.SyzygyPath)
      .find((p): p is string => typeof p === 'string' && p.trim().length > 0);
    if (existingOpt) {
      const firstSegment = existingOpt.split(path.delimiter)[0]?.trim();
      if (firstSegment && path.isAbsolute(firstSegment) && fs.existsSync(firstSegment)) {
        this.activeDir = path.resolve(firstSegment);
      }
    }
  }

  getSnapshot(): SyzygyStatusSnapshot {
    const counts = this.scanDirectory(this.activeDir);
    const configuredEngineIds = this.store
      .list()
      .filter((e) => {
        const opt = e.options?.SyzygyPath;
        if (!opt) return false;
        return opt
          .split(path.delimiter)
          .map((s) => path.resolve(s.trim()))
          .includes(this.activeDir);
      })
      .map((e) => e.id);

    return {
      syzygyDir: this.activeDir,
      present3to4Tables: counts.present3to4,
      total3to4Tables: SYZYGY_3_4_TABLES.length,
      present5Tables: counts.present5,
      total5Tables: SYZYGY_5_TABLES.length,
      totalFiles: counts.totalFiles,
      configuredEngineIds,
      phase: this.phase,
      stepLabel: this.stepLabel,
      progress: this.progress,
      filesCompleted: this.filesCompleted,
      filesTotal: this.filesTotal,
      bytesDownloaded: this.bytesDownloaded,
      ...(this.error ? { error: this.error } : {}),
      logs: [...this.logs],
      updatedAt: this.updatedAt,
    };
  }

  private scanDirectory(dir: string): { present3to4: number; present5: number; totalFiles: number } {
    if (!fs.existsSync(dir)) {
      return { present3to4: 0, present5: 0, totalFiles: 0 };
    }
    let entries: string[];
    try {
      entries = fs.readdirSync(dir);
    } catch {
      return { present3to4: 0, present5: 0, totalFiles: 0 };
    }
    const validFiles = new Set(entries.filter((f) => SYZYGY_FILE_RE.test(f)));
    let present3to4 = 0;
    for (const tbl of SYZYGY_3_4_TABLES) {
      if (validFiles.has(`${tbl}.rtbw`) && validFiles.has(`${tbl}.rtbz`)) present3to4++;
    }
    let present5 = 0;
    for (const tbl of SYZYGY_5_TABLES) {
      if (validFiles.has(`${tbl}.rtbw`) && validFiles.has(`${tbl}.rtbz`)) present5++;
    }
    return { present3to4, present5, totalFiles: validFiles.size };
  }

  /** Branche non destructivement `SyzygyPath` sur tous les moteurs Stockfish (et UCI compatibles). */
  configureExistingDirectory(rawDir: string): SyzygyStatusSnapshot {
    const safeDir = validateInstallDir(rawDir);
    if (!fs.existsSync(safeDir) || !fs.statSync(safeDir).isDirectory()) {
      throw new PathGuardError(`Dossier Syzygy introuvable : ${safeDir}`);
    }
    this.activeDir = safeDir;
    this.wireEnginesToDir(safeDir);
    this.updatedAt = Date.now();
    return this.getSnapshot();
  }

  private wireEnginesToDir(dir: string): number {
    let wired = 0;
    for (const eng of this.store.list()) {
      const supportsSyzygy =
        eng.dialect === 'stockfish' ||
        /stockfish/i.test(eng.name) ||
        typeof eng.options?.SyzygyPath === 'string';
      if (!supportsSyzygy) continue;
      const currentOpt = eng.options?.SyzygyPath?.trim();
      const segments = currentOpt
        ? currentOpt
            .split(path.delimiter)
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
      if (!segments.map((s) => path.resolve(s)).includes(dir)) {
        const merged = [dir, ...segments].join(path.delimiter);
        this.store.update(eng.id, {
          options: {
            ...(eng.options ?? {}),
            SyzygyPath: merged,
          },
        });
      }
      wired++;
    }
    return wired;
  }

  private appendLog(line: string): void {
    this.logs.push(line);
    if (this.logs.length > MAX_LOG_LINES) {
      this.logs.splice(0, this.logs.length - MAX_LOG_LINES);
    }
  }

  cancel(): boolean {
    if (!this.abortController) return false;
    this.abortController.abort(new Error('Téléchargement Syzygy annulé'));
    return true;
  }

  startInstall(req: StartSyzygyInstallRequest): SyzygyStatusSnapshot {
    if (this.abortController) {
      throw new PathGuardError('Un téléchargement Syzygy est déjà en cours');
    }
    const packs: SyzygyPackId[] =
      req.packs && req.packs.length > 0 ? [...new Set(req.packs)] : ['3-4'];
    if (!packs.every(isSyzygyPackId)) {
      throw new PathGuardError('Pack Syzygy invalide (attendus : 3-4, 5)');
    }
    const targetDir = req.targetDir?.trim()
      ? validateInstallDir(req.targetDir)
      : validateInstallDir(this.activeDir);

    this.activeDir = targetDir;
    const tables: string[] = [];
    if (packs.includes('3-4')) tables.push(...SYZYGY_3_4_TABLES);
    if (packs.includes('5')) tables.push(...SYZYGY_5_TABLES);

    const fileNames: string[] = [];
    for (const tbl of tables) {
      fileNames.push(`${tbl}.rtbw`, `${tbl}.rtbz`);
    }

    this.phase = 'downloading';
    this.stepLabel = `Préparation de ${fileNames.length} fichiers Syzygy…`;
    this.progress = 0;
    this.filesCompleted = 0;
    this.filesTotal = fileNames.length;
    this.bytesDownloaded = 0;
    this.error = undefined;
    this.logs = [];
    this.updatedAt = Date.now();

    const controller = new AbortController();
    this.abortController = controller;

    void this.runDownloadLoop(targetDir, fileNames, controller.signal);
    return this.getSnapshot();
  }

  private async downloadSingleTableFile(
    targetDir: string,
    fileName: string,
    signal: AbortSignal,
  ): Promise<{ skipped: boolean; bytes: number }> {
    if (!SYZYGY_FILE_RE.test(fileName)) {
      throw new Error(`Nom de table Syzygy refusé : ${fileName}`);
    }
    const dest = path.join(targetDir, fileName);
    if (isValidExistingTableFile(dest)) {
      return { skipped: true, bytes: 0 };
    }

    const isWdl = fileName.endsWith('.rtbw');
    const primaryUrl = `${isWdl ? LICHESS_SYZYGY_WDL_BASE : LICHESS_SYZYGY_DTZ_BASE}/${fileName}`;
    const fallbackUrl = `${LICHESS_SYZYGY_UNIFIED_BASE}/${fileName}`;

    let dlBytes = 0;
    try {
      const r = await this.deps.downloadFile(primaryUrl, dest, {
        signal,
        maxBytes: MAX_SYZYGY_FILE_BYTES,
      });
      dlBytes = r.bytesDownloaded;
    } catch (primaryErr) {
      if (signal.aborted) throw primaryErr;
      const r2 = await this.deps.downloadFile(fallbackUrl, dest, {
        signal,
        maxBytes: MAX_SYZYGY_FILE_BYTES,
      });
      dlBytes = r2.bytesDownloaded;
    }

    if (!isValidExistingTableFile(dest)) {
      try {
        fs.rmSync(dest, { force: true });
      } catch {
        /* noop */
      }
      throw new Error(`Fichier Syzygy invalide ou tronqué reçu pour ${fileName}`);
    }

    return { skipped: false, bytes: dlBytes };
  }

  private async runDownloadLoop(
    targetDir: string,
    fileNames: readonly string[],
    signal: AbortSignal,
  ): Promise<void> {
    try {
      fs.mkdirSync(targetDir, { recursive: true });
      this.appendLog(`Dossier Syzygy cible : ${targetDir} (${fileNames.length} fichiers)`);

      let cursor = 0;
      let skippedCount = 0;
      const concurrency = 3;

      const worker = async () => {
        while (cursor < fileNames.length) {
          if (signal.aborted) throw new Error('Téléchargement Syzygy annulé');
          const idx = cursor++;
          const fileName = fileNames[idx]!;
          this.stepLabel = `Téléchargement de ${fileName} (${this.filesCompleted + 1}/${fileNames.length})…`;
          this.updatedAt = Date.now();

          const res = await this.downloadSingleTableFile(targetDir, fileName, signal);
          if (res.skipped) skippedCount++;
          this.bytesDownloaded += res.bytes;
          this.filesCompleted++;
          this.progress = Math.round((this.filesCompleted / fileNames.length) * 100);
          this.updatedAt = Date.now();
        }
      };

      await Promise.all(
        Array.from({ length: Math.min(concurrency, fileNames.length) }, () => worker()),
      );

      this.phase = 'verifying';
      this.stepLabel = 'Configuration automatique de SyzygyPath sur Stockfish…';
      this.updatedAt = Date.now();

      const wired = this.wireEnginesToDir(targetDir);
      this.appendLog(
        `Terminé : ${this.filesCompleted} fichiers prêts (${skippedCount} déjà présents), SyzygyPath branché sur ${wired} moteur(s).`,
      );
      this.phase = 'done';
      this.stepLabel = `Tablebases Syzygy prêtes (${this.filesCompleted} fichiers)`;
      this.progress = 100;
      this.updatedAt = Date.now();
    } catch (err) {
      if (signal.aborted) {
        this.phase = 'cancelled';
        this.stepLabel = 'Téléchargement Syzygy annulé';
        this.appendLog('Opération annulée par l’utilisateur.');
      } else {
        this.phase = 'error';
        this.error = err instanceof Error ? err.message : 'Échec du téléchargement Syzygy';
        this.stepLabel = 'Erreur Syzygy';
        this.appendLog(`Erreur : ${this.error}`);
      }
      this.updatedAt = Date.now();
    } finally {
      this.abortController = null;
    }
  }
}
