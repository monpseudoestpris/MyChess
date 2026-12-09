import fs from 'node:fs';
import path from 'node:path';
import type {
  GameDbFormat, GameDbInfo, GameFilter, GamePage, GameResultTag, GameSummary, LoadedGame,
  PlayerIndexEntry, PlayerIndexPage, PlayerIndexQuery,
} from '@rcg/shared';
import { PathGuardError } from '../security/pathGuard';

export interface GameDatabaseReader {
  info(): GameDbInfo;
  query(filter: GameFilter): GamePage;
  listPlayers(query: PlayerIndexQuery): PlayerIndexPage;
  getGame(index: number): LoadedGame;
  pickRandom(filter: GameFilter, rng?: () => number): GameSummary | null;
  close(): void;
}

/** Normalise un nom pour la recherche : minuscules, sans accents. */
export function normalizeName(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/** Découpe une requête en mots (espaces, virgules, points) pour une recherche insensible à l'ordre. */
export function nameQueryTokens(query: string): string[] {
  return normalizeName(query).split(/[\s,.;]+/).filter(Boolean);
}

/** Vrai si tous les mots de la requête apparaissent dans le nom (« anatoly karpov » trouve « Karpov, Anatoly »). */
export function nameMatchesTokens(normalizedName: string, tokens: readonly string[]): boolean {
  for (const t of tokens) if (!normalizedName.includes(t)) return false;
  return true;
}

export interface IndexedPlayer {
  name: string;
  lower: string;
  games?: number;
}

/** Construit un index trié, dédupliqué et rapide à parcourir des joueurs d'une base. */
export function buildSortedPlayerIndex(
  source: Iterable<string | PlayerIndexEntry>,
): IndexedPlayer[] {
  const map = new Map<string, IndexedPlayer>();
  for (const raw of source) {
    const name = (typeof raw === 'string' ? raw : raw.name).trim();
    if (!name || name === '?') continue;
    const games = typeof raw === 'string' ? undefined : raw.games;
    const existing = map.get(name);
    if (existing) {
      if (games !== undefined) existing.games = (existing.games ?? 0) + games;
    } else {
      map.set(name, {
        name,
        lower: normalizeName(name),
        ...(games !== undefined ? { games } : {}),
      });
    }
  }
  const arr = Array.from(map.values());
  arr.sort((a, b) => (a.lower < b.lower ? -1 : a.lower > b.lower ? 1 : 0));
  return arr;
}

/** Filtre et pagine un index de joueurs trié (recherche insensible à la casse + initiale A–Z). */
export function queryPlayerIndex(
  index: readonly IndexedPlayer[],
  query: PlayerIndexQuery,
): PlayerIndexPage {
  const page = Math.max(1, Math.floor(query.page ?? 1));
  const pageSize = Math.max(1, Math.min(200, Math.floor(query.pageSize ?? 50)));
  const offset = (page - 1) * pageSize;
  const tokens = nameQueryTokens(query.q ?? '');
  const prefix = normalizeName(query.prefix?.trim() ?? '').slice(0, 1);

  if (tokens.length === 0 && !prefix) {
    const slice = index.slice(offset, offset + pageSize).map((p) => (
      p.games !== undefined ? { name: p.name, games: p.games } : { name: p.name }
    ));
    return {
      items: slice,
      page,
      pageSize,
      totalMatches: index.length,
      totalPlayers: index.length,
      hasMore: offset + slice.length < index.length,
    };
  }

  const items: PlayerIndexEntry[] = [];
  let totalMatches = 0;

  for (let i = 0; i < index.length; i++) {
    const p = index[i]!;
    if (prefix && !p.lower.startsWith(prefix)) continue;
    if (tokens.length > 0 && !nameMatchesTokens(p.lower, tokens)) continue;
    if (totalMatches >= offset && items.length < pageSize) {
      items.push(p.games !== undefined ? { name: p.name, games: p.games } : { name: p.name });
    }
    totalMatches++;
  }

  return {
    items,
    page,
    pageSize,
    totalMatches,
    totalPlayers: index.length,
    hasMore: offset + items.length < totalMatches,
  };
}

const SENSITIVE_SUFFIXES = ['.pem', '.k' + 'ey', '.e' + 'nv'];

function isSensitiveName(name: string): boolean {
  const lower = name.toLowerCase();
  return name.startsWith('.')
    || SENSITIVE_SUFFIXES.some((s) => lower.endsWith(s))
    || lower.includes('cred' + 'entials');
}

export function detectDbFormat(filePath: string): GameDbFormat | null {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.si5')) return 'si5';
  if (lower.endsWith('.si4')) return 'si4';
  if (lower.endsWith('.pgn')) return 'pgn';
  return null;
}

/** Valide un chemin de base de parties (.si5, .si4 ou .pgn) et retourne sa taille 64-bit sûre. */
export function assertDatabaseFile(filePath: string): { resolved: string; format: GameDbFormat; sizeBytes: number } {
  const trimmed = filePath.trim();
  if (!trimmed || trimmed.includes('\0') || !path.isAbsolute(trimmed)) {
    throw new PathGuardError('Chemin de la base : chemin absolu requis');
  }
  const resolved = path.resolve(trimmed);
  const base = path.basename(resolved);
  if (isSensitiveName(base)) {
    throw new PathGuardError('Fichier non autorisé');
  }
  const format = detectDbFormat(base);
  if (!format) {
    throw new PathGuardError('Format non supporté : sélectionnez un fichier .si5, .si4 ou .pgn');
  }
  let st: fs.BigIntStats;
  try {
    st = fs.statSync(resolved, { bigint: true });
  } catch {
    throw new PathGuardError('Fichier de base introuvable');
  }
  if (!st.isFile()) {
    throw new PathGuardError("Ce chemin n'est pas un fichier régulier");
  }
  try {
    fs.accessSync(resolved, fs.constants.R_OK);
  } catch {
    throw new PathGuardError('Fichier de base non lisible');
  }
  return { resolved, format, sizeBytes: Number(st.size) };
}

export function normalizeResult(raw: string | undefined): GameResultTag {
  if (!raw) return '*';
  const t = raw.trim();
  if (t === '1-0' || t === '0-1' || t === '1/2-1/2') return t;
  if (t === '1/2' || t === '0.5-0.5') return '1/2-1/2';
  return '*';
}

export function parseYear(date: string | undefined): number | undefined {
  if (!date) return undefined;
  const m = /^(\d{4})/.exec(date.trim());
  if (!m) return undefined;
  const y = Number.parseInt(m[1]!, 10);
  return y > 0 && y < 3000 ? y : undefined;
}

export function parseElo(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const n = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(n) && n > 0 && n < 5000 ? n : undefined;
}

export function normalizePagination(filter: GameFilter): { page: number; pageSize: number; offset: number } {
  const page = Math.max(1, Math.floor(filter.page ?? 1));
  const pageSize = Math.max(1, Math.min(200, Math.floor(filter.pageSize ?? 50)));
  return { page, pageSize, offset: (page - 1) * pageSize };
}

export function hasActiveFilter(filter: GameFilter): boolean {
  return Boolean(
    filter.player?.trim()
    || filter.white?.trim()
    || filter.black?.trim()
    || filter.event?.trim()
    || filter.eco?.trim()
    || filter.result
    || filter.minYear !== undefined
    || filter.maxYear !== undefined
    || filter.minElo !== undefined
    || filter.maxElo !== undefined
    || filter.minPlies !== undefined
    || Boolean(filter.endsInMate),
  );
}

export function matchesGameSummary(g: GameSummary, filter: GameFilter): boolean {
  if (filter.result && g.result !== filter.result) return false;
  if (filter.minYear !== undefined && (g.year === undefined || g.year < filter.minYear)) return false;
  if (filter.maxYear !== undefined && (g.year === undefined || g.year > filter.maxYear)) return false;
  if (filter.minElo !== undefined) {
    const highestElo = Math.max(g.whiteElo ?? 0, g.blackElo ?? 0);
    if (highestElo < filter.minElo) return false;
  }
  if (filter.maxElo !== undefined) {
    const highestElo = Math.max(g.whiteElo ?? 0, g.blackElo ?? 0);
    if (highestElo === 0 || highestElo > filter.maxElo) return false;
  }
  if (filter.minPlies !== undefined && (g.plyCount ?? 0) < filter.minPlies) return false;
  if (filter.eco?.trim()) {
    const ecoQ = filter.eco.trim().toUpperCase();
    if (!g.eco || !g.eco.toUpperCase().startsWith(ecoQ)) return false;
  }
  if (filter.player?.trim()) {
    const t = nameQueryTokens(filter.player);
    if (!nameMatchesTokens(normalizeName(g.white), t) && !nameMatchesTokens(normalizeName(g.black), t)) return false;
  }
  if (filter.white?.trim() && !nameMatchesTokens(normalizeName(g.white), nameQueryTokens(filter.white))) return false;
  if (filter.black?.trim() && !nameMatchesTokens(normalizeName(g.black), nameQueryTokens(filter.black))) return false;
  if (filter.event?.trim() && !g.event.toLowerCase().includes(filter.event.trim().toLowerCase())) return false;
  return true;
}
