import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { detectScidCheckmate } from '../src/databases/scidMateDetector';
import { PgnReader } from '../src/databases/pgnReader';
import { Scid5Reader } from '../src/databases/scid5Reader';

const tmpDirs: string[] = [];

function mkTmpDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mychess-mate-'));
  tmpDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tmpDirs.length > 0) {
    const dir = tmpDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/** Construit un buffer .sg4/.sg5 minimal depuis une FEN optionnelle + octets de coups + marqueur fin. */
function makeScidGameBuf(moveBytes: number[], startFen?: string): Buffer {
  const parts: Buffer[] = [Buffer.from([0])]; // fin extra tags
  if (startFen) {
    parts.push(Buffer.from([1])); // flags: hasStartFen
    parts.push(Buffer.from(startFen, 'utf8'));
    parts.push(Buffer.from([0])); // NUL
  } else {
    parts.push(Buffer.from([0])); // flags: standard
  }
  parts.push(Buffer.from([...moveBytes, 0x0f])); // moves + ENCODE_END_GAME
  return Buffer.concat(parts);
}

/** Encode un enregistrement LEB128 pour .sn5. */
function encodeSn5Record(type: number, value: string): Buffer {
  const strBuf = Buffer.from(value, 'utf8');
  let v = strBuf.length * 8 + type;
  const header: number[] = [];
  do {
    let b = v & 0x7f;
    v = Math.floor(v / 128);
    if (v > 0) b |= 0x80;
    header.push(b);
  } while (v > 0);
  return Buffer.concat([Buffer.from(header), strBuf]);
}

function makeSi5Entry(opts: {
  whiteId: number;
  blackId: number;
  eventId: number;
  siteId: number;
  roundId: number;
  resultCode: number; // 0=*, 1=1-0, 2=0-1, 3=1/2-1/2
  plyCount: number;
  sgOffset: number;
  sgLength: number;
}): Buffer {
  const buf = Buffer.alloc(56);
  buf.writeUInt32LE(opts.whiteId, 0);
  buf.writeUInt32LE(opts.blackId, 4);
  buf.writeUInt32LE(opts.eventId, 8);
  buf.writeUInt32LE(opts.siteId, 12);
  buf.writeUInt32LE(opts.roundId, 16);
  buf.writeUInt32LE((opts.plyCount & 0x3ff) << 22, 28);
  buf.writeUInt32LE((opts.sgLength & 0x1ffff) << 15, 32);
  buf.writeUInt32LE(opts.sgOffset >>> 0, 36);
  buf.writeUInt32LE((opts.resultCode & 0x03) << 16, 44);
  return buf;
}

describe('detectScidCheckmate', () => {
  it("détecte le mat du lion (Fool's Mate : 1.f3 e5 2.g4 Qh4#)", () => {
    // Blancs standard : slot 13 = pion f2 (val 1 => +8 = f3), slot 14 = pion g2 (val 15 => +16 = g4)
    // Noirs standard : slot 12 = pion e7 (val 15 => -16 = e5), slot 4 = Dame d8 (diagonale h4=31 : val=file(d8)=3, 2e octet=31+64=95)
    const buf = makeScidGameBuf([
      (13 << 4) | 1,  // 1. f3
      (12 << 4) | 15, // 1... e5
      (14 << 4) | 15, // 2. g4
      (4 << 4) | 3, 95, // 2... Qh4#
    ]);
    const res = detectScidCheckmate(buf);
    expect(res).toEqual({ isMate: true, winner: 'b', plyCount: 4 });
  });

  it('rejette une partie qui ne finit pas par mat (1.f3 e5 2.g4)', () => {
    const buf = makeScidGameBuf([
      (13 << 4) | 1,
      (12 << 4) | 15,
      (14 << 4) | 15,
    ]);
    const res = detectScidCheckmate(buf);
    expect(res.isMate).toBe(false);
    expect(res.plyCount).toBe(3);
  });

  it('détecte un mat du couloir blanc depuis une FEN personnalisée', () => {
    // FEN : 6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1 -> 1. Re8#
    // Blancs : slot 0 = Kg1, slot 1 = Re1 (sq 4, seule pièce rangée 1 avant f2/g2/h2)
    // Re1 -> e8 : rook vertical, val = 8 + rank(7) = 15
    const buf = makeScidGameBuf(
      [(1 << 4) | 15],
      '6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1',
    );
    const res = detectScidCheckmate(buf);
    expect(res).toEqual({ isMate: true, winner: 'w', plyCount: 1 });
  });

  it('rejette un échec où le défenseur peut parer par une interposition', () => {
    // FEN : 3r2k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1 -> 1. Re8+ (Rxe8 légal !)
    // Blancs : slot 0 = Kg1, slot 1 = Re1
    const buf = makeScidGameBuf(
      [(1 << 4) | 15],
      '3r2k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1',
    );
    const res = detectScidCheckmate(buf);
    expect(res.isMate).toBe(false);
  });

  it("reconnaît l'évasion par prise en passant (donc pas échec et mat)", () => {
    // Position où un pion blanc avance de 2 cases (g2-g4) donnant échec au roi noir en h5,
    // toutes les cases du roi sont bloquées, SAUF la prise en passant f4xg3 !
    // FEN : 8/8/6pp/6pk/5p1P/5P1K/6P1/8 w - - 0 1
    // Blancs triés par sq (a1..h8) :
    // slot 0: Kh3(23), slot 1: g2(14), slot 2: f3(21), slot 3: h4(31)
    // 1. g4+ => pion slot 1 avance double (val 15). Roi noir h5(39) attaqué par g4(30).
    // f4(29) peut prendre en passant sur g3(22) !
    const buf = makeScidGameBuf(
      [(1 << 4) | 15],
      '8/8/6pp/6pk/5p1P/5P1K/6P1/8 w - - 0 1',
    );
    const res = detectScidCheckmate(buf);
    expect(res.isMate).toBe(false);
  });

  it('ignore proprement les variantes (RAV) et NAG contenant les octets 13/14/15', () => {
    // Mat du lion avec une variante + NAG=14 insérés après 1...e5
    const buf = makeScidGameBuf([
      (13 << 4) | 1,    // 1. f3
      (12 << 4) | 15,   // 1... e5
      0x0d,             // ENCODE_START_MARKER (variante)
      (12 << 4) | 1,    // 1... e6 (dans variante)
      0x0b, 14,         // ENCODE_NAG avec valeur 14 (= ENCODE_END_MARKER, ne doit pas fermer la variante !)
      (14 << 4) | 15,   // coup dans variante
      0x0e,             // ENCODE_END_MARKER
      (14 << 4) | 15,   // 2. g4
      (4 << 4) | 3, 95, // 2... Qh4#
    ]);
    const res = detectScidCheckmate(buf);
    expect(res).toEqual({ isMate: true, winner: 'b', plyCount: 4 });
  });
});

describe('Filtre endsInMate sur Scid5Reader & PgnReader', () => {
  it('filtre uniquement les parties terminées par mat dans une base .si5', () => {
    const dir = mkTmpDir();
    const base = path.join(dir, 'mates');

    // Namebase minimal
    const sn5 = Buffer.concat([
      encodeSn5Record(0, 'Alice'),
      encodeSn5Record(0, 'Bob'),
      encodeSn5Record(1, 'Club'),
      encodeSn5Record(2, 'Paris'),
      encodeSn5Record(3, '1'),
    ]);
    fs.writeFileSync(`${base}.sn5`, sn5);

    // Partie 0 : 1.f3 e5 2.g4 (pas mat, résultat 0-1)
    const g0 = makeScidGameBuf([(13 << 4) | 1, (12 << 4) | 15, (14 << 4) | 15]);
    // Partie 1 : 1.f3 e5 2.g4 Qh4# (mat, résultat 0-1)
    const g1 = makeScidGameBuf([(13 << 4) | 1, (12 << 4) | 15, (14 << 4) | 15, (4 << 4) | 3, 95]);
    fs.writeFileSync(`${base}.sg5`, Buffer.concat([g0, g1]));

    const e0 = makeSi5Entry({ whiteId: 0, blackId: 1, eventId: 0, siteId: 0, roundId: 0, resultCode: 2, plyCount: 3, sgOffset: 0, sgLength: g0.length });
    const e1 = makeSi5Entry({ whiteId: 0, blackId: 1, eventId: 0, siteId: 0, roundId: 0, resultCode: 2, plyCount: 4, sgOffset: g0.length, sgLength: g1.length });
    fs.writeFileSync(`${base}.si5`, Buffer.concat([e0, e1]));

    const reader = new Scid5Reader(`${base}.si5`);
    try {
      const page = reader.query({ endsInMate: true });
      expect(page.items).toHaveLength(1);
      expect(page.items[0]!.index).toBe(1);

      const picked = reader.pickRandom({ endsInMate: true }, () => 0);
      expect(picked?.index).toBe(1);

      // Impossible si résultat nul + endsInMate
      const empty = reader.query({ endsInMate: true, result: '1/2-1/2' });
      expect(empty.items).toHaveLength(0);
    } finally {
      reader.close();
    }
  });

  it('filtre uniquement les parties terminées par mat dans une base .pgn', () => {
    const dir = mkTmpDir();
    const pgnPath = path.join(dir, 'sample.pgn');
    fs.writeFileSync(pgnPath, [
      '[Event "Test"]',
      '[White "A"]',
      '[Black "B"]',
      '[Result "1-0"]',
      '',
      '1. e4 e5 2. Nf3 Nc6 1-0',
      '',
      '[Event "Test"]',
      '[White "C"]',
      '[Black "D"]',
      '[Result "0-1"]',
      '',
      '1. f3 e5 2. g4 Qh4# 0-1',
      '',
    ].join('\n'));

    const reader = new PgnReader(pgnPath);
    try {
      const page = reader.query({ endsInMate: true });
      expect(page.items).toHaveLength(1);
      expect(page.items[0]!.white).toBe('C');

      const picked = reader.pickRandom({ endsInMate: true }, () => 0);
      expect(picked?.white).toBe('C');
    } finally {
      reader.close();
    }
  });
});
