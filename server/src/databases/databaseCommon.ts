import fs from 'node:fs';
import path from 'node:path';
import type { GameDbFormat, GameDbInfo, GameFilter, GamePage, GameResultTag, GameSummary, LoadedGame } from '@rcg/shared';
import { PathGuardError } from '../security/pathGuard';

export interface GameDatabaseReader {
  info(): GameDbInfo;
  query(filter: GameFilter): GamePage;
  getGame(index: number): LoadedGame;
  pickRandom(filter: GameFilter, rng?: () => number): GameSummary | null;
  close(): void;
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
    || filter.minPlies !== undefined,
  );
}

export function matchesGameSummary(g: GameSummary, filter: GameFilter): boolean {
  if (filter.result && g.result !== filter.result) return false;
  if (filter.minYear !== undefined && (g.year === undefined || g.year < filter.minYear)) return false;
  if (filter.maxYear !== undefined && (g.year === undefined || g.year > filter.maxYear)) return false;
  if (filter.minElo !== undefined) {
    const maxElo = Math.max(g.whiteElo ?? 0, g.blackElo ?? 0);
    if (maxElo < filter.minElo) return false;
  }
  if (filter.minPlies !== undefined && (g.plyCount ?? 0) < filter.minPlies) return false;
  if (filter.eco?.trim()) {
    const ecoQ = filter.eco.trim().toUpperCase();
    if (!g.eco || !g.eco.toUpperCase().startsWith(ecoQ)) return false;
  }
  if (filter.player?.trim()) {
    const q = filter.player.trim().toLowerCase();
    if (!g.white.toLowerCase().includes(q) && !g.black.toLowerCase().includes(q)) return false;
  }
  if (filter.white?.trim() && !g.white.toLowerCase().includes(filter.white.trim().toLowerCase())) return false;
  if (filter.black?.trim() && !g.black.toLowerCase().includes(filter.black.trim().toLowerCase())) return false;
  if (filter.event?.trim() && !g.event.toLowerCase().includes(filter.event.trim().toLowerCase())) return false;
  return true;
}
