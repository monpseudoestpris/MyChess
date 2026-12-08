import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import {
  analyzeCenterControl,
  analyzePositionFactors,
  buildCenterHighlights,
} from '../src/domain/learn/positionFeatures';
import { CENTER_EXERCISES } from '../src/domain/learn/centerExercises';

describe('positionFeatures', () => {
  it('detects balanced center on the starting position', () => {
    const report = analyzeCenterControl('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
    expect(report.squares).toHaveLength(16);
    expect(report.coreWhite).toBe(report.coreBlack);
    expect(report.verdict).toBe('balanced');
  });

  it('detects white center dominance with e4+d4 pawns', () => {
    const fen = 'rnbqkbnr/ppp2ppp/4p3/3p4/3PP3/2N5/PPP2PPP/R1BQKBNR b KQkq - 0 3';
    const report = analyzeCenterControl(fen);
    expect(report.whiteCenterPawns).toBe(2);
    expect(report.coreWhite).toBeGreaterThan(report.coreBlack);
    const hlCore = buildCenterHighlights(report, 'core');
    expect(hlCore).toHaveLength(4);
    expect(buildCenterHighlights(report, 'extended')).toHaveLength(16);
    expect(buildCenterHighlights(report, 'none')).toHaveLength(0);
  });

  it('computes isolated pawns, passed pawns, bishop pair and open files', () => {
    // Blancs : pion isolé d4, pion passé a6, paire de fous, colonne e ouverte
    const fen = '4k3/1p3ppp/P7/8/3P4/8/5PPP/2B1KB2 w - - 0 1';
    const factors = analyzePositionFactors(fen);
    expect(factors.pawns.whiteIsolated).toBeGreaterThanOrEqual(1);
    expect(factors.pawns.whitePassed).toBeGreaterThanOrEqual(1);
    expect(factors.material.whiteBishopPair).toBe(true);
    expect(factors.material.blackBishopPair).toBe(false);
    expect(factors.activity.openFiles).toContain('e');
  });
});

describe('CENTER_EXERCISES', () => {
  it('contains valid FENs and strictly legal accepted UCI moves', () => {
    expect(CENTER_EXERCISES.length).toBeGreaterThanOrEqual(10);
    for (const ex of CENTER_EXERCISES) {
      const chess = new Chess(ex.fen);
      expect(chess.turn()).toBe(ex.orientation);
      expect(ex.acceptedUci.length).toBeGreaterThan(0);
      for (const uci of ex.acceptedUci) {
        const clone = new Chess(ex.fen);
        const m = clone.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          ...(uci[4] ? { promotion: uci[4] as 'q' | 'r' | 'b' | 'n' } : {}),
        });
        expect(m, `Illegal move ${uci} in ${ex.id}`).not.toBeNull();
      }
    }
  });
});
