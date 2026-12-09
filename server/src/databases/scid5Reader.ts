import fs from 'node:fs';
import path from 'node:path';
import type { GameDbInfo, GameFilter, GamePage, GameResultTag, GameSummary, LoadedGame, PlayerIndexPage, PlayerIndexQuery } from '@rcg/shared';
import { PathGuardError } from '../security/pathGuard';
import {
  assertDatabaseFile,
  buildSortedPlayerIndex,
  hasActiveFilter,
  nameMatchesTokens,
  nameQueryTokens,
  normalizeName,
  normalizePagination,
  queryPlayerIndex,
  type GameDatabaseReader,
  type IndexedPlayer,
} from './databaseCommon';
import { decodeScidGameBuffer } from './scidGameDecoder';
import { detectScidCheckmate } from './scidMateDetector';

const SI5_ENTRY_SIZE = 56;
const SCAN_CHUNK_ENTRIES = 73_142; // ~4 Mo par lecture séquentielle
const SCAN_CHUNK_BYTES = SCAN_CHUNK_ENTRIES * SI5_ENTRY_SIZE;
const MAX_GAME_BYTES = 2 * 1024 * 1024;
const RANDOM_PROBE_LIMIT = 2_000;
const RANDOM_MATE_PROBE_LIMIT = 4_000;
const FILTER_SCAN_TIME_BUDGET_MS = 2_500;
const TWO_POW_32 = 4294967296;

const SCID_RESULTS: readonly GameResultTag[] = ['*', '1-0', '0-1', '1/2-1/2'];

/** Décode un code ECO SCID (16 bits) en chaîne standard A00–E99. */
export function decodeScidEco(ecoCode: number): string | undefined {
  if (!ecoCode || ecoCode <= 0) return undefined;
  const base = Math.floor((ecoCode - 1) / 131);
  if (base < 0 || base >= 500) return undefined;
  const letter = String.fromCharCode(65 + Math.floor(base / 100));
  const num = String(base % 100).padStart(2, '0');
  return `${letter}${num}`;
}

/** Décode une date SCID 20 bits (bits 0..4 jour, 5..8 mois, 9..19 année). */
export function decodeScidDate(packed: number): { date: string; year?: number } {
  const day = packed & 0x1f;
  const month = (packed >>> 5) & 0x0f;
  const year = (packed >>> 9) & 0x7ff;
  const yStr = year > 0 ? String(year).padStart(4, '0') : '????';
  const mStr = month > 0 && month <= 12 ? String(month).padStart(2, '0') : '??';
  const dStr = day > 0 && day <= 31 ? String(day).padStart(2, '0') : '??';
  return { date: `${yStr}.${mStr}.${dStr}`, ...(year > 0 ? { year } : {}) };
}

interface ScidNamebase {
  players: string[];
  events: string[];
  sites: string[];
  rounds: string[];
}

/** Parse un fichier .sn5 (enregistrements LEB128 + UTF-8 sans en-tête). */
export function parseSn5Buffer(buf: Buffer): ScidNamebase {
  const players: string[] = [];
  const events: string[] = [];
  const sites: string[] = [];
  const rounds: string[] = [];
  const buckets = [players, events, sites, rounds];

  let pos = 0;
  const len = buf.length;
  while (pos < len) {
    let v = 0;
    let shift = 0;
    while (pos < len) {
      const b = buf[pos++]!;
      v += (b & 0x7f) * (2 ** shift);
      if ((b & 0x80) === 0) break;
      shift += 7;
      if (shift > 35) break;
    }
    const type = v & 0x07;
    const strLen = Math.floor(v / 8);
    if (pos + strLen > len) break;
    const str = buf.toString('utf8', pos, pos + strLen);
    pos += strLen;
    if (type < 4) {
      buckets[type]!.push(str);
    }
  }
  return { players, events, sites, rounds };
}

/** Bitset des IDs du namebase contenant tous les mots de la requête (ordre, casse et accents ignorés). */
export function buildNameMatchMask(names: readonly string[], query: string): { mask: Uint8Array; count: number } {
  const tokens = nameQueryTokens(query);
  const mask = new Uint8Array(names.length);
  let count = 0;
  for (let i = 0; i < names.length; i++) {
    if (nameMatchesTokens(normalizeName(names[i]!), tokens)) {
      mask[i] = 1;
      count++;
    }
  }
  return { mask, count };
}

interface CompiledScidFilter {
  impossible: boolean;
  playerMask?: Uint8Array;
  whiteMask?: Uint8Array;
  blackMask?: Uint8Array;
  eventMask?: Uint8Array;
  ecoPrefix?: string;
  resultCode?: number;
  minYear?: number;
  maxYear?: number;
  minElo?: number;
  maxElo?: number;
  minPlies?: number;
  endsInMate?: boolean;
}

export function compileScidFilter(nb: ScidNamebase, filter: GameFilter): CompiledScidFilter {
  const out: CompiledScidFilter = { impossible: false };
  if (filter.player?.trim()) {
    const m = buildNameMatchMask(nb.players, filter.player);
    if (m.count === 0) return { impossible: true };
    out.playerMask = m.mask;
  }
  if (filter.white?.trim()) {
    const m = buildNameMatchMask(nb.players, filter.white);
    if (m.count === 0) return { impossible: true };
    out.whiteMask = m.mask;
  }
  if (filter.black?.trim()) {
    const m = buildNameMatchMask(nb.players, filter.black);
    if (m.count === 0) return { impossible: true };
    out.blackMask = m.mask;
  }
  if (filter.event?.trim()) {
    const m = buildNameMatchMask(nb.events, filter.event);
    if (m.count === 0) return { impossible: true };
    out.eventMask = m.mask;
  }
  if (filter.eco?.trim()) out.ecoPrefix = filter.eco.trim().toUpperCase();
  if (filter.result) {
    const idx = SCID_RESULTS.indexOf(filter.result);
    if (idx >= 0) out.resultCode = idx;
  }
  if (filter.minYear !== undefined) out.minYear = filter.minYear;
  if (filter.maxYear !== undefined) out.maxYear = filter.maxYear;
  if (filter.minElo !== undefined) out.minElo = filter.minElo;
  if (filter.maxElo !== undefined) out.maxElo = filter.maxElo;
  if (filter.minPlies !== undefined) out.minPlies = filter.minPlies;
  if (filter.endsInMate) {
    if (out.resultCode === 0 || out.resultCode === 3) return { impossible: true };
    out.endsInMate = true;
  }
  return out;
}

interface ParsedSi5Entry {
  whiteId: number;
  blackId: number;
  eventId: number;
  siteId: number;
  roundId: number;
  whiteElo: number;
  blackElo: number;
  datePacked: number;
  plyCount: number;
  sgOffset: number;
  sgLength: number;
  ecoCode: number;
  resultCode: number;
  hasComments: boolean;
  hasVariations: boolean;
}

function readSi5Entry(buf: Buffer, off: number): ParsedSi5Entry {
  const w0 = buf.readUInt32LE(off);
  const w1 = buf.readUInt32LE(off + 4);
  const w2 = buf.readUInt32LE(off + 8);
  const w3 = buf.readUInt32LE(off + 12);
  const w4 = buf.readUInt32LE(off + 16);
  const w5 = buf.readUInt32LE(off + 20);
  const w6 = buf.readUInt32LE(off + 24);
  const w7 = buf.readUInt32LE(off + 28);
  const w8 = buf.readUInt32LE(off + 32);
  const w9 = buf.readUInt32LE(off + 36);
  const w11 = buf.readUInt32LE(off + 44);

  const offsetHigh = w8 & 0x7fff;
  const sgLength = (w8 >>> 15) & 0x1ffff;
  const sgOffset = offsetHigh * TWO_POW_32 + w9;

  return {
    whiteId: w0 & 0x0fffffff,
    blackId: w1 & 0x0fffffff,
    eventId: w2 & 0x0fffffff,
    siteId: w3 & 0x0fffffff,
    roundId: w4 & 0x0fffffff,
    datePacked: w5 & 0xfffff,
    whiteElo: (w5 >>> 20) & 0xfff,
    blackElo: (w6 >>> 20) & 0xfff,
    plyCount: (w7 >>> 22) & 0x3ff,
    sgOffset,
    sgLength,
    ecoCode: w11 & 0xffff,
    resultCode: (w11 >>> 16) & 0x03,
    hasComments: (w0 >>> 28) > 0,
    hasVariations: (w1 >>> 28) > 0,
  };
}

function matchesCompiledSi5(buf: Buffer, off: number, f: CompiledScidFilter): boolean {
  const w0 = buf.readUInt32LE(off);
  const w1 = buf.readUInt32LE(off + 4);
  if (f.playerMask) {
    const wid = w0 & 0x0fffffff;
    const bid = w1 & 0x0fffffff;
    if (!f.playerMask[wid] && !f.playerMask[bid]) return false;
  }
  if (f.whiteMask && !f.whiteMask[w0 & 0x0fffffff]) return false;
  if (f.blackMask && !f.blackMask[w1 & 0x0fffffff]) return false;
  if (f.eventMask) {
    const eid = buf.readUInt32LE(off + 8) & 0x0fffffff;
    if (!f.eventMask[eid]) return false;
  }
  if (f.minYear !== undefined || f.maxYear !== undefined || f.minElo !== undefined || f.maxElo !== undefined) {
    const w5 = buf.readUInt32LE(off + 20);
    if (f.minYear !== undefined || f.maxYear !== undefined) {
      const year = (w5 >>> 9) & 0x7ff;
      if (f.minYear !== undefined && year < f.minYear) return false;
      if (f.maxYear !== undefined && (year === 0 || year > f.maxYear)) return false;
    }
    if (f.minElo !== undefined || f.maxElo !== undefined) {
      const wElo = (w5 >>> 20) & 0xfff;
      const bElo = (buf.readUInt32LE(off + 24) >>> 20) & 0xfff;
      const highest = Math.max(wElo, bElo);
      if (f.minElo !== undefined && highest < f.minElo) return false;
      if (f.maxElo !== undefined && (highest === 0 || highest > f.maxElo)) return false;
    }
  }
  if (f.minPlies !== undefined) {
    const ply = (buf.readUInt32LE(off + 28) >>> 22) & 0x3ff;
    if (ply < f.minPlies) return false;
  }
  if (f.resultCode !== undefined || f.ecoPrefix || f.endsInMate) {
    const w11 = buf.readUInt32LE(off + 44);
    const resCode = (w11 >>> 16) & 0x03;
    if (f.resultCode !== undefined && resCode !== f.resultCode) return false;
    if (f.endsInMate && resCode !== 1 && resCode !== 2) return false;
    if (f.ecoPrefix) {
      const eco = decodeScidEco(w11 & 0xffff);
      if (!eco || !eco.startsWith(f.ecoPrefix)) return false;
    }
  }
  return true;
}

export class Scid5Reader implements GameDatabaseReader {
  private readonly si5Path: string;
  private readonly sn5Path: string;
  private readonly sg5Path: string;
  private readonly totalGames: number;
  private readonly totalSizeBytes: number;
  private readonly nb: ScidNamebase;
  private playerIndex: IndexedPlayer[] | null = null;
  private si5Fd: number | null;
  private sg5Fd: number | null;

  constructor(si5FilePath: string) {
    const checked = assertDatabaseFile(si5FilePath);
    if (checked.format !== 'si5') {
      throw new PathGuardError('Attendu un fichier .si5');
    }
    this.si5Path = checked.resolved;
    const base = this.si5Path.slice(0, -4);
    this.sn5Path = `${base}.sn5`;
    this.sg5Path = `${base}.sg5`;

    let sn5Size = 0;
    let sg5Size = 0;
    try {
      sn5Size = Number(fs.statSync(this.sn5Path, { bigint: true }).size);
    } catch {
      throw new PathGuardError(`Fichier compagnon introuvable : ${path.basename(this.sn5Path)}`);
    }
    try {
      sg5Size = Number(fs.statSync(this.sg5Path, { bigint: true }).size);
    } catch {
      throw new PathGuardError(`Fichier compagnon introuvable : ${path.basename(this.sg5Path)}`);
    }

    this.totalGames = Math.floor(checked.sizeBytes / SI5_ENTRY_SIZE);
    this.totalSizeBytes = checked.sizeBytes + sn5Size + sg5Size;
    this.nb = parseSn5Buffer(fs.readFileSync(this.sn5Path));
    this.si5Fd = fs.openSync(this.si5Path, 'r');
    this.sg5Fd = fs.openSync(this.sg5Path, 'r');
  }

  private toSummary(index: number, e: ParsedSi5Entry): GameSummary {
    const { date, year } = decodeScidDate(e.datePacked);
    const eco = decodeScidEco(e.ecoCode);
    return {
      index,
      white: this.nb.players[e.whiteId] ?? '?',
      black: this.nb.players[e.blackId] ?? '?',
      ...(e.whiteElo > 0 ? { whiteElo: e.whiteElo } : {}),
      ...(e.blackElo > 0 ? { blackElo: e.blackElo } : {}),
      event: this.nb.events[e.eventId] ?? '?',
      site: this.nb.sites[e.siteId] ?? '?',
      date,
      ...(year !== undefined ? { year } : {}),
      round: this.nb.rounds[e.roundId] ?? '?',
      result: SCID_RESULTS[e.resultCode] ?? '*',
      ...(eco ? { eco } : {}),
      plyCount: e.plyCount,
      hasComments: e.hasComments,
      hasVariations: e.hasVariations,
    };
  }

  private readSingleEntry(index: number): ParsedSi5Entry {
    if (this.si5Fd === null) throw new PathGuardError('Base SCID 5 fermée');
    if (!Number.isInteger(index) || index < 0 || index >= this.totalGames) {
      throw new PathGuardError(`Index de partie hors limites : ${index}`);
    }
    const buf = Buffer.allocUnsafe(SI5_ENTRY_SIZE);
    fs.readSync(this.si5Fd, buf, 0, SI5_ENTRY_SIZE, index * SI5_ENTRY_SIZE);
    return readSi5Entry(buf, 0);
  }

  private entryEndsInMate(entry: ParsedSi5Entry, minPlies?: number): boolean {
    if (this.sg5Fd === null) return false;
    if (entry.resultCode !== 1 && entry.resultCode !== 2) return false;
    if (entry.sgLength <= 0 || entry.sgLength > MAX_GAME_BYTES) return false;
    const gameBuf = Buffer.allocUnsafe(entry.sgLength);
    const read = fs.readSync(this.sg5Fd, gameBuf, 0, entry.sgLength, entry.sgOffset);
    const res = detectScidCheckmate(gameBuf.subarray(0, read));
    if (!res.isMate) return false;
    if (minPlies !== undefined && res.plyCount < minPlies) return false;
    return (entry.resultCode === 1 && res.winner === 'w') || (entry.resultCode === 2 && res.winner === 'b');
  }

  info(): GameDbInfo {
    return {
      loaded: true,
      format: 'si5',
      filePath: this.si5Path,
      name: path.basename(this.si5Path),
      totalGames: this.totalGames,
      sizeBytes: this.totalSizeBytes,
    };
  }

  query(filter: GameFilter): GamePage {
    if (this.si5Fd === null) throw new PathGuardError('Base SCID 5 fermée');
    const { page, pageSize, offset } = normalizePagination(filter);

    // Sans filtre : lecture directe O(1) des seules entrées demandées
    if (!hasActiveFilter(filter)) {
      const start = Math.min(offset, this.totalGames);
      const count = Math.max(0, Math.min(pageSize, this.totalGames - start));
      const items: GameSummary[] = [];
      if (count > 0) {
        const buf = Buffer.allocUnsafe(count * SI5_ENTRY_SIZE);
        fs.readSync(this.si5Fd, buf, 0, count * SI5_ENTRY_SIZE, start * SI5_ENTRY_SIZE);
        for (let i = 0; i < count; i++) {
          items.push(this.toSummary(start + i, readSi5Entry(buf, i * SI5_ENTRY_SIZE)));
        }
      }
      return {
        items,
        page,
        pageSize,
        totalMatches: this.totalGames,
        hasMore: start + count < this.totalGames,
      };
    }

    const compiled = compileScidFilter(this.nb, filter);
    if (compiled.impossible) {
      return { items: [], page, pageSize, totalMatches: 0, hasMore: false };
    }

    const items: GameSummary[] = [];
    const chunk = Buffer.allocUnsafe(SCAN_CHUNK_BYTES);
    const needed = offset + pageSize + 1; // +1 pour savoir hasMore
    const deadline = Date.now() + FILTER_SCAN_TIME_BUDGET_MS;
    let matches = 0;
    let scanned = 0;
    let truncated = false;
    let hasMore = false;

    for (let baseIdx = 0; baseIdx < this.totalGames; baseIdx += SCAN_CHUNK_ENTRIES) {
      const toRead = Math.min(SCAN_CHUNK_ENTRIES, this.totalGames - baseIdx);
      const bytes = fs.readSync(this.si5Fd, chunk, 0, toRead * SI5_ENTRY_SIZE, baseIdx * SI5_ENTRY_SIZE);
      const entriesInChunk = Math.floor(bytes / SI5_ENTRY_SIZE);

      let mateChecks = 0;
      for (let i = 0; i < entriesInChunk; i++) {
        const off = i * SI5_ENTRY_SIZE;
        scanned++;
        if (!matchesCompiledSi5(chunk, off, compiled)) continue;
        let parsed: ParsedSi5Entry | undefined;
        if (compiled.endsInMate) {
          parsed = readSi5Entry(chunk, off);
          if (!this.entryEndsInMate(parsed, compiled.minPlies)) {
            if ((++mateChecks & 0xff) === 0 && Date.now() > deadline) {
              truncated = true;
              hasMore = baseIdx + i + 1 < this.totalGames;
              break;
            }
            continue;
          }
        }
        if (matches >= offset && items.length < pageSize) {
          items.push(this.toSummary(baseIdx + i, parsed ?? readSi5Entry(chunk, off)));
        }
        matches++;
        if (matches >= needed && (this.totalGames > 200_000 || compiled.endsInMate)) {
          // Sur très grosse base ou filtre mat, arrêt anticipé dès qu'on a la page + preuve qu'il y en a d'autres
          hasMore = true;
          truncated = true;
          break;
        }
      }
      if (truncated) break;
      if (Date.now() > deadline) {
        truncated = true;
        hasMore = baseIdx + entriesInChunk < this.totalGames;
        break;
      }
    }

    return {
      items,
      page,
      pageSize,
      totalMatches: truncated ? null : matches,
      hasMore: truncated ? hasMore : offset + items.length < matches,
      scannedCount: scanned,
      ...(truncated ? { truncated: true } : {}),
    };
  }

  getGame(index: number): LoadedGame {
    if (this.sg5Fd === null) throw new PathGuardError('Base SCID 5 fermée');
    const entry = this.readSingleEntry(index);
    const summary = this.toSummary(index, entry);
    if (entry.sgLength > MAX_GAME_BYTES) {
      throw new PathGuardError('Partie SCID 5 trop volumineuse');
    }
    const gameBuf = Buffer.allocUnsafe(entry.sgLength);
    const read = entry.sgLength > 0
      ? fs.readSync(this.sg5Fd, gameBuf, 0, entry.sgLength, entry.sgOffset)
      : 0;
    const decoded = decodeScidGameBuffer(gameBuf.subarray(0, read));
    const headers: Record<string, string> = {
      Event: summary.event,
      Site: summary.site,
      Date: summary.date,
      Round: summary.round,
      White: summary.white,
      Black: summary.black,
      Result: summary.result,
      ...(summary.whiteElo ? { WhiteElo: String(summary.whiteElo) } : {}),
      ...(summary.blackElo ? { BlackElo: String(summary.blackElo) } : {}),
      ...(summary.eco ? { ECO: summary.eco } : {}),
      ...decoded.extraTags,
    };

    return {
      index,
      summary,
      headers,
      ...(decoded.startFen ? { startFen: decoded.startFen } : {}),
      ...(decoded.rootComment ? { rootComment: decoded.rootComment } : {}),
      moves: decoded.moves,
      result: summary.result,
    };
  }

  pickRandom(filter: GameFilter, rng: () => number = Math.random): GameSummary | null {
    if (this.si5Fd === null || this.totalGames === 0) return null;

    if (!hasActiveFilter(filter)) {
      const idx = Math.min(this.totalGames - 1, Math.max(0, Math.floor(rng() * this.totalGames)));
      return this.toSummary(idx, this.readSingleEntry(idx));
    }

    const compiled = compileScidFilter(this.nb, filter);
    if (compiled.impossible) return null;

    // Phase 1 : sondage aléatoire O(1) rapide (idéal sur 13,5M parties avec filtres larges ou mat)
    const probeBuf = Buffer.allocUnsafe(SI5_ENTRY_SIZE);
    const probeLimit = compiled.endsInMate ? RANDOM_MATE_PROBE_LIMIT : RANDOM_PROBE_LIMIT;
    const probes = Math.min(probeLimit, this.totalGames);
    const phase1Deadline = Date.now() + FILTER_SCAN_TIME_BUDGET_MS;
    for (let p = 0; p < probes; p++) {
      const idx = Math.min(this.totalGames - 1, Math.max(0, Math.floor(rng() * this.totalGames)));
      fs.readSync(this.si5Fd, probeBuf, 0, SI5_ENTRY_SIZE, idx * SI5_ENTRY_SIZE);
      if (!matchesCompiledSi5(probeBuf, 0, compiled)) continue;
      const parsed = readSi5Entry(probeBuf, 0);
      if (compiled.endsInMate && !this.entryEndsInMate(parsed, compiled.minPlies)) {
        if ((p & 0x3f) === 0 && Date.now() > phase1Deadline) break;
        continue;
      }
      return this.toSummary(idx, parsed);
    }

    // Phase 2 : repli scan séquentiel par blocs avec réservoir uniforme (filtres rares)
    const chunk = Buffer.allocUnsafe(SCAN_CHUNK_BYTES);
    const deadline = Date.now() + FILTER_SCAN_TIME_BUDGET_MS;
    let chosen: GameSummary | null = null;
    let count = 0;
    let mateChecks = 0;

    for (let baseIdx = 0; baseIdx < this.totalGames; baseIdx += SCAN_CHUNK_ENTRIES) {
      const toRead = Math.min(SCAN_CHUNK_ENTRIES, this.totalGames - baseIdx);
      const bytes = fs.readSync(this.si5Fd, chunk, 0, toRead * SI5_ENTRY_SIZE, baseIdx * SI5_ENTRY_SIZE);
      const entriesInChunk = Math.floor(bytes / SI5_ENTRY_SIZE);
      for (let i = 0; i < entriesInChunk; i++) {
        const off = i * SI5_ENTRY_SIZE;
        if (!matchesCompiledSi5(chunk, off, compiled)) continue;
        let parsed: ParsedSi5Entry | undefined;
        if (compiled.endsInMate) {
          parsed = readSi5Entry(chunk, off);
          if (!this.entryEndsInMate(parsed, compiled.minPlies)) {
            if ((++mateChecks & 0xff) === 0 && Date.now() > deadline) return chosen;
            continue;
          }
        }
        count++;
        if (rng() * count < 1) {
          chosen = this.toSummary(baseIdx + i, parsed ?? readSi5Entry(chunk, off));
        }
        if (compiled.endsInMate && count >= 16 && Date.now() > deadline - 1500) {
          return chosen;
        }
      }
      if (Date.now() > deadline && chosen) break;
    }
    return chosen;
  }

  listPlayers(query: PlayerIndexQuery): PlayerIndexPage {
    if (!this.playerIndex) {
      this.playerIndex = buildSortedPlayerIndex(this.nb.players);
    }
    return queryPlayerIndex(this.playerIndex, query);
  }

  close(): void {
    if (this.si5Fd !== null) {
      try { fs.closeSync(this.si5Fd); } catch { /* closed */ }
      this.si5Fd = null;
    }
    if (this.sg5Fd !== null) {
      try { fs.closeSync(this.sg5Fd); } catch { /* closed */ }
      this.sg5Fd = null;
    }
  }
}
