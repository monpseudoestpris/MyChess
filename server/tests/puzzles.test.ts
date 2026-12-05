import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PuzzleDatabase, assertPuzzleFile, parseLichessPuzzleLine } from '../src/puzzles/puzzleDatabase';
import { PuzzleStore } from '../src/storage/puzzleStore';

const SAMPLE_CSV = [
  'PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags',
  '00008,r6k/pp2r2p/4Rp1Q/3p4/8/1N1P2R1/PqP2bPP/7K b - - 0 24,f2g3 e6e7 b2b1 b3c1 b1c1 h6c1,1902,76,95,7219,crushing hangingPiece long middlegame,https://lichess.org/787zsVup/black#48,',
  '0000D,5rk1/1p3ppp/pq3b2/8/8/1P1Q1N2/P4PPP/3R2K1 w - - 2 27,d3d6 f8d8 d6d8 f6d8,1511,74,96,24500,advantage endgame short,https://lichess.org/F8M8OS71#53,',
  '0009B,r2qr1k1/b1p2ppp/pp4n1/P1P1p3/4P1n1/B2P2Pb/3NBP1P/RN1QR1K1 b - - 1 16,b6c5 e2g4 h3g4 d1g4,1140,80,92,800,fork middlegame short,https://lichess.org/4MWQCxQ6/black#32,Sicilian_Defense',
  'bad_line,not_a_fen,e2e4,1200,50,90,10,fork,https://lichess.org/x,',
  '000aY,6k1/5ppp/8/8/8/8/5PPP/3R2K1 b - - 0 1,g8f8 d1d8,850,60,99,5000,mate mateIn1 backRankMate oneMove,https://lichess.org/abcd1234/black#1,',
].join('\n') + '\n';

let tmpDir: string;
let csvPath: string;
let zstPath: string;

beforeAll(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rcg-puzzles-'));
  csvPath = path.join(tmpDir, 'sample.csv');
  zstPath = path.join(tmpDir, 'lichess_db_puzzle.csv.zst');
  fs.writeFileSync(csvPath, SAMPLE_CSV, 'utf8');
  execFileSync('zstd', ['-f', '-q', '-o', zstPath, csvPath]);
});

afterAll(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('parseLichessPuzzleLine', () => {
  it('parse une ligne valide et ignore en-tête et lignes invalides', () => {
    expect(parseLichessPuzzleLine('PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl')).toBeNull();
    expect(parseLichessPuzzleLine('bad_line,not_a_fen,e2e4,1200,50,90,10,fork')).toBeNull();
    const p = parseLichessPuzzleLine(
      '00008,r6k/pp2r2p/4Rp1Q/3p4/8/1N1P2R1/PqP2bPP/7K b - - 0 24,f2g3 e6e7 b2b1 b3c1,1902,76,95,7219,crushing long,https://lichess.org/787zsVup/black#48,Sicilian',
    );
    expect(p).toMatchObject({
      id: '00008',
      rating: 1902,
      moves: ['f2g3', 'e6e7', 'b2b1', 'b3c1'],
      themes: ['crushing', 'long'],
      gameUrl: 'https://lichess.org/787zsVup/black#48',
      openingTags: ['Sicilian'],
    });
  });

  it('rejette les URLs non lichess.org dans gameUrl', () => {
    const p = parseLichessPuzzleLine(
      '00010,6k1/5ppp/8/8/8/8/5PPP/3R2K1 b - - 0 1,g8f8 d1d8,850,60,99,5000,mateIn1,javascript:alert(1),',
    );
    expect(p).not.toBeNull();
    expect(p?.gameUrl).toBeUndefined();
  });
});

describe('assertPuzzleFile', () => {
  it('refuse les chemins relatifs, extensions invalides et fichiers sensibles', () => {
    expect(() => assertPuzzleFile('relative.csv.zst')).toThrow(/absolu/i);
    expect(() => assertPuzzleFile(path.join(tmpDir, 'file.txt'))).toThrow(/Format non supporté/i);
    expect(() => assertPuzzleFile(path.join(tmpDir, '.env.csv'))).toThrow(/non autorisé/i);
    expect(() => assertPuzzleFile(path.join(tmpDir, 'missing.csv.zst'))).toThrow(/introuvable/i);
  });
});

describe('PuzzleDatabase (.csv.zst et .csv)', () => {
  it('charge un vrai fichier .csv.zst via zstd et filtre par Elo, thème et recentIds', async () => {
    const db = new PuzzleDatabase();
    const status = await db.load(zstPath);
    expect(status.loaded).toBe(true);
    expect(status.indexedCount).toBe(4);
    expect(status.minRating).toBe(850);
    expect(status.maxRating).toBe(1902);
    expect(status.themes.some((t) => t.id === 'mateIn1' && t.count === 1)).toBe(true);

    const mate = await db.pickNext({ theme: 'mateIn1' });
    expect(mate?.id).toBe('000aY');

    const high = await db.pickNext({ minRating: 1800, maxRating: 2000 });
    expect(high?.id).toBe('00008');

    const excluded = await db.pickNext({ minRating: 1100, maxRating: 1600 }, ['0000D']);
    expect(excluded?.id).toBe('0009B');

    const none = await db.pickNext({ minRating: 2800 });
    expect(none).toBeNull();
  });

  it('charge également un fichier .csv non compressé', async () => {
    const db = new PuzzleDatabase();
    const status = await db.load(csvPath);
    expect(status.loaded).toBe(true);
    expect(status.indexedCount).toBe(4);
  });
});

describe('PuzzleStore', () => {
  it('persiste le chemin, calcule l Elo tactique et gère la série', () => {
    const storeFile = path.join(tmpDir, 'puzzles.json');
    const store = new PuzzleStore(storeFile);
    expect(store.get().rating).toBe(1200);

    store.setFilePath(zstPath);
    const r1 = store.recordResult({ puzzleId: '00008', puzzleRating: 1902, solved: true });
    expect(r1.update.delta).toBeGreaterThan(0);
    expect(r1.progress.solved).toBe(1);
    expect(r1.progress.streak).toBe(1);
    expect(r1.progress.bestStreak).toBe(1);
    expect(r1.progress.recentIds[0]).toBe('00008');

    const r2 = store.recordResult({ puzzleId: '0000D', puzzleRating: 1511, solved: true, usedHint: true });
    expect(r2.progress.failed).toBe(1);
    expect(r2.progress.streak).toBe(0);
    expect(r2.progress.bestStreak).toBe(1);

    // Recharge depuis le disque
    const reloaded = new PuzzleStore(storeFile);
    expect(reloaded.get().filePath).toBe(zstPath);
    expect(reloaded.get().rating).toBe(r2.progress.rating);
  });
});
