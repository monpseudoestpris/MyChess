import { describe, expect, it } from 'vitest';
import {
  buildGameReviewReport,
  classifyMove,
  cpToWinPercent,
  moveAccuracyFromWinLoss,
  scoreForPlayer,
  scoreToWhiteCp,
  scoreToWinPercent,
  type PlyEval,
} from '@rcg/shared';

describe('review domain', () => {
  it('convertit cp et scores UCI en probabilité de gain et cp Blancs', () => {
    expect(cpToWinPercent(0)).toBeCloseTo(50, 2);
    expect(cpToWinPercent(400)).toBeGreaterThan(80);
    expect(cpToWinPercent(-400)).toBeLessThan(20);

    expect(scoreToWhiteCp({ kind: 'cp', value: 150 }, 'b')).toBe(-150);
    expect(scoreToWhiteCp({ kind: 'mate', value: 3 }, 'w')).toBe(1000);
    expect(scoreToWhiteCp({ kind: 'mate', value: 0 }, 'w')).toBe(-1000);
    expect(scoreToWhiteCp({ kind: 'mate', value: 0 }, 'b')).toBe(1000);

    expect(scoreForPlayer({ kind: 'mate', value: 0 }, 'b', 'w')).toEqual({ kind: 'mate', value: 1 });
    expect(scoreToWinPercent({ kind: 'mate', value: 0 }, 'b', 'w')).toBe(100);
    expect(scoreToWinPercent({ kind: 'mate', value: 0 }, 'w', 'w')).toBe(0);
  });

  it('calcule la précision Lichess sur [0, 100]', () => {
    expect(moveAccuracyFromWinLoss(0)).toBe(100);
    expect(moveAccuracyFromWinLoss(5)).toBeGreaterThan(75);
    expect(moveAccuracyFromWinLoss(30)).toBeLessThan(28);
    expect(moveAccuracyFromWinLoss(100)).toBe(0);
  });

  it('classe correctement livre, coup unique !, meilleur, imprécision, erreur et gaffe', () => {
    const book = classifyMove({
      playedUci: 'e2e4',
      side: 'w',
      evalBefore: { kind: 'cp', value: 25 },
      evalBeforeTurn: 'w',
      evalAfter: { kind: 'cp', value: 30 },
      evalAfterTurn: 'b',
      bestMoveUci: 'd2d4',
      isBook: true,
    });
    expect(book.classification).toBe('book');
    expect(book.nag).toBe('');
    expect(book.accuracy).toBe(100);

    // Coup unique : meilleur coup à +150 cp alors que le 2e coup chute à -100 cp
    const great = classifyMove({
      playedUci: 'd1h5',
      side: 'w',
      evalBefore: { kind: 'cp', value: 150 },
      evalBeforeTurn: 'w',
      evalAfter: { kind: 'cp', value: -150 },
      evalAfterTurn: 'b',
      bestMoveUci: 'd1h5',
      secondBestScore: { kind: 'cp', value: -100 },
    });
    expect(great.classification).toBe('great');
    expect(great.nag).toBe('!');

    const best = classifyMove({
      playedUci: 'e2e4',
      side: 'w',
      evalBefore: { kind: 'cp', value: 30 },
      evalBeforeTurn: 'w',
      evalAfter: { kind: 'cp', value: -20 },
      evalAfterTurn: 'b',
      bestMoveUci: 'e2e4',
      secondBestScore: { kind: 'cp', value: 20 },
    });
    expect(best.classification).toBe('best');
    expect(best.winLoss).toBe(0);
    expect(best.cpLoss).toBe(0);

    // Imprécision : winBefore ~ 53.7%, si evalAfter pour Noirs = +65 cp (-65 pour Blancs) -> winAfter ~ 44%, winLoss ~ 9.7
    const inacc = classifyMove({
      playedUci: 'h2h3',
      side: 'w',
      evalBefore: { kind: 'cp', value: 40 },
      evalBeforeTurn: 'w',
      evalAfter: { kind: 'cp', value: 65 },
      evalAfterTurn: 'b',
      bestMoveUci: 'e2e4',
    });
    expect(inacc.classification).toBe('inaccuracy');
    expect(inacc.nag).toBe('?!');

    // Erreur : winBefore ~ 50%, evalAfter pour Noirs = +180 cp (-180 pour Blancs) -> winAfter ~ 34%, winLoss ~ 16
    const mistake = classifyMove({
      playedUci: 'g2g4',
      side: 'w',
      evalBefore: { kind: 'cp', value: 0 },
      evalBeforeTurn: 'w',
      evalAfter: { kind: 'cp', value: 180 },
      evalAfterTurn: 'b',
      bestMoveUci: 'e2e4',
    });
    expect(mistake.classification).toBe('mistake');
    expect(mistake.nag).toBe('?');

    // Gaffe : winBefore ~ 50%, evalAfter pour Noirs = +400 cp -> winLoss > 20
    const blunder = classifyMove({
      playedUci: 'f2f3',
      side: 'w',
      evalBefore: { kind: 'cp', value: 0 },
      evalBeforeTurn: 'w',
      evalAfter: { kind: 'cp', value: 400 },
      evalAfterTurn: 'b',
      bestMoveUci: 'e2e4',
    });
    expect(blunder.classification).toBe('blunder');
    expect(blunder.nag).toBe('??');
  });

  it('détecte les basculements de mat et évite les fausses gaffes à +9.0 -> +7.5', () => {
    const allowedMate = classifyMove({
      playedUci: 'g2g4',
      side: 'w',
      evalBefore: { kind: 'cp', value: 0 },
      evalBeforeTurn: 'w',
      evalAfter: { kind: 'mate', value: 2 }, // Noirs matent en 2
      evalAfterTurn: 'b',
      bestMoveUci: 'e2e4',
    });
    expect(allowedMate.classification).toBe('blunder');
    expect(allowedMate.nag).toBe('??');

    const missedMate = classifyMove({
      playedUci: 'a2a3',
      side: 'w',
      evalBefore: { kind: 'mate', value: 3 },
      evalBeforeTurn: 'w',
      evalAfter: { kind: 'cp', value: -120 }, // +120 pour Blancs seulement
      evalAfterTurn: 'b',
      bestMoveUci: 'd1h5',
    });
    expect(missedMate.classification).toBe('blunder');

    // +900 -> +750 reste > 94% de gain -> au pire bon/excellent, jamais gaffe
    const stillCrushing = classifyMove({
      playedUci: 'a2a3',
      side: 'w',
      evalBefore: { kind: 'cp', value: 900 },
      evalBeforeTurn: 'w',
      evalAfter: { kind: 'cp', value: -750 },
      evalAfterTurn: 'b',
      bestMoveUci: 'd1h5',
    });
    expect(['best', 'excellent', 'good']).toContain(stillCrushing.classification);
  });

  it('construit un rapport complet ou partiel avec précision et ACPL par camp', () => {
    const plies: Array<PlyEval | null> = [
      { ply: 0, turn: 'w', bestMove: 'e2e4', score: { kind: 'cp', value: 25 }, lines: [{ rank: 1, score: { kind: 'cp', value: 25 }, pv: ['e2e4', 'e7e5'] }] },
      { ply: 1, turn: 'b', bestMove: 'e7e5', score: { kind: 'cp', value: -25 }, lines: [{ rank: 1, score: { kind: 'cp', value: -25 }, pv: ['e7e5', 'g1f3'] }] },
      { ply: 2, turn: 'w', bestMove: 'd1h5', score: { kind: 'cp', value: 350 }, lines: [{ rank: 1, score: { kind: 'cp', value: 350 }, pv: ['d1h5'] }] },
      null,
    ];
    const report = buildGameReviewReport({
      engineName: 'Stockfish 16',
      preset: 'balanced',
      startTurn: 'w',
      bookPlies: 1,
      sourceMoves: [
        { uci: 'e2e4', san: 'e4', fenBefore: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' },
        { uci: 'f7f6', san: 'f6', fenBefore: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1' },
        { uci: 'd1h5', san: 'Qh5+', fenBefore: 'rnbqkbnr/ppppp1pp/5p2/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2' },
      ],
      plies,
      resolveSan: (_fen, uci) => (uci === 'e7e5' ? 'e5' : uci),
    });

    expect(report.totalPlies).toBe(4);
    expect(report.analyzedPlies).toBe(3);
    expect(report.moves).toHaveLength(2);
    expect(report.moves[0]?.classification).toBe('book');
    expect(report.moves[1]?.classification).toBe('blunder');
    expect(report.moves[1]?.bestMoveSan).toBe('e5');
    expect(report.moves[1]?.refutationUci).toBe('d1h5');
    expect(report.white.accuracy).toBe(100);
    expect(report.black.acpl).toBeGreaterThan(250);
    expect(report.black.missedOpportunities).toBe(1);
    expect(report.moves[1]?.candidateLines).toHaveLength(1);
    expect(report.moves[1]?.opponentLines).toHaveLength(1);
  });

  it('détecte les occasions ratées (mat raté, gain décisif raté, tactique ratée) avec PV complète', () => {
    const longPv = ['d1h5', 'g7g6', 'h5e5', 'f8e7', 'e5h8', 'e7f8', 'h8h7', 'd7d6', 'h7g6', 'e8e7'];
    const plies: Array<PlyEval | null> = [
      // Ply 0 (Blancs) : mat en 3 disponible, mais Blancs jouent a2a3 -> eval tombe à +120 cp
      {
        ply: 0,
        turn: 'w',
        bestMove: 'd1h5',
        score: { kind: 'mate', value: 3 },
        lines: [
          { rank: 1, score: { kind: 'mate', value: 3 }, pv: longPv, depth: 18 },
          { rank: 2, score: { kind: 'cp', value: 90 }, pv: ['g1f3'], depth: 18 },
        ],
      },
      // Ply 1 (Noirs) : avantage gagnant (+300 cp pour Noirs) mais Noirs ratent le gain et laissent égalité (0 cp)
      {
        ply: 1,
        turn: 'b',
        bestMove: 'd8h4',
        score: { kind: 'cp', value: 300 },
        lines: [
          { rank: 1, score: { kind: 'cp', value: 300 }, pv: ['d8h4', 'g2g3', 'h4e4'], depth: 16 },
          { rank: 2, score: { kind: 'cp', value: 20 }, pv: ['a7a6'], depth: 16 },
        ],
      },
      {
        ply: 2,
        turn: 'w',
        bestMove: 'e2e4',
        score: { kind: 'cp', value: 10 },
        lines: [{ rank: 1, score: { kind: 'cp', value: 10 }, pv: ['e2e4'], depth: 16 }],
      },
    ];

    const report = buildGameReviewReport({
      engineName: 'Stockfish',
      preset: 'balanced',
      timePerPlyMs: 1200,
      multipv: 3,
      startTurn: 'w',
      sourceMoves: [
        { uci: 'a2a3', san: 'a3', fenBefore: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' },
        { uci: 'a7a6', san: 'a6', fenBefore: 'rnbqkbnr/pppppppp/8/8/8/P7/1PPPPPPP/RNBQKBNR b KQkq - 0 1' },
      ],
      plies,
      resolveSan: (_f, uci) => (uci === 'd1h5' ? 'Qh5' : uci === 'd8h4' ? 'Qh4' : uci),
    });

    expect(report.timePerPlyMs).toBe(1200);
    expect(report.multipv).toBe(3);
    expect(report.moves[0]?.missedOpportunity?.kind).toBe('missed-mate');
    expect(report.moves[0]?.missedOpportunity?.label).toBe('Mat en 3 raté');
    expect(report.moves[0]?.missedOpportunity?.bestPvUci).toEqual(longPv);
    expect(report.moves[1]?.missedOpportunity?.kind).toBe('missed-win');
    expect(report.white.missedOpportunities).toBe(1);
    expect(report.black.missedOpportunities).toBe(1);
  });
});
