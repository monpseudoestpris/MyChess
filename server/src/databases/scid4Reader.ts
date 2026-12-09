import fs from 'node:fs';
import path from 'node:path';
import type { GameDbInfo, GameFilter, GamePage, GameResultTag, GameSummary, LoadedGame, PlayerIndexPage, PlayerIndexQuery } from '@rcg/shared';
import { PathGuardError } from '../security/pathGuard';
import {
  assertDatabaseFile,
  buildSortedPlayerIndex,
  hasActiveFilter,
  normalizePagination,
  queryPlayerIndex,
  type GameDatabaseReader,
  type IndexedPlayer,
} from './databaseCommon';
import { decodeScidGameBuffer } from './scidGameDecoder';
import { detectScidCheckmate } from './scidMateDetector';
import { compileScidFilter, decodeScidDate, decodeScidEco } from './scid5Reader';

const SI4_HEADER_SIZE = 182;
const SI4_ENTRY_SIZE = 47;
const SI4_MAGIC = 'Scid.si\0';
const SN4_MAGIC = 'Scid.sn\0';
const SCAN_CHUNK_ENTRIES = 85_000; // ~4 Mo par bloc
const SCAN_CHUNK_BYTES = SCAN_CHUNK_ENTRIES * SI4_ENTRY_SIZE;
const MAX_GAME_BYTES = 2 * 1024 * 1024;
const RANDOM_PROBE_LIMIT = 2_000;
const FILTER_SCAN_TIME_BUDGET_MS = 2_500;

const SCID_RESULTS: readonly GameResultTag[] = ['*', '1-0', '0-1', '1/2-1/2'];

function readUInt24BE(buf: Buffer, off: number): number {
  return (buf[off]! << 16) | (buf[off + 1]! << 8) | buf[off + 2]!;
}

/** Parse un fichier namebase SCID 4 (.sn4) : en-tête 36 octets (big-endian) + tables front-coded. */
export function parseSn4Buffer(buf: Buffer): { players: string[]; events: string[]; sites: string[]; rounds: string[] } {
  if (buf.length < 36 || buf.toString('ascii', 0, 8) !== SN4_MAGIC) {
    throw new PathGuardError('En-tête .sn4 invalide (attendu "Scid.sn")');
  }
  // 8 (magic) + 4 (timestamp) = 12
  const counts = [
    readUInt24BE(buf, 12), // players
    readUInt24BE(buf, 15), // events
    readUInt24BE(buf, 18), // sites
    readUInt24BE(buf, 21), // rounds
  ];
  const maxFreqs = [
    readUInt24BE(buf, 24),
    readUInt24BE(buf, 27),
    readUInt24BE(buf, 30),
    readUInt24BE(buf, 33),
  ];

  let pos = 36;
  const tables: [string[], string[], string[], string[]] = [[], [], [], []];

  for (let t = 0; t < 4; t++) {
    const count = counts[t]!;
    const maxFreq = maxFreqs[t]!;
    const idBytes = count >= 65536 ? 3 : 2;
    const freqBytes = maxFreq >= 65536 ? 3 : maxFreq >= 256 ? 2 : 1;
    const table = new Array<string>(count).fill('');
    let prev = '';

    for (let i = 0; i < count && pos < buf.length; i++) {
      if (pos + idBytes + freqBytes + 1 > buf.length) break;
      const id = idBytes === 3 ? readUInt24BE(buf, pos) : buf.readUInt16BE(pos);
      pos += idBytes;
      pos += freqBytes; // fréquence non nécessaire pour le viewer
      const totalLen = buf[pos++]!;
      const prefixLen = i > 0 && pos < buf.length ? buf[pos++]! : 0;
      const suffixLen = Math.max(0, totalLen - prefixLen);
      if (pos + suffixLen > buf.length) break;
      const suffix = buf.toString('utf8', pos, pos + suffixLen);
      pos += suffixLen;
      const full = prev.slice(0, prefixLen) + suffix;
      prev = full;
      if (id >= 0 && id < count) {
        table[id] = full;
      }
    }
    tables[t] = table;
  }

  return {
    players: tables[0],
    events: tables[1],
    sites: tables[2],
    rounds: tables[3],
  };
}

interface ParsedSi4Entry {
  sgOffset: number;
  sgLength: number;
  whiteId: number;
  blackId: number;
  eventId: number;
  siteId: number;
  roundId: number;
  whiteElo: number;
  blackElo: number;
  datePacked: number;
  ecoCode: number;
  resultCode: number;
  plyCount: number;
  hasComments: boolean;
  hasVariations: boolean;
}

function readSi4Entry(buf: Buffer, off: number): ParsedSi4Entry {
  const sgOffset = buf.readUInt32BE(off);
  const lengthLow = buf.readUInt16BE(off + 4);
  const lengthHigh = buf[off + 6]!;
  const sgLength = lengthLow | ((lengthHigh & 0x80) << 9);

  const wbHigh = buf[off + 9]!;
  const whiteId = buf.readUInt16BE(off + 10) | ((wbHigh & 0xf0) << 12);
  const blackId = buf.readUInt16BE(off + 12) | ((wbHigh & 0x0f) << 16);

  const esrHigh = buf[off + 14]!;
  const eventId = buf.readUInt16BE(off + 15) | ((esrHigh & 0xe0) << 11);
  const siteId = buf.readUInt16BE(off + 17) | ((esrHigh & 0x1c) << 14);
  const roundId = buf.readUInt16BE(off + 19) | ((esrHigh & 0x03) << 16);

  const varCounts = buf.readUInt16BE(off + 21);
  const hasVariations = (varCounts & 0x0f) > 0;
  const hasComments = ((varCounts >>> 4) & 0x0f) > 0;
  const resultCode = (varCounts >>> 12) & 0x03;

  const ecoCode = buf.readUInt16BE(off + 23);
  const dates = buf.readUInt32BE(off + 25);
  const datePacked = dates & 0xfffff;

  const whiteElo = buf.readUInt16BE(off + 29) & 0x0fff;
  const blackElo = buf.readUInt16BE(off + 31) & 0x0fff;
  const plyCount = buf[off + 37]! | ((lengthHigh & 0x03) << 8);

  return {
    sgOffset,
    sgLength,
    whiteId,
    blackId,
    eventId,
    siteId,
    roundId,
    whiteElo,
    blackElo,
    datePacked,
    ecoCode,
    resultCode,
    plyCount,
    hasComments,
    hasVariations,
  };
}

export class Scid4Reader implements GameDatabaseReader {
  private readonly si4Path: string;
  private readonly sn4Path: string;
  private readonly sg4Path: string;
  private readonly totalGames: number;
  private readonly totalSizeBytes: number;
  private readonly nb: { players: string[]; events: string[]; sites: string[]; rounds: string[] };
  private playerIndex: IndexedPlayer[] | null = null;
  private si4Fd: number | null;
  private sg4Fd: number | null;

  constructor(si4FilePath: string) {
    const checked = assertDatabaseFile(si4FilePath);
    if (checked.format !== 'si4') {
      throw new PathGuardError('Attendu un fichier .si4');
    }
    this.si4Path = checked.resolved;
    const base = this.si4Path.slice(0, -4);
    this.sn4Path = `${base}.sn4`;
    this.sg4Path = `${base}.sg4`;

    let sn4Size = 0;
    let sg4Size = 0;
    try {
      sn4Size = Number(fs.statSync(this.sn4Path, { bigint: true }).size);
    } catch {
      throw new PathGuardError(`Fichier compagnon introuvable : ${path.basename(this.sn4Path)}`);
    }
    try {
      sg4Size = Number(fs.statSync(this.sg4Path, { bigint: true }).size);
    } catch {
      throw new PathGuardError(`Fichier compagnon introuvable : ${path.basename(this.sg4Path)}`);
    }

    if (checked.sizeBytes < SI4_HEADER_SIZE) {
      throw new PathGuardError('Fichier .si4 tronqué (< 182 octets)');
    }
    this.si4Fd = fs.openSync(this.si4Path, 'r');
    const hdr = Buffer.allocUnsafe(SI4_HEADER_SIZE);
    fs.readSync(this.si4Fd, hdr, 0, SI4_HEADER_SIZE, 0);
    if (hdr.toString('ascii', 0, 8) !== SI4_MAGIC) {
      fs.closeSync(this.si4Fd);
      this.si4Fd = null;
      throw new PathGuardError('En-tête .si4 invalide (attendu "Scid.si")');
    }

    const headerNumGames = readUInt24BE(hdr, 14);
    const maxBySize = Math.floor((checked.sizeBytes - SI4_HEADER_SIZE) / SI4_ENTRY_SIZE);
    this.totalGames = Math.min(headerNumGames || maxBySize, maxBySize);
    this.totalSizeBytes = checked.sizeBytes + sn4Size + sg4Size;
    this.nb = parseSn4Buffer(fs.readFileSync(this.sn4Path));
    this.sg4Fd = fs.openSync(this.sg4Path, 'r');
  }

  private toSummary(index: number, e: ParsedSi4Entry): GameSummary {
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

  private matchesEntry(e: ParsedSi4Entry, f: ReturnType<typeof compileScidFilter>): boolean {
    if (f.playerMask && !f.playerMask[e.whiteId] && !f.playerMask[e.blackId]) return false;
    if (f.whiteMask && !f.whiteMask[e.whiteId]) return false;
    if (f.blackMask && !f.blackMask[e.blackId]) return false;
    if (f.eventMask && !f.eventMask[e.eventId]) return false;
    if (f.resultCode !== undefined && e.resultCode !== f.resultCode) return false;
    if (f.endsInMate && e.resultCode !== 1 && e.resultCode !== 2) return false;
    if (f.minPlies !== undefined && e.plyCount < f.minPlies) return false;
    if (f.minElo !== undefined && Math.max(e.whiteElo, e.blackElo) < f.minElo) return false;
    if (f.maxElo !== undefined) {
      const highest = Math.max(e.whiteElo, e.blackElo);
      if (highest === 0 || highest > f.maxElo) return false;
    }
    if (f.minYear !== undefined || f.maxYear !== undefined) {
      const year = (e.datePacked >>> 9) & 0x7ff;
      if (f.minYear !== undefined && year < f.minYear) return false;
      if (f.maxYear !== undefined && (year === 0 || year > f.maxYear)) return false;
    }
    if (f.ecoPrefix) {
      const eco = decodeScidEco(e.ecoCode);
      if (!eco || !eco.startsWith(f.ecoPrefix)) return false;
    }
    return true;
  }

  private readSingleEntry(index: number): ParsedSi4Entry {
    if (this.si4Fd === null) throw new PathGuardError('Base SCID 4 fermée');
    if (!Number.isInteger(index) || index < 0 || index >= this.totalGames) {
      throw new PathGuardError(`Index de partie hors limites : ${index}`);
    }
    const buf = Buffer.allocUnsafe(SI4_ENTRY_SIZE);
    fs.readSync(this.si4Fd, buf, 0, SI4_ENTRY_SIZE, SI4_HEADER_SIZE + index * SI4_ENTRY_SIZE);
    return readSi4Entry(buf, 0);
  }

  info(): GameDbInfo {
    return {
      loaded: true,
      format: 'si4',
      filePath: this.si4Path,
      name: path.basename(this.si4Path),
      totalGames: this.totalGames,
      sizeBytes: this.totalSizeBytes,
    };
  }

  query(filter: GameFilter): GamePage {
    if (this.si4Fd === null) throw new PathGuardError('Base SCID 4 fermée');
    const { page, pageSize, offset } = normalizePagination(filter);

    if (!hasActiveFilter(filter)) {
      const start = Math.min(offset, this.totalGames);
      const count = Math.max(0, Math.min(pageSize, this.totalGames - start));
      const items: GameSummary[] = [];
      if (count > 0) {
        const buf = Buffer.allocUnsafe(count * SI4_ENTRY_SIZE);
        fs.readSync(this.si4Fd, buf, 0, count * SI4_ENTRY_SIZE, SI4_HEADER_SIZE + start * SI4_ENTRY_SIZE);
        for (let i = 0; i < count; i++) {
          items.push(this.toSummary(start + i, readSi4Entry(buf, i * SI4_ENTRY_SIZE)));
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
    const needed = offset + pageSize + 1;
    const deadline = Date.now() + FILTER_SCAN_TIME_BUDGET_MS;
    let matches = 0;
    let scanned = 0;
    let truncated = false;
    let hasMore = false;

    for (let baseIdx = 0; baseIdx < this.totalGames; baseIdx += SCAN_CHUNK_ENTRIES) {
      const toRead = Math.min(SCAN_CHUNK_ENTRIES, this.totalGames - baseIdx);
      const bytes = fs.readSync(this.si4Fd, chunk, 0, toRead * SI4_ENTRY_SIZE, SI4_HEADER_SIZE + baseIdx * SI4_ENTRY_SIZE);
      const entriesInChunk = Math.floor(bytes / SI4_ENTRY_SIZE);
      for (let i = 0; i < entriesInChunk; i++) {
        scanned++;
        const entry = readSi4Entry(chunk, i * SI4_ENTRY_SIZE);
        if (!this.matchesEntry(entry, compiled)) continue;
        if (compiled.endsInMate && !this.entryEndsInMate(entry, compiled.minPlies)) continue;
        if (matches >= offset && items.length < pageSize) {
          items.push(this.toSummary(baseIdx + i, entry));
        }
        matches++;
        if (matches >= needed && (this.totalGames > 200_000 || compiled.endsInMate)) {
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
    if (this.sg4Fd === null) throw new PathGuardError('Base SCID 4 fermée');
    const entry = this.readSingleEntry(index);
    const summary = this.toSummary(index, entry);
    if (entry.sgLength > MAX_GAME_BYTES) {
      throw new PathGuardError('Partie SCID 4 trop volumineuse');
    }
    const gameBuf = Buffer.allocUnsafe(entry.sgLength);
    const read = entry.sgLength > 0
      ? fs.readSync(this.sg4Fd, gameBuf, 0, entry.sgLength, entry.sgOffset)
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

  private entryEndsInMate(entry: ParsedSi4Entry, minPlies?: number): boolean {
    if (this.sg4Fd === null) return false;
    if (entry.resultCode !== 1 && entry.resultCode !== 2) return false;
    if (entry.sgLength <= 0 || entry.sgLength > MAX_GAME_BYTES) return false;
    const gameBuf = Buffer.allocUnsafe(entry.sgLength);
    const read = fs.readSync(this.sg4Fd, gameBuf, 0, entry.sgLength, entry.sgOffset);
    const res = detectScidCheckmate(gameBuf.subarray(0, read));
    if (!res.isMate) return false;
    if (minPlies !== undefined && res.plyCount < minPlies) return false;
    return (entry.resultCode === 1 && res.winner === 'w') || (entry.resultCode === 2 && res.winner === 'b');
  }

  pickRandom(filter: GameFilter, rng: () => number = Math.random): GameSummary | null {
    if (this.si4Fd === null || this.totalGames === 0) return null;
    if (!hasActiveFilter(filter)) {
      const idx = Math.min(this.totalGames - 1, Math.max(0, Math.floor(rng() * this.totalGames)));
      return this.toSummary(idx, this.readSingleEntry(idx));
    }
    const compiled = compileScidFilter(this.nb, filter);
    if (compiled.impossible) return null;

    const probes = Math.min(compiled.endsInMate ? 4_000 : RANDOM_PROBE_LIMIT, this.totalGames);
    for (let p = 0; p < probes; p++) {
      const idx = Math.min(this.totalGames - 1, Math.max(0, Math.floor(rng() * this.totalGames)));
      const entry = this.readSingleEntry(idx);
      if (!this.matchesEntry(entry, compiled)) continue;
      if (compiled.endsInMate && !this.entryEndsInMate(entry, compiled.minPlies)) continue;
      return this.toSummary(idx, entry);
    }

    const chunk = Buffer.allocUnsafe(SCAN_CHUNK_BYTES);
    const deadline = Date.now() + FILTER_SCAN_TIME_BUDGET_MS;
    let chosen: GameSummary | null = null;
    let count = 0;
    for (let baseIdx = 0; baseIdx < this.totalGames; baseIdx += SCAN_CHUNK_ENTRIES) {
      const toRead = Math.min(SCAN_CHUNK_ENTRIES, this.totalGames - baseIdx);
      const bytes = fs.readSync(this.si4Fd, chunk, 0, toRead * SI4_ENTRY_SIZE, SI4_HEADER_SIZE + baseIdx * SI4_ENTRY_SIZE);
      const entriesInChunk = Math.floor(bytes / SI4_ENTRY_SIZE);
      for (let i = 0; i < entriesInChunk; i++) {
        const entry = readSi4Entry(chunk, i * SI4_ENTRY_SIZE);
        if (!this.matchesEntry(entry, compiled)) continue;
        if (compiled.endsInMate && !this.entryEndsInMate(entry, compiled.minPlies)) continue;
        count++;
        if (rng() * count < 1) chosen = this.toSummary(baseIdx + i, entry);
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
    if (this.si4Fd !== null) {
      try { fs.closeSync(this.si4Fd); } catch { /* closed */ }
      this.si4Fd = null;
    }
    if (this.sg4Fd !== null) {
      try { fs.closeSync(this.sg4Fd); } catch { /* closed */ }
      this.sg4Fd = null;
    }
  }
}
