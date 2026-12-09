import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import type { LoadedGame, PlyEval } from '@rcg/shared';
import { buildGameTree } from '../src/domain/gameTree';
import {
  acceptEngineAlternativeMove,
  createGuessGameSession,
  evaluateGuessAlternativeFromPlies,
} from '../src/domain/guessMoveSession';
import {
  TABIYA_CATALOG,
  normalizeFenKey4,
  pickWeightedHumanMove,
} from '../src/domain/learn/tabiyaCatalog';

describe('tabiyaCatalog — 12 structures de pions & tirage pondéré humain', () => {
  it('contient 12 Tabiyas aux FEN 100 % légales et jouables dans chess.js', () => {
    expect(TABIYA_CATALOG).toHaveLength(12);
    expect(new Set(TABIYA_CATALOG.map((t) => t.id)).size).toBe(12);
    for (const t of TABIYA_CATALOG) {
      const chess = new Chess(t.fen);
      expect(chess.isGameOver(), t.id).toBe(false);
      expect(chess.moves().length, t.id).toBeGreaterThan(5);
      expect(t.whitePlans).toHaveLength(3);
      expect(t.blackPlans).toHaveLength(3);
    }
  });

  it('pioche les coups humains selon leur fréquence et retourne null hors théorie', () => {
    const node = {
      fenKey: normalizeFenKey4('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1'),
      fullFen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1',
      turn: 'b' as const,
      totalGames: 100,
      moves: [
        { uci: 'c7c5', san: 'c5', games: 70, sharePct: 70, scoreForMoverPct: 52, whiteWins: 40, draws: 16, blackWins: 44 },
        { uci: 'e7e5', san: 'e5', games: 30, sharePct: 30, scoreForMoverPct: 48, whiteWins: 44, draws: 16, blackWins: 40 },
      ],
    };
    expect(pickWeightedHumanMove(node, 2, () => 0.2)?.uci).toBe('c7c5');
    expect(pickWeightedHumanMove(node, 2, () => 0.9)?.uci).toBe('e7e5');
    expect(pickWeightedHumanMove({ ...node, totalGames: 1 }, 2)).toBeNull();
  });
});

describe('guessMoveSession — Solitaire Chess avec tolérance Stockfish', () => {
  const sampleGame: LoadedGame = {
    index: 0,
    summary: {
      index: 0,
      white: 'Capablanca',
      black: 'Amateur',
      event: 'Simultanée',
      site: 'Paris',
      date: '1922.01.01',
      round: '1',
      result: '1-0',
    },
    headers: {},
    result: '1-0',
    moves: [
      { uci: 'e2e4', san: 'e4' },
      { uci: 'e7e5', san: 'e5' },
      { uci: 'g1f3', san: 'Nf3' },
      { uci: 'b8c6', san: 'Nc6' },
      { uci: 'f1b5', san: 'Bb5' },
    ],
  };

  it('valide une alternative forte (<= 3,5 % WinLoss) sans casser la série et rejette une imprécision (-16 % WinLoss)', () => {
    const evalBefore: PlyEval = {
      ply: 0,
      turn: 'w',
      score: { kind: 'cp', value: 30 },
      lines: [{ rank: 1, score: { kind: 'cp', value: 30 }, pv: ['f1b5'] }],
    };
    const evalAfterGoodAlt: PlyEval = {
      ply: 1,
      turn: 'b',
      score: { kind: 'cp', value: -18 }, // +0.18 pour Blancs au lieu de +0.30 => ~1% WinLoss
      lines: [{ rank: 1, score: { kind: 'cp', value: -18 }, pv: ['f8c5'] }],
    };
    const evalAfterBadAlt: PlyEval = {
      ply: 1,
      turn: 'b',
      score: { kind: 'cp', value: 160 }, // -1.60 pour Blancs => > 16% WinLoss
      lines: [{ rank: 1, score: { kind: 'cp', value: 160 }, pv: ['f6e4'] }],
    };

    const ok = evaluateGuessAlternativeFromPlies({
      playerColor: 'w',
      evalBefore,
      evalAfter: evalAfterGoodAlt,
    });
    expect(ok.accepted).toBe(true);
    expect(ok.winLossPct).toBeLessThanOrEqual(3.5);

    const bad = evaluateGuessAlternativeFromPlies({
      playerColor: 'w',
      evalBefore,
      evalAfter: evalAfterBadAlt,
    });
    expect(bad.accepted).toBe(false);

    const tree = buildGameTree(sampleGame);
    const s0 = createGuessGameSession(tree, 'w', 4)!;
    const s1 = acceptEngineAlternativeMove(tree, s0, 'Bc4', ok.winLossPct);
    expect(s1.stats.streak).toBe(1);
    expect(s1.stats.altAccepted).toBe(1);
    expect(s1.feedback?.text).toContain('Alternative maître validée : Bc4');
    expect(s1.feedback?.text).toContain('Bb5');
  });
});
