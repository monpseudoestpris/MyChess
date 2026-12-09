import express, { type Router } from 'express';
import type { GameFilter, GameResultTag } from '@rcg/shared';
import { PathGuardError } from '../security/pathGuard';
import type { GameDatabaseService } from '../databases/gameDatabaseService';
import type { GameDbStore } from '../storage/gameDbStore';

const VALID_RESULTS = new Set<GameResultTag>(['1-0', '0-1', '1/2-1/2', '*']);

function optString(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
}

function optInt(v: unknown): number | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  const n = typeof v === 'number' ? v : Number.parseInt(String(v), 10);
  return Number.isFinite(n) ? Math.trunc(n) : undefined;
}

function optBool(v: unknown): boolean | undefined {
  if (v === true || v === 'true' || v === '1' || v === 1) return true;
  return undefined;
}

function parseFilter(raw: Record<string, unknown>): GameFilter {
  const resultRaw = optString(raw.result);
  const result = resultRaw && VALID_RESULTS.has(resultRaw as GameResultTag) ? (resultRaw as GameResultTag) : undefined;
  const player = optString(raw.player);
  const white = optString(raw.white);
  const black = optString(raw.black);
  const event = optString(raw.event);
  const eco = optString(raw.eco);
  const minYear = optInt(raw.minYear);
  const maxYear = optInt(raw.maxYear);
  const minElo = optInt(raw.minElo);
  const maxElo = optInt(raw.maxElo);
  const minPlies = optInt(raw.minPlies);
  const endsInMate = optBool(raw.endsInMate);
  const page = optInt(raw.page);
  const pageSize = optInt(raw.pageSize);
  return {
    ...(player ? { player } : {}),
    ...(white ? { white } : {}),
    ...(black ? { black } : {}),
    ...(event ? { event } : {}),
    ...(eco ? { eco } : {}),
    ...(result ? { result } : {}),
    ...(minYear !== undefined ? { minYear } : {}),
    ...(maxYear !== undefined ? { maxYear } : {}),
    ...(minElo !== undefined ? { minElo } : {}),
    ...(maxElo !== undefined ? { maxElo } : {}),
    ...(minPlies !== undefined ? { minPlies } : {}),
    ...(endsInMate ? { endsInMate } : {}),
    ...(page !== undefined ? { page } : {}),
    ...(pageSize !== undefined ? { pageSize } : {}),
  };
}

export function createDatabaseRouter(service: GameDatabaseService, dbStore: GameDbStore): Router {
  const r = express.Router();

  const ensureLoaded = (): string | undefined => {
    if (service.info().loaded) return undefined;
    const saved = dbStore.getActivePath();
    if (!saved) return undefined;
    try {
      service.open(saved);
      return undefined;
    } catch (err) {
      return err instanceof Error ? err.message : 'Impossible de rouvrir la dernière base';
    }
  };

  r.get('/status', (_req, res) => {
    const loadError = ensureLoaded();
    res.json({
      database: service.info(),
      recent: dbStore.getRecent(),
      ...(loadError ? { loadError } : {}),
    });
  });

  r.post('/open', (req, res) => {
    const b = (req.body ?? {}) as { filePath?: unknown };
    if (typeof b.filePath !== 'string' || !b.filePath.trim()) {
      throw new PathGuardError('Champ invalide : filePath');
    }
    const database = service.open(b.filePath);
    const recent = dbStore.recordOpened(database);
    res.json({ database, recent });
  });

  r.get('/games', (req, res) => {
    ensureLoaded();
    const filter = parseFilter(req.query as Record<string, unknown>);
    res.json(service.query(filter));
  });

  r.get('/players', (req, res) => {
    ensureLoaded();
    const raw = req.query as Record<string, unknown>;
    const q = optString(raw.q);
    const prefix = optString(raw.prefix);
    const page = optInt(raw.page);
    const pageSize = optInt(raw.pageSize);
    res.json(service.listPlayers({
      ...(q ? { q } : {}),
      ...(prefix ? { prefix } : {}),
      ...(page !== undefined ? { page } : {}),
      ...(pageSize !== undefined ? { pageSize } : {}),
    }));
  });

  r.get('/games/:index', (req, res) => {
    ensureLoaded();
    const index = Number.parseInt(req.params.index as string, 10);
    if (!Number.isInteger(index) || index < 0) {
      throw new PathGuardError('Index de partie invalide');
    }
    res.json(service.getGame(index));
  });

  r.post('/random', (req, res) => {
    ensureLoaded();
    const filter = parseFilter((req.body ?? {}) as Record<string, unknown>);
    const picked = service.pickRandom(filter);
    if (!picked) {
      res.status(404).json({ error: 'Aucune partie ne correspond à ces filtres' });
      return;
    }
    res.json(picked);
  });

  r.post('/opening-tree', (req, res) => {
    ensureLoaded();
    const raw = (req.body ?? {}) as Record<string, unknown>;
    const minElo = optInt(raw.minElo);
    const maxElo = optInt(raw.maxElo);
    const eco = optString(raw.eco);
    const maxGames = optInt(raw.maxGames);
    const maxPlies = optInt(raw.maxPlies);
    res.json(
      service.buildOpeningTree({
        ...(minElo !== undefined ? { minElo } : {}),
        ...(maxElo !== undefined ? { maxElo } : {}),
        ...(eco ? { eco } : {}),
        ...(maxGames !== undefined ? { maxGames } : {}),
        ...(maxPlies !== undefined ? { maxPlies } : {}),
      }),
    );
  });

  r.post('/random-endgame', (req, res) => {
    ensureLoaded();
    const raw = (req.body ?? {}) as Record<string, unknown>;
    const maxPieces = optInt(raw.maxPieces);
    const minElo = optInt(raw.minElo);
    const extracted = service.extractRandomEndgame({
      ...(maxPieces !== undefined ? { maxPieces } : {}),
      ...(minElo !== undefined ? { minElo } : {}),
    });
    if (!extracted) {
      res.status(404).json({
        error: `Aucune finale à ≤ ${maxPieces ?? 5} pièces trouvée dans l’échantillon de la base ouverte`,
      });
      return;
    }
    res.json(extracted);
  });

  return r;
}
