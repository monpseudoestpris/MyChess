import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PgnReader, parseSinglePgn } from '../src/databases/pgnReader';

const tmpDirs: string[] = [];

function makeTempPgn(content: string, name = 'sample.pgn'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mychess-pgn-'));
  tmpDirs.push(dir);
  const file = path.join(dir, name);
  fs.writeFileSync(file, content, 'utf8');
  return file;
}

afterEach(() => {
  while (tmpDirs.length > 0) {
    const dir = tmpDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

const MULTI_PGN = `[Event "Wijk aan Zee"]
[Site "Wijk aan Zee NED"]
[Date "2024.01.20"]
[Round "7"]
[White "Carlsen, Magnus"]
[Black "Firouzja, Alireza"]
[Result "1-0"]
[WhiteElo "2830"]
[BlackElo "2759"]
[ECO "C65"]

{Début de la partie} 1. e4! e5 2. Nf3 Nc6 3. Bb5 Nf6 (3... a6 4. Ba4 Nf6 {Défense Morphy}) 4. d3 $14 Bc5 1-0

[Event "Candidates"]
[Site "Toronto CAN"]
[Date "2024.04.10"]
[Round "5"]
[White "Gukesh, D"]
[Black "Nakamura, Hikaru"]
[Result "1/2-1/2"]
[WhiteElo "2743"]
[BlackElo "2789"]
[ECO "D37"]

1. d4 d5 2. c4 e6 3. Nc3 Nf6 1/2-1/2

[Event "Custom FEN Study"]
[Site "Paris"]
[Date "2023.06.01"]
[Round "1"]
[White "Etude"]
[Black "Finale"]
[Result "1-0"]
[SetUp "1"]
[FEN "8/8/8/8/8/4K3/4P3/4k3 w - - 0 1"]

1. Kd3 Kf1 2. e4! 1-0
`;

describe('PgnReader', () => {
  it('indexes multiple games with metadata, filters, and paginates', () => {
    const file = makeTempPgn(MULTI_PGN);
    const reader = new PgnReader(file);
    try {
      expect(reader.info().totalGames).toBe(3);
      expect(reader.info().format).toBe('pgn');

      const page1 = reader.query({ page: 1, pageSize: 2 });
      expect(page1.items).toHaveLength(2);
      expect(page1.totalMatches).toBe(3);
      expect(page1.hasMore).toBe(true);
      expect(page1.items[0]!.white).toBe('Carlsen, Magnus');
      expect(page1.items[0]!.whiteElo).toBe(2830);
      expect(page1.items[0]!.hasComments).toBe(true);
      expect(page1.items[0]!.hasVariations).toBe(true);

      const byPlayer = reader.query({ player: 'carlsen' });
      expect(byPlayer.items).toHaveLength(1);
      expect(byPlayer.items[0]!.index).toBe(0);

      const byEco = reader.query({ eco: 'D3' });
      expect(byEco.items).toHaveLength(1);
      expect(byEco.items[0]!.white).toBe('Gukesh, D');

      const byElo = reader.query({ minElo: 2800 });
      expect(byElo.items).toHaveLength(1);
      expect(byElo.items[0]!.index).toBe(0);

      const byYear = reader.query({ minYear: 2024, maxYear: 2024 });
      expect(byYear.items).toHaveLength(2);
    } finally {
      reader.close();
    }
  });

  it('decodes comments, NAGs, inline annotations, nested RAVs, and custom FEN on demand', () => {
    const file = makeTempPgn(MULTI_PGN);
    const reader = new PgnReader(file);
    try {
      const g0 = reader.getGame(0);
      expect(g0.rootComment).toBe('Début de la partie');
      expect(g0.moves[0]).toMatchObject({ san: 'e4', nags: [1] });
      expect(g0.moves[5]?.san).toBe('Nf6');
      expect(g0.moves[5]?.variations).toHaveLength(1);
      expect(g0.moves[5]?.variations?.[0]?.map((m) => m.san)).toEqual(['a6', 'Ba4', 'Nf6']);
      expect(g0.moves[5]?.variations?.[0]?.[2]?.comment).toBe('Défense Morphy');
      expect(g0.moves[6]).toMatchObject({ san: 'd3', nags: [14] });

      const g2 = reader.getGame(2);
      expect(g2.startFen).toBe('8/8/8/8/8/4K3/4P3/4k3 w - - 0 1');
      expect(g2.moves.map((m) => m.san)).toEqual(['Kd3', 'Kf1', 'e4']);
    } finally {
      reader.close();
    }
  });

  it('picks random games respecting active filters', () => {
    const file = makeTempPgn(MULTI_PGN);
    const reader = new PgnReader(file);
    try {
      const picked = reader.pickRandom({ result: '1/2-1/2' }, () => 0.42);
      expect(picked?.index).toBe(1);
      expect(reader.pickRandom({ player: 'nobody-here' })).toBeNull();
    } finally {
      reader.close();
    }
  });

  it('handles nested variations and semicolon comments in parseSinglePgn', () => {
    const raw = `1. e4 e5 ; comment line\n2. Nf3 (2. f4 exf4 (2... d5 3. exd5) 3. Nf3) 2... Nc6 *`;
    const parsed = parseSinglePgn(raw, 0);
    expect(parsed.moves.map((m) => m.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6']);
    expect(parsed.moves[1]?.comment).toBe('comment line');
    const rav1 = parsed.moves[2]?.variations?.[0];
    expect(rav1?.map((m) => m.san)).toEqual(['f4', 'exf4', 'Nf3']);
    expect(rav1?.[1]?.variations?.[0]?.map((m) => m.san)).toEqual(['d5', 'exd5']);
  });
});
