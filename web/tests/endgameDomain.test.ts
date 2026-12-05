import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { createCustomPreset, ENDGAME_PRESETS, getEndgamePreset } from '../src/domain/endgameCatalog';
import {
  generateEndgameFen,
  invertFenColors,
  matchesGoalScore,
  mirrorFenHorizontal,
} from '../src/domain/endgameGenerator';
import {
  checkDecisiveClaim,
  defaultEndgameProgress,
  detectEndgameBlunder,
  evaluateTerminalOutcome,
  halfMoveClockFromFen,
  recordEndgameResult,
} from '../src/domain/endgameSession';

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

describe('endgameCatalog & endgameGenerator', () => {
  it('génère des positions légales et jouables pour chaque catégorie du catalogue', () => {
    for (const preset of ENDGAME_PRESETS) {
      const rng = makeRng(42);
      for (let i = 0; i < 6; i++) {
        const gen = generateEndgameFen(preset, { rng });
        const chess = new Chess(gen.fen);
        expect(chess.isGameOver()).toBe(false);
        expect(chess.moves().length).toBeGreaterThan(0);
        expect(['w', 'b']).toContain(gen.playerColor);
      }
    }
  });

  it('respecte les contraintes de couleur de fous (2 Fous vs Roi et Fous même couleur)', () => {
    const kbb = getEndgamePreset('kbb-k')!;
    const rng = makeRng(1337);
    for (let i = 0; i < 8; i++) {
      const { fen } = generateEndgameFen(kbb, { rng });
      const chess = new Chess(fen);
      const colors: number[] = [];
      chess.board().forEach((row, r) => {
        row.forEach((cell, f) => {
          if (cell?.type === 'b') colors.push((r + f) % 2);
        });
      });
      expect(colors).toHaveLength(2);
      expect(colors[0]).not.toBe(colors[1]);
    }

    const same = getEndgamePreset('kbp-kb-same')!;
    for (let i = 0; i < 8; i++) {
      const { fen } = generateEndgameFen(same, { rng });
      const chess = new Chess(fen);
      const colors: number[] = [];
      chess.board().forEach((row, r) => {
        row.forEach((cell, f) => {
          if (cell?.type === 'b') colors.push((r + f) % 2);
        });
      });
      expect(colors).toHaveLength(2);
      expect(colors[0]).toBe(colors[1]);
    }
  });

  it('génère une finale libre via le compositeur de matériel', () => {
    const custom = createCustomPreset({ white: ['r', 'n', 'p'], black: ['r'] });
    const gen = generateEndgameFen(custom, { rng: makeRng(99) });
    const chess = new Chess(gen.fen);
    expect(chess.isGameOver()).toBe(false);
    expect(custom.shortLabel).toBe('R+TCP vs R+T');
  });

  it('préserve la légalité avec miroir horizontal et inversion des couleurs', () => {
    const base = '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1';
    expect(() => new Chess(mirrorFenHorizontal(base))).not.toThrow();
    const inv = invertFenColors(base);
    expect(inv.split(' ')[1]).toBe('b');
    expect(() => new Chess(inv)).not.toThrow();
  });

  it('évalue matchesGoalScore selon le camp et l’objectif (gain vs défense)', () => {
    expect(matchesGoalScore({ kind: 'mate', value: 6 }, 'w', 'w', 'win')).toBe(true);
    expect(matchesGoalScore({ kind: 'cp', value: 250 }, 'w', 'w', 'win')).toBe(true);
    expect(matchesGoalScore({ kind: 'cp', value: 40 }, 'w', 'w', 'win')).toBe(false);
    // Score du point de vue des Blancs (-300) quand le joueur joue Noirs -> +300 pour le joueur
    expect(matchesGoalScore({ kind: 'cp', value: -300 }, 'w', 'b', 'win')).toBe(true);
    // En défense (nulle), -60 cp est tenable mais -300 ne l'est pas
    expect(matchesGoalScore({ kind: 'cp', value: -60 }, 'b', 'b', 'draw')).toBe(true);
    expect(matchesGoalScore({ kind: 'cp', value: -300 }, 'b', 'b', 'draw')).toBe(false);
  });
});

describe('endgameSession', () => {
  it('détecte les gaffes (mat raté, gain lâché, défense compromise)', () => {
    const fen = '8/8/8/4k3/8/8/1R6/R3K3 w - - 0 1';
    // Mat raté vers position nulle
    const missedMate = detectEndgameBlunder(
      { score: { kind: 'mate', value: 5 }, turn: 'w', bestMove: 'a1a5' },
      { score: { kind: 'cp', value: 0 }, turn: 'b' },
      'w',
      'win',
      'Ke2',
      1,
      fen,
    );
    expect(missedMate).not.toBeNull();
    expect(missedMate?.bestSan).toBe('Ra5+');

    // Bon coup qui conserve le mat
    const okMate = detectEndgameBlunder(
      { score: { kind: 'mate', value: 5 }, turn: 'w', bestMove: 'a1a5' },
      { score: { kind: 'mate', value: -4 }, turn: 'b' },
      'w',
      'win',
      'Ra5+',
      1,
      fen,
    );
    expect(okMate).toBeNull();

    // Défense compromise
    const lostDraw = detectEndgameBlunder(
      { score: { kind: 'cp', value: -30 }, turn: 'b', bestMove: 'e5e6' },
      { score: { kind: 'cp', value: 420 }, turn: 'w' },
      'b',
      'draw',
      'Kd5',
      2,
      fen,
    );
    expect(lostDraw).not.toBeNull();
  });

  it('propose le bouton Objectif atteint uniquement hors mats élémentaires', () => {
    const winning = { score: { kind: 'cp' as const, value: 720 }, turn: 'w' as const };
    expect(checkDecisiveClaim(winning, 'w', 'win', 6, true).available).toBe(false);
    expect(checkDecisiveClaim(winning, 'w', 'win', 6, false).available).toBe(true);
    expect(checkDecisiveClaim(winning, 'w', 'win', 2, false).available).toBe(false);
  });

  it('traduit les statuts terminaux et met à jour la progression par catégorie', () => {
    expect(evaluateTerminalOutcome({ result: '1-0', reason: 'checkmate', inCheck: true }, 'w', 'win')).toBe('won');
    expect(evaluateTerminalOutcome({ result: '1/2-1/2', reason: 'stalemate', inCheck: false }, 'w', 'win')).toBe('drawn');
    expect(evaluateTerminalOutcome({ result: '1/2-1/2', reason: 'repetition', inCheck: false }, 'b', 'draw')).toBe('won');
    expect(halfMoveClockFromFen('8/8/8/4k3/8/8/1R6/R3K3 w - - 14 20')).toBe(14);

    let p = defaultEndgameProgress();
    p = recordEndgameResult(p, 'krr-k', true, false, 11);
    p = recordEndgameResult(p, 'krr-k', true, true, 8);
    expect(p.streak).toBe(2);
    expect(p.bestStreak).toBe(2);
    expect(p.totalSolved).toBe(2);
    expect(p.totalSolvedNoHelp).toBe(1);
    expect(p.categories['krr-k']?.bestMoves).toBe(8);
  });
});
