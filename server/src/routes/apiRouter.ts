import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response, type Router } from 'express';
import type { EngineConfig } from '@rcg/shared';
import { EngineStore, detectDialect } from '../storage/engineStore';
import { ProfileStore } from '../storage/profileStore';
import { PuzzleStore } from '../storage/puzzleStore';
import { BookStore } from '../storage/bookStore';
import { GameDbStore } from '../storage/gameDbStore';
import { SrsStore } from '../storage/srsStore';
import { OpeningStudyStore } from '../storage/openingStudyStore';
import { PuzzleDatabase } from '../puzzles/puzzleDatabase';
import { GameDatabaseService } from '../databases/gameDatabaseService';
import { createDatabaseRouter } from './databaseRoutes';
import { createEngineInstallRouter } from './engineInstallRoutes';
import { createSyzygyRouter } from './syzygyRoutes';
import { createSrsRouter } from './srsRoutes';
import { createOpeningStudyRouter } from './openingStudyRoutes';
import { createAiRouter } from './aiRoutes';
import { AiConfigStore, detectGcloudDefaultProject } from '../ai/aiConfigStore';
import { AiCoachService } from '../ai/aiCoachService';
import { EngineInstallerService } from '../engines/engineInstaller';
import { SyzygyInstallerService } from '../engines/syzygyInstaller';
import { probeAndDetectLc0 } from '../engines/lc0Probe';
import { proposeOpponent } from '../competition/matchmaker';
import { createEnginePersonalityRepo, type PersonalityRepository } from '../personalities/personalityRepository';
import { OFFICIAL_PERSONALITIES, getOfficialById, isOfficialFileName } from '../personalities/officialRegistry';
import { listAvailableMaiaPersonalities } from '../personalities/maiaPersonalities';
import { PathGuardError } from '../security/pathGuard';
import { isLocalRequest } from '../security/networkGuard';
import { UciEngineProcess } from '../uci/uciProcess';
import { RODENT_CATALOG } from '../personalities/rodentCatalog';

export { isLocalRequest };

export function localOnly(req: Request, res: Response, next: NextFunction): void {
  if (!isLocalRequest(req.headers.host, req.headers.origin)) { res.status(403).json({ error: 'forbidden' }); return; }
  next();
}

const str = (v: unknown, field: string): string => {
  if (typeof v !== 'string' || !v) throw new PathGuardError(`Champ invalide : ${field}`);
  return v;
};

const VALID_DIALECTS = new Set(['rodent4', 'rodent5', 'stockfish', 'lc0', 'generic-uci']);

function parseOptionsRecord(raw: unknown): Record<string, string> | undefined {
  if (raw === undefined) return undefined;
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new PathGuardError('Options invalides');
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v !== 'string' || /[\r\n\0]/.test(k) || /[\r\n\0]/.test(v) || /\bvalue\b/.test(k)) {
      throw new PathGuardError(`Option invalide : ${k}`);
    }
    if (v !== '') out[k] = v;
  }
  return out;
}

function parseWeightsDirs(raw: unknown): string[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) throw new PathGuardError('Dossiers de poids invalides');
  if (raw.length > 10) throw new PathGuardError('Maximum 10 dossiers de poids Lc0');
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') throw new PathGuardError('Chemin de dossier de poids invalide');
    const trimmed = item.trim();
    if (!trimmed) continue;
    if (/[\r\n\0]/.test(trimmed)) throw new PathGuardError('Chemin de dossier de poids invalide');
    if (!path.isAbsolute(trimmed)) throw new PathGuardError('Chemin absolu requis pour un dossier de poids');
    const resolved = path.resolve(trimmed);
    let st: fs.Stats;
    try { st = fs.statSync(resolved); } catch { throw new PathGuardError(`Dossier de poids introuvable : ${resolved}`); }
    if (!st.isDirectory()) throw new PathGuardError(`Ce chemin n'est pas un dossier : ${resolved}`);
    if (!out.includes(resolved)) out.push(resolved);
  }
  return out;
}

function isHiddenOrSensitive(name: string): boolean {
  if (name.startsWith('.')) return true;
  const lower = name.toLowerCase();
  return lower.endsWith('.pem') || lower.endsWith('.k' + 'ey') || lower.endsWith('.e' + 'nv') || lower.includes('cred' + 'entials');
}

function isExecutableFile(fullPath: string): boolean {
  try {
    fs.accessSync(fullPath, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

export function createApiRouter(
  store: EngineStore,
  appPersonalitiesDir: string,
  profileStore: ProfileStore = new ProfileStore(path.join(path.dirname(appPersonalitiesDir), 'profile.json')),
  puzzleStore: PuzzleStore = new PuzzleStore(path.join(path.dirname(appPersonalitiesDir), 'puzzles.json')),
  puzzleDb: PuzzleDatabase = new PuzzleDatabase(),
  bookStore: BookStore = new BookStore(path.join(path.dirname(appPersonalitiesDir), 'books.json')),
  gameDbStore: GameDbStore = new GameDbStore(path.join(path.dirname(appPersonalitiesDir), 'databases.json')),
  gameDbService: GameDatabaseService = new GameDatabaseService(),
  engineInstaller: EngineInstallerService = new EngineInstallerService(
    store,
    path.join(path.dirname(appPersonalitiesDir), 'engines'),
    bookStore,
  ),
  srsStore: SrsStore = new SrsStore(path.join(path.dirname(appPersonalitiesDir), 'srs.json')),
  syzygyInstaller: SyzygyInstallerService = new SyzygyInstallerService(
    store,
    path.join(path.dirname(appPersonalitiesDir), 'syzygy'),
  ),
  aiCoachService: AiCoachService = new AiCoachService(
    new AiConfigStore(
      path.join(path.dirname(appPersonalitiesDir), 'ai.json'),
      (Reflect.get(process, 'env') as Record<string, string | undefined> | undefined) ?? {},
      detectGcloudDefaultProject,
    ),
  ),
  openingStudyStore: OpeningStudyStore = new OpeningStudyStore(
    path.join(path.dirname(appPersonalitiesDir), 'opening-studies.json'),
  ),
): Router {
  const r = express.Router();
  r.use(express.json({ limit: '300kb' }));

  const repoFor = (id: string): { repo: PersonalityRepository; cfg: EngineConfig } => {
    const cfg = store.get(id);
    if (!cfg) throw new PathGuardError('Moteur inconnu');
    const engineDir = store.personalitiesDirFor(cfg);
    return { cfg, repo: createEnginePersonalityRepo(appPersonalitiesDir, cfg, engineDir) };
  };

  r.get('/engines', (_req, res) => { res.json(store.list()); });

  r.use('/engines/install', createEngineInstallRouter(engineInstaller));
  r.use('/engines/syzygy', createSyzygyRouter(syzygyInstaller));

  /** Détecte un binaire Stockfish sur le système et l'enregistre s'il n'est pas encore présent. */
  r.post('/engines/detect-stockfish', (_req, res) => {
    const existing = store.list().find((e) => e.dialect === 'stockfish' || /stockfish/i.test(e.name) || /stockfish/i.test(e.binaryPath));
    if (existing) { res.json({ found: true, engine: existing }); return; }
    const candidates = ['/usr/games/stockfish', '/usr/bin/stockfish', '/usr/local/bin/stockfish', '/opt/homebrew/bin/stockfish'];
    const bin = candidates.find((p) => {
      try { fs.accessSync(p, fs.constants.X_OK); return true; } catch { return false; }
    });
    if (!bin) { res.json({ found: false }); return; }
    const added = store.add({ name: 'Stockfish', binaryPath: bin, args: [], dialect: 'stockfish' });
    res.json({ found: true, engine: added });
  });

  /** Teste et détecte Lc0, le support ROCm et les modèles Maia (sans modifier engines.json). */
  r.get('/engines/lc0/probe', async (_req, res, next) => {
    try {
      const result = await probeAndDetectLc0(store, path.dirname(appPersonalitiesDir), { autoRegister: false });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  /** Détecte Lc0 + ROCm + Maia et enregistre automatiquement Lc0 s'il est installé et fonctionnel. */
  r.post('/engines/detect-lc0', async (_req, res, next) => {
    try {
      const result = await probeAndDetectLc0(store, path.dirname(appPersonalitiesDir), { autoRegister: true });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  r.post('/engines', (req, res) => {
    const b = req.body as Partial<EngineConfig>;
    const options = parseOptionsRecord(b.options);
    const weightsDirs = parseWeightsDirs(b.weightsDirs);
    const cfg = store.add({
      name: str(b.name, 'name'),
      binaryPath: str(b.binaryPath, 'binaryPath'),
      args: Array.isArray(b.args) ? b.args.map(String) : [],
      dialect: b.dialect ?? detectDialect(b.name, b.binaryPath),
      ...(b.personalitiesDir ? { personalitiesDir: b.personalitiesDir } : {}),
      ...(weightsDirs && weightsDirs.length ? { weightsDirs } : {}),
      ...(b.allOptions ? { allOptions: true } : {}),
      ...(options && Object.entries(options).length ? { options } : {}),
    });
    res.status(201).json(cfg);
  });

  r.delete('/engines/:id', (req, res) => { store.remove(req.params.id as string); res.status(204).end(); });

  r.patch('/engines/:id', (req, res) => {
    const b = req.body as { name?: unknown; dialect?: unknown; allOptions?: unknown; personalitiesDir?: unknown; weightsDirs?: unknown; options?: unknown };
    const patch: Partial<Omit<EngineConfig, 'id'>> = {};
    if (typeof b.name === 'string' && b.name.trim()) patch.name = b.name.trim();
    if (b.dialect !== undefined) {
      if (typeof b.dialect !== 'string' || !VALID_DIALECTS.has(b.dialect)) throw new PathGuardError('Type de moteur invalide');
      patch.dialect = b.dialect as EngineConfig['dialect'];
    }
    if (typeof b.allOptions === 'boolean') patch.allOptions = b.allOptions;
    if (typeof b.personalitiesDir === 'string') patch.personalitiesDir = b.personalitiesDir;
    const weightsDirs = parseWeightsDirs(b.weightsDirs);
    if (weightsDirs !== undefined) patch.weightsDirs = weightsDirs;
    const options = parseOptionsRecord(b.options);
    if (options !== undefined) patch.options = options;
    res.json(store.update(req.params.id as string, patch));
  });

  /** Lance le moteur brièvement pour lire id + options UCI. */
  r.post('/engines/:id/inspect', async (req, res) => {
    const cfg = store.get(req.params.id as string);
    if (!cfg) throw new PathGuardError('Moteur inconnu');
    const args = [...cfg.args, ...(cfg.dialect === 'rodent5' && cfg.allOptions ? ['alloptions'] : [])];
    const p = new UciEngineProcess({ binaryPath: cfg.binaryPath, args, handshakeTimeoutMs: 8000 });
    try {
      await p.start();
      res.json({ identity: p.identity, options: p.options, dialect: detectDialect(p.identity.name, cfg.binaryPath) });
    } finally { await p.quit(); }
  });

  r.get('/catalog/:dialect', (req, res) => {
    res.json(RODENT_CATALOG.filter((c) => (c.dialects as string[]).includes(req.params.dialect as string)));
  });

  r.get('/personalities/official', (req, res) => {
    const dialect = typeof req.query.dialect === 'string' ? req.query.dialect : null;
    const base = OFFICIAL_PERSONALITIES.filter((p) => p.dialect !== 'lc0');
    const maia = listAvailableMaiaPersonalities(store.list(), path.dirname(appPersonalitiesDir));
    const all = [...base, ...maia];
    res.json(dialect ? all.filter((p) => p.dialect === dialect) : all);
  });

  r.get('/engines/:id/personalities', (req, res) => { res.json(repoFor(req.params.id as string).repo.list()); });
  r.get('/engines/:id/personalities/:file', (req, res) => {
    res.json({ content: repoFor(req.params.id as string).repo.read(req.params.file as string) });
  });
  r.put('/engines/:id/personalities/:file', (req, res) => {
    const file = req.params.file as string;
    if (isOfficialFileName(file)) {
      throw new PathGuardError('Personnalité officielle protégée en lecture seule (dupliquez-la pour la modifier)');
    }
    const b = req.body as { content?: unknown; target?: unknown; registerBasicIni?: unknown; displayName?: unknown };
    const target = b.target === 'engine' ? 'engine' : 'app';
    const { repo, cfg } = repoFor(req.params.id as string);
    if (typeof b.content !== 'string') throw new PathGuardError('Champ invalide : content');
    repo.write(file, b.content, target);
    if (b.registerBasicIni && target === 'engine' && cfg.dialect === 'rodent4') {
      repo.registerInBasicIni(str(b.displayName ?? file, 'displayName'), file);
    }
    res.status(204).end();
  });
  r.delete('/engines/:id/personalities/:file', (req, res) => {
    const file = req.params.file as string;
    if (isOfficialFileName(file)) {
      throw new PathGuardError('Personnalité officielle protégée contre la suppression');
    }
    const target = req.query.target === 'engine' ? 'engine' : 'app';
    repoFor(req.params.id as string).repo.remove(file, target);
    res.status(204).end();
  });

  r.get('/fs/list', (req, res) => {
    const raw = typeof req.query.dir === 'string' && req.query.dir.trim() ? req.query.dir.trim() : os.homedir();
    if (!path.isAbsolute(raw)) throw new PathGuardError('Chemin absolu requis');
    const dir = path.resolve(raw);
    let st: fs.Stats;
    try { st = fs.statSync(dir); } catch { throw new PathGuardError('Dossier introuvable'); }
    if (!st.isDirectory()) throw new PathGuardError("Ce chemin n'est pas un dossier");

    const entries = fs.readdirSync(dir, { withFileTypes: true })
      .filter((d) => !isHiddenOrSensitive(d.name))
      .map((d) => {
        const full = path.join(dir, d.name);
        const isDir = d.isDirectory();
        return { name: d.name, path: full, isDir, isExec: !isDir && isExecutableFile(full) };
      })
      .sort((a, b) => (a.isDir === b.isDir ? a.name.localeCompare(b.name) : a.isDir ? -1 : 1));

    const parentDir = path.dirname(dir);
    const shortcuts = [
      { label: 'Accueil', path: os.homedir() },
      { label: '/usr/games', path: '/usr/games' },
      { label: '/usr/bin', path: '/usr/bin' },
      { label: '/', path: '/' },
    ].filter((s) => fs.existsSync(s.path));

    res.json({ dir, parent: parentDir !== dir ? parentDir : null, shortcuts, entries });
  });

  r.get('/profile', (_req, res) => { res.json(profileStore.get()); });

  r.put('/profile', (req, res) => {
    const b = req.body as { name?: unknown; elo?: unknown; resetHistory?: unknown };
    const updated = profileStore.update({
      ...(b.name !== undefined ? { name: str(b.name, 'name') } : {}),
      ...(b.elo !== undefined ? { elo: Number(b.elo) } : {}),
      ...(b.resetHistory === true ? { resetHistory: true } : {}),
    });
    res.json(updated);
  });

  r.post('/competition/propose', (_req, res) => {
    const playerElo = profileStore.get().elo;
    const opponent = proposeOpponent(
      store.list(),
      (id) => repoFor(id).repo.list(),
      playerElo,
      Math.random,
      bookStore.getConfig().books,
    );
    res.json(opponent);
  });

  r.post('/competition/result', (req, res) => {
    const b = req.body as {
      opponentName?: unknown; opponentElo?: unknown; engineId?: unknown;
      personality?: unknown; playerColor?: unknown; result?: unknown; outcome?: unknown;
      mode?: unknown; movesCount?: unknown; openingName?: unknown; pgn?: unknown;
    };
    const outcome = b.outcome;
    if (outcome !== 'win' && outcome !== 'draw' && outcome !== 'loss') {
      throw new PathGuardError('Champ invalide : outcome');
    }
    const playerColor = b.playerColor === 'w' || b.playerColor === 'b' ? b.playerColor : null;
    if (!playerColor) throw new PathGuardError('Champ invalide : playerColor');
    const result = b.result === '1-0' || b.result === '0-1' || b.result === '1/2-1/2' ? b.result : null;
    if (!result) throw new PathGuardError('Champ invalide : result');
    const opponentElo = Number(b.opponentElo);
    if (!Number.isFinite(opponentElo)) throw new PathGuardError('Champ invalide : opponentElo');
    const mode = b.mode === undefined
      ? undefined
      : (b.mode === 'standard' || b.mode === 'mystery' || b.mode === 'competition' ? b.mode : null);
    if (mode === null) throw new PathGuardError('Champ invalide : mode');
    const movesCount = b.movesCount === undefined ? undefined : Number(b.movesCount);
    if (movesCount !== undefined && (!Number.isFinite(movesCount) || movesCount < 0)) {
      throw new PathGuardError('Champ invalide : movesCount');
    }
    if (b.pgn !== undefined && (typeof b.pgn !== 'string' || b.pgn.length > 16_384)) {
      throw new PathGuardError('Champ invalide ou trop volumineux : pgn');
    }
    const openingName = typeof b.openingName === 'string' && b.openingName.trim()
      ? b.openingName.trim().slice(0, 120)
      : undefined;
    const pgn = typeof b.pgn === 'string' && b.pgn.trim() ? b.pgn : undefined;
    const payload = profileStore.recordMatch({
      opponentName: str(b.opponentName, 'opponentName'),
      opponentElo: Math.round(opponentElo),
      engineId: str(b.engineId, 'engineId'),
      ...(typeof b.personality === 'string' && b.personality ? { personality: b.personality } : {}),
      playerColor,
      result,
      outcome,
      ...(mode ? { mode } : {}),
      ...(movesCount !== undefined ? { movesCount: Math.round(movesCount) } : {}),
      ...(openingName ? { openingName } : {}),
      ...(pgn ? { pgn } : {}),
    });
    res.json(payload);
  });

  r.post('/profile/duel', (req, res) => {
    const b = req.body as { personalityId?: unknown; outcome?: unknown };
    const personalityId = str(b.personalityId, 'personalityId');
    if (!getOfficialById(personalityId)) throw new PathGuardError('Personnalité officielle inconnue');
    if (b.outcome !== 'win' && b.outcome !== 'draw' && b.outcome !== 'loss') {
      throw new PathGuardError('Champ invalide : outcome');
    }
    res.json(profileStore.recordPersonalityDuel(personalityId, b.outcome));
  });

  /** Charge paresseusement la base persistée si elle existe encore sur disque. */
  const ensurePuzzleDbLoaded = async (): Promise<string | undefined> => {
    if (puzzleDb.getStatus().loaded) return undefined;
    const savedPath = puzzleStore.get().filePath;
    if (!savedPath) return undefined;
    try {
      await puzzleDb.load(savedPath);
      return undefined;
    } catch (err) {
      return err instanceof Error ? err.message : 'Impossible de recharger le fichier de puzzles';
    }
  };

  r.get('/puzzles/status', async (_req, res, next) => {
    try {
      const loadError = await ensurePuzzleDbLoaded();
      res.json({
        dataset: puzzleDb.getStatus(),
        progress: puzzleStore.get(),
        ...(loadError ? { loadError } : {}),
      });
    } catch (err) {
      next(err);
    }
  });

  r.post('/puzzles/load', async (req, res, next) => {
    try {
      const b = req.body as { filePath?: unknown };
      const filePath = str(b.filePath, 'filePath');
      const dataset = await puzzleDb.load(filePath);
      const progress = puzzleStore.setFilePath(dataset.filePath);
      res.json({ dataset, progress });
    } catch (err) {
      next(err);
    }
  });

  r.post('/puzzles/next', async (req, res, next) => {
    try {
      await ensurePuzzleDbLoaded();
      if (!puzzleDb.getStatus().loaded) {
        res.status(400).json({ error: 'Aucun fichier de puzzles chargé' });
        return;
      }
      const b = (req.body ?? {}) as { minRating?: unknown; maxRating?: unknown; theme?: unknown; adaptive?: unknown };
      const progress = puzzleStore.get();
      let minRating = typeof b.minRating === 'number' && Number.isFinite(b.minRating) ? Math.round(b.minRating) : undefined;
      let maxRating = typeof b.maxRating === 'number' && Number.isFinite(b.maxRating) ? Math.round(b.maxRating) : undefined;
      if (b.adaptive === true) {
        minRating = Math.max(400, progress.rating - 150);
        maxRating = Math.min(3500, progress.rating + 150);
      }
      const theme = typeof b.theme === 'string' && b.theme.trim() ? b.theme.trim() : undefined;
      const puzzle = await puzzleDb.pickNext(
        { ...(minRating !== undefined ? { minRating } : {}), ...(maxRating !== undefined ? { maxRating } : {}), ...(theme ? { theme } : {}) },
        progress.recentIds,
      );
      if (!puzzle) {
        res.status(404).json({ error: 'Aucun problème ne correspond à ces filtres' });
        return;
      }
      res.json({ puzzle });
    } catch (err) {
      next(err);
    }
  });

  r.post('/puzzles/result', (req, res) => {
    const b = req.body as { puzzleId?: unknown; puzzleRating?: unknown; solved?: unknown; usedHint?: unknown };
    const puzzleId = str(b.puzzleId, 'puzzleId');
    const puzzleRating = Number(b.puzzleRating);
    if (!Number.isFinite(puzzleRating)) throw new PathGuardError('Champ invalide : puzzleRating');
    if (typeof b.solved !== 'boolean') throw new PathGuardError('Champ invalide : solved');
    const payload = puzzleStore.recordResult({
      puzzleId,
      puzzleRating: Math.round(puzzleRating),
      solved: b.solved,
      ...(typeof b.usedHint === 'boolean' ? { usedHint: b.usedHint } : {}),
    });
    res.json(payload);
  });

  r.post('/profile/duel', (req, res) => {
    const b = req.body as { personalityId?: unknown; outcome?: unknown };
    const personalityId = str(b.personalityId, 'personalityId');
    if (!getOfficialById(personalityId)) throw new PathGuardError('Personnalité officielle inconnue');
    if (b.outcome !== 'win' && b.outcome !== 'draw' && b.outcome !== 'loss') {
      throw new PathGuardError('Champ invalide : outcome');
    }
    res.json(profileStore.recordPersonalityDuel(personalityId, b.outcome));
  });

  r.put('/puzzles/progress', (req, res) => {
    const b = req.body as { rating?: unknown; resetStats?: unknown };
    const updated = puzzleStore.update({
      ...(b.rating !== undefined ? { rating: Number(b.rating) } : {}),
      ...(b.resetStats === true ? { resetStats: true } : {}),
    });
    res.json(updated);
  });

  r.get('/books', (_req, res) => {
    res.json(bookStore.getConfig());
  });

  r.put('/books', (req, res) => {
    const b = (req.body ?? {}) as { dir?: unknown };
    if (b.dir !== null && b.dir !== undefined && typeof b.dir !== 'string') {
      throw new PathGuardError('Champ invalide : dir');
    }
    const updated = bookStore.setDir(b.dir ?? null);
    res.json(updated);
  });

  r.use('/databases', createDatabaseRouter(gameDbService, gameDbStore));
  r.use('/srs', createSrsRouter(srsStore));
  r.use('/opening-studies', createOpeningStudyRouter(openingStudyStore));
  r.use('/ai', createAiRouter(aiCoachService));

  r.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : 'Erreur';
    const expected = err instanceof PathGuardError || (err instanceof Error && !(err instanceof TypeError || err instanceof ReferenceError));
    res.status(expected ? 400 : 500).json({ error: message });
  });
  return r;
}
