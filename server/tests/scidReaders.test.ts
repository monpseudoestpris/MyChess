import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { Scid5Reader, decodeScidDate, decodeScidEco } from '../src/databases/scid5Reader';
import { Scid4Reader } from '../src/databases/scid4Reader';

const tmpDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mychess-scid-'));
  tmpDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tmpDirs.length > 0) {
    fs.rmSync(tmpDirs.pop()!, { recursive: true, force: true });
  }
});

const packDate = (y: number, m: number, d: number) => ((y & 0x7ff) << 9) | ((m & 0x0f) << 5) | (d & 0x1f);
const encodeEco = (letter: string, num: number) => ((letter.charCodeAt(0) - 65) * 100 + num) * 131 + 1;
const moveByte = (slot: number, val: number) => ((slot & 0x0f) << 4) | (val & 0x0f);

function encodeSn5Record(type: number, text: string): Buffer {
  const bytes = Buffer.from(text, 'utf8');
  let v = bytes.length * 8 + type;
  const header: number[] = [];
  do {
    let b = v & 0x7f;
    v = Math.floor(v / 128);
    if (v > 0) b |= 0x80;
    header.push(b);
  } while (v > 0);
  return Buffer.concat([Buffer.from(header), bytes]);
}

function encodeSi5Entry(opts: {
  whiteId: number; blackId: number; eventId: number; siteId: number; roundId: number;
  whiteElo: number; blackElo: number; datePacked: number; plyCount: number;
  sgOffset: number; sgLength: number; ecoCode: number; resultCode: number;
}): Buffer {
  const buf = Buffer.alloc(56);
  buf.writeUInt32LE(opts.whiteId >>> 0, 0);
  buf.writeUInt32LE(opts.blackId >>> 0, 4);
  buf.writeUInt32LE(opts.eventId >>> 0, 8);
  buf.writeUInt32LE(opts.siteId >>> 0, 12);
  buf.writeUInt32LE(opts.roundId >>> 0, 16);
  buf.writeUInt32LE(((opts.datePacked & 0xfffff) | ((opts.whiteElo & 0xfff) << 20)) >>> 0, 20);
  buf.writeUInt32LE(((opts.datePacked & 0xfffff) | ((opts.blackElo & 0xfff) << 20)) >>> 0, 24);
  buf.writeUInt32LE(((opts.plyCount & 0x3ff) << 22) >>> 0, 28);
  const offHigh = Math.floor(opts.sgOffset / 4294967296) & 0x7fff;
  const offLow = opts.sgOffset >>> 0;
  buf.writeUInt32LE((offHigh | ((opts.sgLength & 0x1ffff) << 15)) >>> 0, 32);
  buf.writeUInt32LE(offLow, 36);
  buf.writeUInt32LE(((opts.ecoCode & 0xffff) | ((opts.resultCode & 0x03) << 16)) >>> 0, 44);
  return buf;
}

function writeUInt24BE(buf: Buffer, val: number, off: number): void {
  buf[off] = (val >>> 16) & 0xff;
  buf[off + 1] = (val >>> 8) & 0xff;
  buf[off + 2] = val & 0xff;
}

describe('Scid5Reader & Scid4Reader', () => {
  it('decodes SCID ECO codes and packed dates', () => {
    expect(decodeScidEco(encodeEco('C', 65))).toBe('C65');
    expect(decodeScidEco(encodeEco('B', 90))).toBe('B90');
    expect(decodeScidDate(packDate(2024, 5, 19))).toEqual({ date: '2024.05.19', year: 2024 });
    expect(decodeScidDate(packDate(0, 0, 0))).toEqual({ date: '????.??.??' });
  });

  it('reads, filters, randomly picks, and decodes games from a SCID 5 (.si5/.sn5/.sg5) database', () => {
    const dir = makeTempDir();
    const base = path.join(dir, 'testdb');

    const sn5 = Buffer.concat([
      encodeSn5Record(0, 'Carlsen, Magnus'),
      encodeSn5Record(0, 'Kasparov, Garry'),
      encodeSn5Record(1, 'Wijk aan Zee'),
      encodeSn5Record(2, 'Netherlands'),
      encodeSn5Record(3, '1'),
    ]);
    // 1. e4 e5
    const g0 = Buffer.from([0x00, 0x00, moveByte(12, 15), moveByte(12, 15), 0x0f]);
    // 1. d4 d5
    const g1 = Buffer.from([0x00, 0x00, moveByte(11, 15), moveByte(11, 15), 0x0f]);
    const sg5 = Buffer.concat([g0, g1]);

    const si5 = Buffer.concat([
      encodeSi5Entry({
        whiteId: 0, blackId: 1, eventId: 0, siteId: 0, roundId: 0,
        whiteElo: 2835, blackElo: 2812, datePacked: packDate(2024, 1, 15),
        plyCount: 2, sgOffset: 0, sgLength: g0.length, ecoCode: encodeEco('C', 20), resultCode: 1,
      }),
      encodeSi5Entry({
        whiteId: 1, blackId: 0, eventId: 0, siteId: 0, roundId: 0,
        whiteElo: 2812, blackElo: 2835, datePacked: packDate(2020, 3, 10),
        plyCount: 2, sgOffset: g0.length, sgLength: g1.length, ecoCode: encodeEco('D', 0), resultCode: 3,
      }),
    ]);

    fs.writeFileSync(`${base}.sn5`, sn5);
    fs.writeFileSync(`${base}.sg5`, sg5);
    fs.writeFileSync(`${base}.si5`, si5);

    const reader = new Scid5Reader(`${base}.si5`);
    try {
      expect(reader.info().totalGames).toBe(2);
      const all = reader.query({ page: 1, pageSize: 10 });
      expect(all.items).toHaveLength(2);
      expect(all.items[0]!.white).toBe('Carlsen, Magnus');
      expect(all.items[0]!.eco).toBe('C20');
      expect(all.items[0]!.result).toBe('1-0');

      const filtered = reader.query({ eco: 'D0', minYear: 2020, maxYear: 2020 });
      expect(filtered.items).toHaveLength(1);
      expect(filtered.items[0]!.index).toBe(1);

      const game0 = reader.getGame(0);
      expect(game0.moves.map((m) => m.uci)).toEqual(['e2e4', 'e7e5']);

      const picked = reader.pickRandom({ result: '1/2-1/2' }, () => 0.1);
      expect(picked?.index).toBe(1);
    } finally {
      reader.close();
    }
  });

  it('reads and decodes games from a SCID 4 (.si4/.sn4/.sg4) database', () => {
    const dir = makeTempDir();
    const base = path.join(dir, 'legacy');

    // .sn4 header (36 bytes) + 1 player, 1 event, 1 site, 1 round
    const sn4Hdr = Buffer.alloc(36);
    sn4Hdr.write('Scid.sn\0', 0, 'ascii');
    writeUInt24BE(sn4Hdr, 2, 12); // 2 players
    writeUInt24BE(sn4Hdr, 1, 15); // 1 event
    writeUInt24BE(sn4Hdr, 1, 18); // 1 site
    writeUInt24BE(sn4Hdr, 1, 21); // 1 round
    writeUInt24BE(sn4Hdr, 10, 24);
    writeUInt24BE(sn4Hdr, 10, 27);
    writeUInt24BE(sn4Hdr, 10, 30);
    writeUInt24BE(sn4Hdr, 10, 33);

    const mkSn4Entry = (id: number, str: string, prefix?: number) => {
      const b = Buffer.from(str, 'utf8');
      const hdr = Buffer.alloc(prefix !== undefined ? 5 : 4);
      hdr.writeUInt16BE(id, 0);
      hdr[2] = 1; // freq
      hdr[3] = (prefix ?? 0) + b.length;
      if (prefix !== undefined) hdr[4] = prefix;
      return Buffer.concat([hdr, b]);
    };

    const sn4 = Buffer.concat([
      sn4Hdr,
      mkSn4Entry(0, 'Fischer, Robert'),
      mkSn4Entry(1, 'Sp', 0), // front-coded
      mkSn4Entry(0, 'Reykjavik'),
      mkSn4Entry(0, 'Iceland'),
      mkSn4Entry(0, '6'),
    ]);

    const sg4 = Buffer.from([0x00, 0x00, moveByte(10, 15), moveByte(12, 14), 0x0f]); // c2c4, e7e6? Wait: black e-pawn push 1 = val 1!
    sg4[3] = moveByte(12, 1);

    const si4Hdr = Buffer.alloc(182);
    si4Hdr.write('Scid.si\0', 0, 'ascii');
    si4Hdr.writeUInt16BE(400, 8);
    writeUInt24BE(si4Hdr, 1, 14);

    const entry = Buffer.alloc(47);
    entry.writeUInt32BE(0, 0); // offset
    entry.writeUInt16BE(sg4.length, 4);
    entry.writeUInt16BE(0, 10); // whiteId 0
    entry.writeUInt16BE(1, 12); // blackId 1
    entry.writeUInt16BE(0, 15); // eventId 0
    entry.writeUInt16BE(0, 17); // siteId 0
    entry.writeUInt16BE(0, 19); // roundId 0
    entry.writeUInt16BE(1 << 12, 21); // result 1-0
    entry.writeUInt16BE(encodeEco('D', 59), 23);
    entry.writeUInt32BE(packDate(1972, 7, 23), 25);
    entry.writeUInt16BE(2785, 29);
    entry.writeUInt16BE(2660, 31);
    entry[37] = 2; // plyCount

    fs.writeFileSync(`${base}.sn4`, sn4);
    fs.writeFileSync(`${base}.sg4`, sg4);
    fs.writeFileSync(`${base}.si4`, Buffer.concat([si4Hdr, entry]));

    const reader = new Scid4Reader(`${base}.si4`);
    try {
      expect(reader.info().totalGames).toBe(1);
      const page = reader.query({});
      expect(page.items[0]).toMatchObject({
        white: 'Fischer, Robert',
        black: 'Sp',
        event: 'Reykjavik',
        eco: 'D59',
        whiteElo: 2785,
        result: '1-0',
      });
      const game = reader.getGame(0);
      expect(game.moves.map((m) => m.uci)).toEqual(['c2c4', 'e7e6']);
    } finally {
      reader.close();
    }
  });
});
