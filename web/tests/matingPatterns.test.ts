import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { MATING_PATTERNS } from '../src/domain/learn/matingPatterns';

describe('MATING_PATTERNS', () => {
  it('defines 16 distinct classic mating patterns that all end in legal checkmate', () => {
    expect(MATING_PATTERNS).toHaveLength(16);
    const ids = new Set(MATING_PATTERNS.map((p) => p.id));
    expect(ids.size).toBe(16);

    for (const pat of MATING_PATTERNS) {
      const chess = new Chess(pat.fen);
      expect(chess.turn(), `Turn mismatch on ${pat.id}`).toBe(pat.orientation);
      expect(chess.isCheckmate(), `Already checkmate on ${pat.id}`).toBe(false);
      expect(pat.solutionUci.length).toBeGreaterThan(0);

      for (const uci of pat.solutionUci) {
        const move = chess.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          ...(uci[4] ? { promotion: uci[4] as 'q' | 'r' | 'b' | 'n' } : {}),
        });
        expect(move, `Illegal move ${uci} in ${pat.id}`).not.toBeNull();
      }

      expect(chess.isCheckmate(), `Solution for ${pat.id} does not end in checkmate`).toBe(true);
    }
  });
});
