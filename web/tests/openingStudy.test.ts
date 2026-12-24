import { describe, expect, it } from 'vitest';
import { buildOpeningIndex } from '../src/domain/openings';
import {
  buildCustomOpeningFromLine,
  buildFallbackOpeningStudy,
  mergeOpeningVariations,
  normalizeFrenchSanToken,
  parseCustomOpeningPgn,
} from '../src/domain/openingStudy';

const SAMPLE_INDEX = buildOpeningIndex([
  [
    'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq -',
    'C40',
    "King's Knight Opening",
    '1. e4 e5 2. Nf3',
    'e2e4 e7e5 g1f3',
  ],
  [
    'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq -',
    'C50',
    'Italian Game',
    '1. e4 e5 2. Nf3 Nc6 3. Bc4',
    'e2e4 e7e5 g1f3 b8c6 f1c4',
  ],
]);

describe('openingStudy domain', () => {
  it('parses French and English PGN/SAN with headers and comments', () => {
    const pgn = '[Event "Entraînement"]\n1. e4 e5 {Centre classique} 2. Cf3 Cc6 3. Fc4! (3. Fb5) 1-0';
    const res = parseCustomOpeningPgn(pgn, SAMPLE_INDEX);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.entry.uci).toEqual(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4']);
    expect(res.entry.eco).toBe('C50');
    expect(res.entry.name).toContain('Italian Game');
  });

  it('normalizes French piece tokens properly', () => {
    expect(normalizeFrenchSanToken('Cf3')).toBe('Nf3');
    expect(normalizeFrenchSanToken('Fc4+')).toBe('Bc4+');
    expect(normalizeFrenchSanToken('O-O')).toBe('O-O');
    expect(normalizeFrenchSanToken('e8=D#')).toBe('e8=Q#');
  });

  it('rejects illegal moves and lines exceeding 24 plies', () => {
    const illegal = parseCustomOpeningPgn('1. e4 e5 2. Fh5', SAMPLE_INDEX);
    expect(illegal.ok).toBe(false);

    const tooLong = Array.from({ length: 25 }, (_, i) => (i % 2 === 0 ? 'e4' : 'e5')).join(' ');
    const over = parseCustomOpeningPgn(tooLong, SAMPLE_INDEX);
    expect(over.ok).toBe(false);
  });

  it('builds a custom opening entry from UCI moves played on the board', () => {
    const res = buildCustomOpeningFromLine(['e2e4', 'c7c5', 'g1f3'], SAMPLE_INDEX);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.entry.eco).toBe('PERSO');
    expect(res.entry.san).toEqual(['e4', 'c5', 'Nf3']);
  });

  it('merges ECO, .si5 human frequencies, Stockfish MultiPV and saved branches without duplicates', () => {
    const merged = mergeOpeningVariations({
      expectedUci: 'e7e5',
      ecoContinuations: [
        {
          uci: 'e7e5',
          san: 'e5',
          openingCount: 120,
          opening: SAMPLE_INDEX.list[0]!,
        },
        {
          uci: 'c7c5',
          san: 'c5',
          openingCount: 95,
          opening: SAMPLE_INDEX.list[0]!,
        },
      ],
      humanNode: {
        fenKey: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -',
        fullFen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
        turn: 'b',
        totalGames: 100,
        moves: [
          { uci: 'c7c5', san: 'c5', games: 45, sharePct: 45, scoreForMoverPct: 44, whiteWins: 20, draws: 10, blackWins: 15 },
          { uci: 'e7e6', san: 'e6', games: 15, sharePct: 15, scoreForMoverPct: 40, whiteWins: 7, draws: 4, blackWins: 4 },
        ],
      },
      stockfishTopReplies: [
        { uci: 'c7c5', san: 'c5', evalText: '+0.28', pvSan: ['c5', 'Nf3'] },
        { uci: 'e7e5', san: 'e5', evalText: '+0.25', pvSan: ['e5', 'Nf3'] },
      ],
    });

    expect(merged.map((m) => m.uci)).toEqual(['e7e5', 'c7c5', 'e7e6']);
    expect(merged[0]?.isMainLine).toBe(true);
    expect(merged[1]?.humanPct).toBe(45);
    expect(merged[1]?.stockfishEval).toBe('+0.28');
    expect(merged[2]?.humanGames).toBe(15);
  });

  it('builds a clean Stockfish-only fallback study when AI is unavailable', () => {
    const fb = buildFallbackOpeningStudy({
      title: 'Italian Game',
      eco: 'C50',
      side: 'w',
      lineUci: ['e2e4'],
      lineSan: ['e4'],
      fens: [
        'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
        'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
      ],
      evals: [null, null],
    });
    expect(fb.hasAiCommentary).toBe(false);
    expect(fb.moves).toHaveLength(1);
    expect(fb.moves[0]?.san).toBe('e4');
  });
});
