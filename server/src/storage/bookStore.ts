import fs from 'node:fs';
import path from 'node:path';
import type { OpeningBookInfo, OpeningBooksConfig } from '@rcg/shared';
import { PathGuardError } from '../security/pathGuard';

const MAX_BOOKS = 500;
const UNSAFE_UCI_CHARS_RE = /[\r\n\0]/;

interface PersistedBooksState {
  dir: string | null;
}

function listBooksInDir(dir: string): OpeningBookInfo[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const books: OpeningBookInfo[] = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    if (UNSAFE_UCI_CHARS_RE.test(entry.name)) continue;
    if (!entry.name.toLowerCase().endsWith('.bin')) continue;
    const fullPath = path.join(dir, entry.name);
    if (UNSAFE_UCI_CHARS_RE.test(fullPath)) continue;
    let isFile = entry.isFile();
    if (!isFile && entry.isSymbolicLink()) {
      try { isFile = fs.statSync(fullPath).isFile(); } catch { isFile = false; }
    }
    if (!isFile) continue;
    books.push({
      fileName: entry.name,
      path: fullPath,
      label: entry.name.replace(/\.bin$/i, ''),
    });
    if (books.length >= MAX_BOOKS) break;
  }
  return books.sort((a, b) => a.fileName.localeCompare(b.fileName));
}

export class BookStore {
  private state: PersistedBooksState = { dir: null };

  constructor(private readonly file: string) {
    if (fs.existsSync(file)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<PersistedBooksState>;
        if (typeof parsed.dir === 'string' && parsed.dir.trim()) {
          this.state = { dir: parsed.dir.trim() };
        }
      } catch {
        this.state = { dir: null };
      }
    }
  }

  getConfig(): OpeningBooksConfig {
    const dir = this.state.dir;
    if (!dir) return { dir: null, books: [] };
    try {
      const st = fs.statSync(dir);
      if (!st.isDirectory()) {
        return { dir, books: [], error: "Le chemin configuré n'est pas un dossier" };
      }
      return { dir, books: listBooksInDir(dir) };
    } catch {
      return { dir, books: [], error: 'Dossier introuvable ou illisible' };
    }
  }

  setDir(rawDir: string | null): OpeningBooksConfig {
    if (rawDir === null || rawDir.trim() === '') {
      this.state = { dir: null };
      this.persist();
      return { dir: null, books: [] };
    }
    const trimmed = rawDir.trim();
    if (UNSAFE_UCI_CHARS_RE.test(trimmed)) {
      throw new PathGuardError('Chemin de dossier invalide');
    }
    if (!path.isAbsolute(trimmed)) {
      throw new PathGuardError('Chemin absolu requis');
    }
    const resolved = path.resolve(trimmed);
    let st: fs.Stats;
    try {
      st = fs.statSync(resolved);
    } catch {
      throw new PathGuardError('Dossier introuvable');
    }
    if (!st.isDirectory()) {
      throw new PathGuardError("Ce chemin n'est pas un dossier");
    }
    this.state = { dir: resolved };
    this.persist();
    return { dir: resolved, books: listBooksInDir(resolved) };
  }

  private persist(): void {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(this.state, null, 2));
  }
}
