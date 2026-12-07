import fs from 'node:fs';
import path from 'node:path';
import type { GameDbInfo, GameFilter, GamePage, GameSummary, LoadedGame, PlayerIndexPage, PlayerIndexQuery, RawMoveNode } from '@rcg/shared';
import { PathGuardError } from '../security/pathGuard';
import {
  assertDatabaseFile,
  buildSortedPlayerIndex,
  hasActiveFilter,
  matchesGameSummary,
  normalizePagination,
  normalizeResult,
  parseElo,
  parseYear,
  queryPlayerIndex,
  type GameDatabaseReader,
  type IndexedPlayer,
} from './databaseCommon';

const CHUNK_SIZE = 1024 * 1024; // 1 Mo
const MAX_INDEXED_GAMES = 500_000;
const MAX_SINGLE_GAME_BYTES = 2 * 1024 * 1024;

const HEADER_RE = /^\s*\[([A-Za-z0-9_]+)\s+"((?:\\.|[^"\\])*)"\]\s*$/;
const INLINE_NAG_MAP: Readonly<Record<string, number>> = {
  '!': 1, '?': 2, '!!': 3, '??': 4, '!?': 5, '?!': 6,
};

interface PgnIndexEntry {
  offset: number;
  length: number;
  summary: GameSummary;
  endsInMate: boolean;
}

function unescapePgnTag(raw: string): string {
  return raw.replace(/\\(["\\])/g, '$1');
}

function buildSummaryFromHeaders(index: number, h: Record<string, string>, plyCount: number, hasComments: boolean, hasVariations: boolean): GameSummary {
  const date = h.Date ?? '????.??.??';
  const whiteElo = parseElo(h.WhiteElo);
  const blackElo = parseElo(h.BlackElo);
  const year = parseYear(date);
  const eco = h.ECO?.trim() || undefined;
  return {
    index,
    white: h.White?.trim() || '?',
    black: h.Black?.trim() || '?',
    ...(whiteElo !== undefined ? { whiteElo } : {}),
    ...(blackElo !== undefined ? { blackElo } : {}),
    event: h.Event?.trim() || '?',
    site: h.Site?.trim() || '?',
    date,
    ...(year !== undefined ? { year } : {}),
    round: h.Round?.trim() || '?',
    result: normalizeResult(h.Result),
    ...(eco ? { eco } : {}),
    plyCount,
    hasComments,
    hasVariations,
  };
}

/** Estime rapidement le nombre de demi-coups de la ligne principale dans une ligne de movetext. */
function countLinePlies(
  line: string,
  state: { inBrace: boolean; ravDepth: number; hasComments: boolean; hasVariations: boolean; lastMove?: string },
): number {
  let count = 0;
  let i = 0;
  while (i < line.length) {
    const ch = line[i]!;
    if (state.inBrace) {
      if (ch === '}') state.inBrace = false;
      i++;
      continue;
    }
    if (ch === '{') { state.inBrace = true; state.hasComments = true; i++; continue; }
    if (ch === ';') { state.hasComments = true; break; }
    if (ch === '(') { state.ravDepth++; state.hasVariations = true; i++; continue; }
    if (ch === ')') { if (state.ravDepth > 0) state.ravDepth--; i++; continue; }
    if (state.ravDepth > 0 || ch <= ' ') { i++; continue; }
    const start = i;
    while (i < line.length && line[i]! > ' ' && line[i] !== '{' && line[i] !== '(' && line[i] !== ')' && line[i] !== ';') i++;
    const tok = line.slice(start, i);
    if (
      tok
      && !tok.startsWith('$')
      && !/^\d+\.+$/.test(tok)
      && tok !== '1-0' && tok !== '0-1' && tok !== '1/2-1/2' && tok !== '*'
    ) {
      // Gère "1.e4" sans espace après le point
      const afterDot = tok.includes('.') ? tok.slice(tok.lastIndexOf('.') + 1) : tok;
      if (afterDot && afterDot !== '1-0' && afterDot !== '0-1' && afterDot !== '1/2-1/2' && afterDot !== '*') {
        count++;
        state.lastMove = afterDot;
      }
    }
  }
  return count;
}

type PgnToken =
  | { kind: 'comment'; text: string }
  | { kind: 'nag'; value: number }
  | { kind: 'open' }
  | { kind: 'close' }
  | { kind: 'move'; san: string; nags: number[]; isNull: boolean }
  | { kind: 'result'; value: string };

function tokenizeMovetext(text: string): PgnToken[] {
  const tokens: PgnToken[] = [];
  let i = 0;
  const n = text.length;

  while (i < n) {
    const ch = text[i]!;
    if (ch <= ' ') { i++; continue; }
    if (ch === '{') {
      const end = text.indexOf('}', i + 1);
      const raw = end === -1 ? text.slice(i + 1) : text.slice(i + 1, end);
      const cleaned = raw.replace(/\s+/g, ' ').trim();
      if (cleaned) tokens.push({ kind: 'comment', text: cleaned });
      i = end === -1 ? n : end + 1;
      continue;
    }
    if (ch === ';') {
      const nl = text.indexOf('\n', i + 1);
      const raw = nl === -1 ? text.slice(i + 1) : text.slice(i + 1, nl);
      const cleaned = raw.trim();
      if (cleaned) tokens.push({ kind: 'comment', text: cleaned });
      i = nl === -1 ? n : nl + 1;
      continue;
    }
    if (ch === '(') { tokens.push({ kind: 'open' }); i++; continue; }
    if (ch === ')') { tokens.push({ kind: 'close' }); i++; continue; }
    if (ch === '$') {
      let j = i + 1;
      while (j < n && text[j]! >= '0' && text[j]! <= '9') j++;
      const num = Number.parseInt(text.slice(i + 1, j), 10);
      if (Number.isFinite(num) && num > 0) tokens.push({ kind: 'nag', value: num });
      i = j;
      continue;
    }
    const start = i;
    while (i < n && text[i]! > ' ' && text[i] !== '{' && text[i] !== '(' && text[i] !== ')' && text[i] !== ';' && text[i] !== '$') i++;
    let word = text.slice(start, i);
    if (!word) continue;
    if (word === '1-0' || word === '0-1' || word === '1/2-1/2' || word === '*') {
      tokens.push({ kind: 'result', value: word });
      continue;
    }
    // Retire un éventuel préfixe de numéro de coup collé ("1.e4", "12...Nf6")
    const numPrefix = /^\d+\.+/.exec(word);
    if (numPrefix) {
      word = word.slice(numPrefix[0].length);
      if (!word) continue;
    }
    if (word === '1-0' || word === '0-1' || word === '1/2-1/2' || word === '*') {
      tokens.push({ kind: 'result', value: word });
      continue;
    }
    // Extrait les annotations inline (!, ?, !!, ??, !?, ?!)
    const nags: number[] = [];
    const inlineMatch = /([!?]{1,2})$/.exec(word);
    if (inlineMatch) {
      const nag = INLINE_NAG_MAP[inlineMatch[1]!];
      if (nag !== undefined) {
        nags.push(nag);
        word = word.slice(0, -inlineMatch[1]!.length);
      }
    }
    if (!word) continue;
    const isNull = word === '--' || word === 'Z0';
    tokens.push({ kind: 'move', san: word, nags, isNull });
  }
  return tokens;
}

/** Parse une chaîne PGN d'une seule partie en LoadedGame (en-têtes + arbre de coups/RAV/commentaires/NAGs). */
export function parseSinglePgn(rawText: string, index: number, fallbackSummary?: GameSummary): LoadedGame {
  const headers: Record<string, string> = {};
  const lines = rawText.replace(/^\uFEFF/, '').split(/\r?\n/);
  let bodyStartLine = 0;
  let sawHeader = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const trimmed = line.trim();
    if (!trimmed) {
      if (sawHeader) { bodyStartLine = i + 1; break; }
      continue;
    }
    const m = HEADER_RE.exec(line);
    if (m) {
      headers[m[1]!] = unescapePgnTag(m[2]!);
      sawHeader = true;
      bodyStartLine = i + 1;
    } else {
      bodyStartLine = i;
      break;
    }
  }

  const movetext = lines.slice(bodyStartLine).join('\n');
  const tokens = tokenizeMovetext(movetext);

  let pos = 0;
  let rootComment: string | undefined;
  let bodyResult: string | undefined;

  const parseSequence = (isRoot: boolean): RawMoveNode[] => {
    const seq: RawMoveNode[] = [];
    while (pos < tokens.length) {
      const tok = tokens[pos]!;
      if (tok.kind === 'close') {
        if (!isRoot) pos++;
        break;
      }
      pos++;
      if (tok.kind === 'result') {
        if (isRoot) bodyResult = tok.value;
        continue;
      }
      if (tok.kind === 'comment') {
        const last = seq[seq.length - 1];
        if (last) {
          last.comment = last.comment ? `${last.comment}\n${tok.text}` : tok.text;
        } else if (isRoot) {
          rootComment = rootComment ? `${rootComment}\n${tok.text}` : tok.text;
        }
        continue;
      }
      if (tok.kind === 'nag') {
        const last = seq[seq.length - 1];
        if (last) {
          (last.nags ??= []).push(tok.value);
        }
        continue;
      }
      if (tok.kind === 'open') {
        const variation = parseSequence(false);
        const last = seq[seq.length - 1];
        if (last && variation.length > 0) {
          (last.variations ??= []).push(variation);
        }
        continue;
      }
      if (tok.kind === 'move') {
        const node: RawMoveNode = {
          san: tok.san,
          ...(tok.isNull ? { isNull: true } : {}),
          ...(tok.nags.length > 0 ? { nags: [...tok.nags] } : {}),
        };
        seq.push(node);
      }
    }
    return seq;
  };

  const moves = parseSequence(true);
  const result = normalizeResult(headers.Result ?? bodyResult);
  const startFen = headers.FEN?.trim() || undefined;
  const hasComments = Boolean(rootComment) || moves.some((m) => Boolean(m.comment));
  const hasVariations = moves.some((m) => Boolean(m.variations && m.variations.length > 0));
  const summary = fallbackSummary ?? buildSummaryFromHeaders(index, headers, moves.length, hasComments, hasVariations);

  return {
    index,
    summary,
    headers,
    ...(startFen ? { startFen } : {}),
    ...(rootComment ? { rootComment } : {}),
    moves,
    result,
  };
}

export class PgnReader implements GameDatabaseReader {
  private readonly filePath: string;
  private readonly sizeBytes: number;
  private fd: number | null;
  private readonly entries: PgnIndexEntry[];
  private playerIndex: IndexedPlayer[] | null = null;

  constructor(filePath: string) {
    const checked = assertDatabaseFile(filePath);
    if (checked.format !== 'pgn') {
      throw new PathGuardError('Attendu un fichier .pgn');
    }
    this.filePath = checked.resolved;
    this.sizeBytes = checked.sizeBytes;
    this.fd = fs.openSync(this.filePath, 'r');
    this.entries = this.buildIndex();
  }

  private buildIndex(): PgnIndexEntry[] {
    const fd = this.fd!;
    const entries: PgnIndexEntry[] = [];
    const buf = Buffer.allocUnsafe(CHUNK_SIZE);
    let filePos = 0;
    let leftover = Buffer.alloc(0);

    let gameStartOffset = -1;
    let inBody = false;
    let currentHeaders: Record<string, string> = {};
    let plyCount = 0;
    let bodyState: { inBrace: boolean; ravDepth: number; hasComments: boolean; hasVariations: boolean; lastMove?: string } = {
      inBrace: false, ravDepth: 0, hasComments: false, hasVariations: false,
    };

    const flushGame = (endOffset: number) => {
      if (gameStartOffset < 0 || endOffset <= gameStartOffset) return;
      if (entries.length >= MAX_INDEXED_GAMES) return;
      const summary = buildSummaryFromHeaders(
        entries.length,
        currentHeaders,
        plyCount,
        bodyState.hasComments,
        bodyState.hasVariations,
      );
      const lastClean = bodyState.lastMove?.replace(/[!?]+$/, '') ?? '';
      const endsInMate = lastClean.endsWith('#') && (summary.result === '1-0' || summary.result === '0-1');
      entries.push({
        offset: gameStartOffset,
        length: endOffset - gameStartOffset,
        summary,
        endsInMate,
      });
      gameStartOffset = -1;
      inBody = false;
      currentHeaders = {};
      plyCount = 0;
      bodyState = { inBrace: false, ravDepth: 0, hasComments: false, hasVariations: false };
    };

    const processLine = (lineStr: string, lineByteOffset: number) => {
      const clean = lineByteOffset === 0 ? lineStr.replace(/^\uFEFF/, '') : lineStr;
      const trimmed = clean.trim();
      if (!trimmed) return;

      const hm = HEADER_RE.exec(clean);
      if (hm) {
        if (inBody) {
          flushGame(lineByteOffset);
        }
        if (gameStartOffset < 0) gameStartOffset = lineByteOffset;
        currentHeaders[hm[1]!] = unescapePgnTag(hm[2]!);
        return;
      }

      if (gameStartOffset < 0) gameStartOffset = lineByteOffset;
      inBody = true;
      plyCount += countLinePlies(clean, bodyState);
    };

    let bytesRead = 0;
    while ((bytesRead = fs.readSync(fd, buf, 0, CHUNK_SIZE, filePos)) > 0) {
      const combined = leftover.length > 0
        ? Buffer.concat([leftover, buf.subarray(0, bytesRead)])
        : buf.subarray(0, bytesRead);
      const baseOffset = filePos - leftover.length;
      let lineStart = 0;

      for (let i = 0; i < combined.length; i++) {
        if (combined[i] === 0x0a) {
          const lineEnd = i > lineStart && combined[i - 1] === 0x0d ? i - 1 : i;
          processLine(combined.toString('utf8', lineStart, lineEnd), baseOffset + lineStart);
          lineStart = i + 1;
        }
      }
      leftover = lineStart < combined.length ? Buffer.from(combined.subarray(lineStart)) : Buffer.alloc(0);
      filePos += bytesRead;
      if (entries.length >= MAX_INDEXED_GAMES) break;
    }

    if (leftover.length > 0 && entries.length < MAX_INDEXED_GAMES) {
      processLine(leftover.toString('utf8'), filePos - leftover.length);
    }
    flushGame(this.sizeBytes);
    return entries;
  }

  info(): GameDbInfo {
    return {
      loaded: true,
      format: 'pgn',
      filePath: this.filePath,
      name: path.basename(this.filePath),
      totalGames: this.entries.length,
      sizeBytes: this.sizeBytes,
    };
  }

  query(filter: GameFilter): GamePage {
    const { page, pageSize, offset } = normalizePagination(filter);
    if (!hasActiveFilter(filter)) {
      const slice = this.entries.slice(offset, offset + pageSize).map((e) => e.summary);
      return {
        items: slice,
        page,
        pageSize,
        totalMatches: this.entries.length,
        hasMore: offset + slice.length < this.entries.length,
      };
    }
    const items: GameSummary[] = [];
    let matches = 0;
    for (const entry of this.entries) {
      if (filter.endsInMate && !entry.endsInMate) continue;
      if (!matchesGameSummary(entry.summary, filter)) continue;
      if (matches >= offset && items.length < pageSize) {
        items.push(entry.summary);
      }
      matches++;
    }
    return {
      items,
      page,
      pageSize,
      totalMatches: matches,
      hasMore: offset + items.length < matches,
    };
  }

  getGame(index: number): LoadedGame {
    if (this.fd === null) throw new PathGuardError('Base PGN fermée');
    if (!Number.isInteger(index) || index < 0 || index >= this.entries.length) {
      throw new PathGuardError(`Index de partie hors limites : ${index}`);
    }
    const entry = this.entries[index]!;
    if (entry.length > MAX_SINGLE_GAME_BYTES) {
      throw new PathGuardError('Partie PGN trop volumineuse (> 2 Mo)');
    }
    const buf = Buffer.allocUnsafe(entry.length);
    const read = fs.readSync(this.fd, buf, 0, entry.length, entry.offset);
    return parseSinglePgn(buf.toString('utf8', 0, read), index, entry.summary);
  }

  pickRandom(filter: GameFilter, rng: () => number = Math.random): GameSummary | null {
    if (this.entries.length === 0) return null;
    if (!hasActiveFilter(filter)) {
      const idx = Math.floor(rng() * this.entries.length);
      return this.entries[Math.min(this.entries.length - 1, Math.max(0, idx))]!.summary;
    }
    // Échantillonnage réservoir uniforme en un seul passage O(n)
    let chosen: GameSummary | null = null;
    let count = 0;
    for (const entry of this.entries) {
      if (filter.endsInMate && !entry.endsInMate) continue;
      if (!matchesGameSummary(entry.summary, filter)) continue;
      count++;
      if (rng() * count < 1) chosen = entry.summary;
    }
    return chosen;
  }

  listPlayers(query: PlayerIndexQuery): PlayerIndexPage {
    if (!this.playerIndex) {
      const counts = new Map<string, number>();
      for (const e of this.entries) {
        const w = e.summary.white.trim();
        const b = e.summary.black.trim();
        if (w && w !== '?') counts.set(w, (counts.get(w) ?? 0) + 1);
        if (b && b !== '?' && b !== w) counts.set(b, (counts.get(b) ?? 0) + 1);
      }
      this.playerIndex = buildSortedPlayerIndex(
        Array.from(counts, ([name, games]) => ({ name, games })),
      );
    }
    return queryPlayerIndex(this.playerIndex, query);
  }

  close(): void {
    if (this.fd !== null) {
      try { fs.closeSync(this.fd); } catch { /* already closed */ }
      this.fd = null;
    }
  }
}
