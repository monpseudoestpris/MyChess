import { describe, expect, it } from 'vitest';
import { buildPvSteps, estimatePvMaterialDelta, formatPvStepLabel } from '../src/domain/pvExplorer';
import { START_FEN } from '../src/domain/chessGame';

describe('pvExplorer', () => {
  it('déroule intégralement une PV de 10+ coups en SAN et FEN sans troncature', () => {
    const pv10 = [
      'e2e4', 'e7e5',
      'g1f3', 'b8c6',
      'f1b5', 'a7a6',
      'b5a4', 'g8f6',
      'e1g1', 'f8e7',
      'f1e1', 'b7b5',
    ];
    const steps = buildPvSteps(START_FEN, pv10);
    expect(steps).toHaveLength(12);
    expect(steps[0]?.san).toBe('e4');
    expect(steps[0]?.moveNumber).toBe(1);
    expect(steps[0]?.side).toBe('w');
    expect(steps[8]?.san).toBe('O-O');
    expect(steps[8]?.moveNumber).toBe(5);
    expect(steps[11]?.san).toBe('b5');
    expect(steps[11]?.moveNumber).toBe(6);
    expect(steps[11]?.side).toBe('b');
    expect(formatPvStepLabel(steps[0]!, true)).toBe('1. e4');
    expect(formatPvStepLabel(steps[1]!, false)).toBe('e5');
    expect(formatPvStepLabel(steps[1]!, true)).toBe('1... e5');
  });

  it('s arrête proprement dès le premier coup illégal', () => {
    const steps = buildPvSteps(START_FEN, ['e2e4', 'e7e5', 'e1e8', 'g8f6']);
    expect(steps).toHaveLength(2);
    expect(steps.map((s) => s.san)).toEqual(['e4', 'e5']);
  });

  it('estime le gain matériel net le long d une PV tactique', () => {
    // Dame noire en d5 non défendue, tour blanche en d1 capture d5
    const fen = '4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1';
    const delta = estimatePvMaterialDelta(fen, ['d1d5'], 'w');
    expect(delta).toBe(9);
  });
});
