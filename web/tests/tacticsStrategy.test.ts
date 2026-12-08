import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { TACTICS_STRATEGY_LESSONS } from '../src/domain/learn/tacticsStrategyCatalog';

describe('TACTICS_STRATEGY_LESSONS', () => {
  it('contains 16 distinct lessons with valid FENs and legal accepted UCI moves', () => {
    expect(TACTICS_STRATEGY_LESSONS).toHaveLength(16);
    const ids = new Set(TACTICS_STRATEGY_LESSONS.map((l) => l.id));
    expect(ids.size).toBe(16);

    for (const lesson of TACTICS_STRATEGY_LESSONS) {
      const chess = new Chess(lesson.fen);
      expect(chess.turn(), `Turn mismatch in ${lesson.id}`).toBe(lesson.orientation);
      expect(lesson.acceptedUci.length).toBeGreaterThan(0);

      for (const uci of lesson.acceptedUci) {
        const clone = new Chess(lesson.fen);
        const move = clone.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          ...(uci[4] ? { promotion: uci[4] as 'q' | 'r' | 'b' | 'n' } : {}),
        });
        expect(move, `Illegal move ${uci} in ${lesson.id}`).not.toBeNull();
      }
    }
  });
});
