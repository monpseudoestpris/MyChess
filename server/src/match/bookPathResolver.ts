import fs from 'node:fs';
import path from 'node:path';
import type { EngineDialect } from '@rcg/shared';

const BOOK_OPTION_NAMES = new Set([
  'guidebookfile',
  'mainbookfile',
  'guidebookpath',
  'mainbookpath',
  'guidebook',
  'mainbook',
  'bookfile',
]);

export function isBookOptionName(name: string): boolean {
  return BOOK_OPTION_NAMES.has(name.trim().toLowerCase());
}

function normalizeLoose(segment: string): string {
  return segment.toLowerCase().replace(/[_-]+/g, '-');
}

function safeIsFile(targetPath: string): boolean {
  try {
    return fs.statSync(targetPath).isFile();
  } catch {
    return false;
  }
}

function safeIsDir(targetPath: string): boolean {
  try {
    return fs.statSync(targetPath).isDirectory();
  } catch {
    return false;
  }
}

function findEntryInDir(dirPath: string, candidate: string, wantFile: boolean): string | null {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return null;
  }
  const matchesKind = (e: fs.Dirent) => (wantFile ? e.isFile() : e.isDirectory());
  const exact = entries.find((e) => matchesKind(e) && e.name === candidate);
  if (exact) return exact.name;

  const lower = candidate.toLowerCase();
  const ci = entries.find((e) => matchesKind(e) && e.name.toLowerCase() === lower);
  if (ci) return ci.name;

  const loose = normalizeLoose(candidate);
  const lo = entries.find((e) => matchesKind(e) && normalizeLoose(e.name) === loose);
  return lo ? lo.name : null;
}

function resolveSegments(baseDir: string, segments: string[]): string[] | null {
  let currentDir = baseDir;
  const resolved: string[] = [];
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i] as string;
    const isLast = i === segments.length - 1;
    const match = findEntryInDir(currentDir, seg, isLast);
    if (!match) return null;
    resolved.push(match);
    currentDir = path.join(currentDir, match);
  }
  return safeIsFile(currentDir) ? resolved : null;
}

/**
 * Résout un chemin de livre Polyglot pour Rodent/UCI avec tolérance sous Linux :
 * correspondance exacte -> insensible à la casse -> tirets/underscores (`_` / `-`)
 * -> repli à la racine du dossier `books/` si le sous-dossier est absent.
 */
export function resolveEngineBookOptionValue(
  engineBinaryPath: string,
  dialect: EngineDialect,
  rawValue: string,
): string {
  if (!rawValue.trim() || /[\r\n\0]/.test(rawValue)) return rawValue;
  const normalized = rawValue.trim().replace(/\\/g, '/');

  if (path.posix.isAbsolute(normalized) || path.isAbsolute(normalized)) {
    if (safeIsFile(normalized)) return rawValue;
    const dir = path.dirname(normalized);
    const base = path.basename(normalized);
    const match = safeIsDir(dir) ? findEntryInDir(dir, base, true) : null;
    return match ? path.posix.join(dir.replace(/\\/g, '/'), match) : rawValue;
  }

  const segments = normalized.split('/').filter((s) => s.length > 0 && s !== '.');
  if (segments.length === 0 || segments.some((s) => s === '..')) return rawValue;

  const engineDir = path.dirname(engineBinaryPath);
  const startsWithBooks = segments[0]?.toLowerCase() === 'books';
  const searchBase = dialect === 'rodent4' && !startsWithBooks ? path.join(engineDir, 'books') : engineDir;

  if (!safeIsDir(searchBase)) return rawValue;
  if (safeIsFile(path.join(searchBase, ...segments))) return normalized;

  const directMatch = resolveSegments(searchBase, segments);
  if (directMatch) return directMatch.join('/');

  if (segments.length > 1) {
    const fileName = segments[segments.length - 1] as string;
    const rootFallbackDir = startsWithBooks ? path.join(searchBase, 'books') : searchBase;
    if (safeIsDir(rootFallbackDir)) {
      const rootMatch = findEntryInDir(rootFallbackDir, fileName, true);
      if (rootMatch) {
        return startsWithBooks ? `books/${rootMatch}` : rootMatch;
      }
    }
  }

  return rawValue;
}
