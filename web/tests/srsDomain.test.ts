import { describe, expect, it } from 'vitest';
import {
  DAY_MS,
  DEFAULT_SRS_EASE,
  buildGameReviewReport,
  buildWeaknessDashboard,
  classifyMistakeNature,
  computeSrsFingerprint,
  detectGamePhaseFromFen,
  isSrsCardDue,
  scheduleSrsCard,
  type PlyEval,
  type SrsCard,
} from '@rcg/shared';
import { fenAt, newGame, playUci } from '../src/domain/chessGame';
import { buildCoachMoveFeedback } from '../src/domain/learn/coachAnalysis';
import {
  extractSrsCardFromCoachFeedback,
  extractSrsFromGameReview,
} from '../src/domain/learn/srsExtractor';

function makeBaseCard(nowIso: string): SrsCard {
  return {
    id: 'card-1',
    fingerprint: computeSrsFingerprint('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', 'g8h6'),
    createdAtIso: nowIso,
    playerColor: 'b',
    fenBefore: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
    fenAfterMistake: 'rnbqkb1r/pppppppp/7n/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 1 2',
    mistakeUci: 'g8h6',
    mistakeSan: 'Nh6',
    bestMoveUci: 'c7c5',
    bestMoveSan: 'c5',
    acceptedMovesUci: ['c7c5', 'e7e5'],
    bestPvUci: ['c7c5', 'g1f3'],
    punishmentUci: 'd2d4',
    punishmentSan: 'd4',
    acceptedPunishmentsUci: ['d2d4'],
    phase: 'opening',
    nature: 'vigilance',
    winLoss: 18,
    cpLoss: 160,
    moveNumber: 1,
    source: 'review',
    reps: 0,
    lapses: 0,
    intervalDays: 0,
    easeFactor: DEFAULT_SRS_EASE,
    dueAtIso: nowIso,
  };
}

describe('SRS — Planification SM-2 adaptative (J+1 -> J+3 -> J+7 -> J+18)', () => {
  it('planifie une nouvelle carte immédiatement puis suit la progression espacée et retombe à J+1 sur échec', () => {
    const t0 = Date.UTC(2026, 11, 9, 12, 0, 0);
    let card = makeBaseCard(new Date(t0).toISOString());
    expect(isSrsCardDue(card, t0)).toBe(true);

    // 1re réussite -> J+1
    card = scheduleSrsCard(card, 'good', t0);
    expect(card.reps).toBe(1);
    expect(card.intervalDays).toBe(1);
    expect(isSrsCardDue(card, t0 + 12 * 3600_000)).toBe(false);
    expect(isSrsCardDue(card, t0 + DAY_MS)).toBe(true);

    // 2e réussite -> J+3
    const t1 = t0 + DAY_MS;
    card = scheduleSrsCard(card, 'good', t1);
    expect(card.reps).toBe(2);
    expect(card.intervalDays).toBe(3);

    // 3e réussite -> J+7
    const t2 = t1 + 3 * DAY_MS;
    card = scheduleSrsCard(card, 'good', t2);
    expect(card.reps).toBe(3);
    expect(card.intervalDays).toBe(7);

    // 4e réussite -> round(7 * 2.5) = J+18
    const t3 = t2 + 7 * DAY_MS;
    card = scheduleSrsCard(card, 'good', t3);
    expect(card.reps).toBe(4);
    expect(card.intervalDays).toBe(18);

    // Oubli -> retour à J+1 et incrément de lapses
    const t4 = t3 + 18 * DAY_MS;
    card = scheduleSrsCard(card, 'again', t4);
    expect(card.reps).toBe(0);
    expect(card.lapses).toBe(1);
    expect(card.intervalDays).toBe(1);
    expect(card.easeFactor).toBeLessThan(DEFAULT_SRS_EASE);
  });
});

describe('SRS — Qualification des phases & de la nature des erreurs', () => {
  it('identifie Ouverture, Milieu de jeu et Finale selon le matériel et le demi-coup', () => {
    const start = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    const middle = 'r2q1rk1/pp2ppbp/2np1np1/8/2PNP3/2N1BP2/PP2B1PP/R2Q1RK1 w - - 4 12';
    const endgame = '8/5pk1/4p1p1/3pP1P1/3P1K2/8/8/8 w - - 0 42';

    expect(detectGamePhaseFromFen(start, 2)).toBe('opening');
    expect(detectGamePhaseFromFen(middle, 23)).toBe('middlegame');
    expect(detectGamePhaseFromFen(endgame, 18)).toBe('endgame');
  });

  it('sépare Défense unique, Calcul en chaos tactique et Vigilance en position calme', () => {
    const onlyDef = classifyMistakeNature({
      turn: 'w',
      evalBefore: { kind: 'cp', value: 0 },
      candidateLines: [
        { rank: 1, score: { kind: 'cp', value: 0 }, pv: ['g1f1'] },
        { rank: 2, score: { kind: 'cp', value: -310 }, pv: ['g1h1'] },
      ],
    });
    expect(onlyDef).toBe('only-defense');

    const chaos = classifyMistakeNature({
      turn: 'w',
      evalBefore: { kind: 'cp', value: 60 },
      wdl: [470, 110, 420],
      candidateLines: [
        { rank: 1, score: { kind: 'cp', value: 60 }, pv: ['e4e5'] },
        { rank: 2, score: { kind: 'cp', value: 40 }, pv: ['d1h5'] },
      ],
    });
    expect(chaos).toBe('calculation');

    const vigilance = classifyMistakeNature({
      turn: 'w',
      evalBefore: { kind: 'cp', value: 25 },
      wdl: [120, 810, 70],
      candidateLines: [
        { rank: 1, score: { kind: 'cp', value: 25 }, pv: ['h2h3'] },
        { rank: 2, score: { kind: 'cp', value: 20 }, pv: ['a2a3'] },
        { rank: 3, score: { kind: 'cp', value: 18 }, pv: ['f1e2'] },
      ],
    });
    expect(vigilance).toBe('vigilance');
  });
});

describe('SRS — Extraction depuis Bilan Stockfish, Coach & Cartographie des faiblesses', () => {
  it('extrait une gaffe avec son coup correctif ET sa punition adverse + synthèse de conversion', () => {
    // 1. e4 e5 2. Nf3 Nc6 3. Nxe5?? Nxe5 (Blancs donnent leur cavalier après avoir eu +2.5 fictif)
    let g = newGame();
    for (const u of ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f3e5']) {
      g = playUci(g, u)!;
    }

    const plies: PlyEval[] = [
      { ply: 0, turn: 'w', bestMove: 'e2e4', score: { kind: 'cp', value: 25 }, lines: [{ rank: 1, score: { kind: 'cp', value: 25 }, pv: ['e2e4'] }] },
      { ply: 1, turn: 'b', bestMove: 'e7e5', score: { kind: 'cp', value: -25 }, lines: [{ rank: 1, score: { kind: 'cp', value: -25 }, pv: ['e7e5'] }] },
      { ply: 2, turn: 'w', bestMove: 'g1f3', score: { kind: 'cp', value: 240 }, lines: [{ rank: 1, score: { kind: 'cp', value: 240 }, pv: ['g1f3'] }] },
      { ply: 3, turn: 'b', bestMove: 'b8c6', score: { kind: 'cp', value: -230 }, lines: [{ rank: 1, score: { kind: 'cp', value: -230 }, pv: ['b8c6'] }] },
      {
        ply: 4,
        turn: 'w',
        bestMove: 'f1b5',
        score: { kind: 'cp', value: 230 },
        wdl: [140, 800, 60],
        lines: [
          { rank: 1, score: { kind: 'cp', value: 230 }, pv: ['f1b5', 'a7a6'] },
          { rank: 2, score: { kind: 'cp', value: 220 }, pv: ['f1c4', 'f8c5'] },
        ],
      },
      {
        ply: 5,
        turn: 'b',
        bestMove: 'c6e5',
        score: { kind: 'cp', value: 320 },
        lines: [{ rank: 1, score: { kind: 'cp', value: 320 }, pv: ['c6e5', 'd2d4'] }],
      },
    ];

    const report = buildGameReviewReport({
      engineName: 'Stockfish',
      preset: 'fast',
      plies,
      sourceMoves: g.moves.map((m, idx) => ({ uci: m.uci, san: m.san, fenBefore: fenAt(g, idx) })),
      startTurn: 'w',
    });

    const { cards, sample } = extractSrsFromGameReview({
      game: g,
      report,
      playerColor: 'w',
      result: '0-1',
      openingEco: 'C60',
      openingName: 'Partie Espagnole',
      opponentName: 'Barnabé Tremblemain',
    });

    expect(cards).toHaveLength(1);
    const c = cards[0]!;
    expect(c.mistakeSan).toBe('Nxe5');
    expect(c.bestMoveSan).toBe('Bb5');
    // Les deux coups quasi équivalents Bb5 (+2.30) et Bc4 (+2.20) sont acceptés !
    expect(c.acceptedMovesUci).toContain('f1b5');
    expect(c.acceptedMovesUci).toContain('f1c4');
    // Et la réfutation adverse Nxe5 est prête pour l'exercice couleurs inversées !
    expect(c.punishmentUci).toBe('c6e5');
    expect(c.punishmentSan).toBe('Nxe5');
    expect(sample.hadWinningAdvantage).toBe(true);
    expect(sample.convertedWinningAdvantage).toBe(false);

    const dashboard = buildWeaknessDashboard({
      samples: [{ ...sample, id: 's1', recordedAtIso: new Date().toISOString() }],
      cards: [{ ...c, ...makeBaseCard(new Date().toISOString()), nature: c.nature, phase: c.phase }],
    });
    expect(dashboard.conversion.winningGames).toBe(1);
    expect(dashboard.conversion.conversionRatePct).toBe(0);
    expect(dashboard.weakOpenings[0]?.openingName).toBe('Partie Espagnole');
  });

  it('convertit un feedback fautif du Mode Coach en carte SRS', () => {
    const fenBefore = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2';
    const g = playUci(newGame(fenBefore), 'f7f6')!;
    const fb = buildCoachMoveFeedback({
      ply: 3,
      side: 'b',
      playedUci: 'f7f6',
      playedSan: 'f6',
      fenBefore,
      fenAfter: g.moves[0]!.fen,
      evalBefore: {
        ply: 0,
        turn: 'b',
        bestMove: 'b8c6',
        score: { kind: 'cp', value: -25 },
        lines: [{ rank: 1, score: { kind: 'cp', value: -25 }, pv: ['b8c6', 'f1b5'] }],
      },
      evalAfter: {
        ply: 1,
        turn: 'w',
        bestMove: 'f3e5',
        score: { kind: 'cp', value: 260 },
        lines: [{ rank: 1, score: { kind: 'cp', value: 260 }, pv: ['f3e5', 'f6e5', 'd1h5'] }],
      },
    });
    const card = extractSrsCardFromCoachFeedback({ feedback: fb, opponentName: 'Coach 1600' });
    expect(card).not.toBeNull();
    expect(card?.bestMoveUci).toBe('b8c6');
    expect(card?.punishmentUci).toBe('f3e5');
  });
});
