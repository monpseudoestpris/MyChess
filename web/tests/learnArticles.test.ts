import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { ALL_LEARN_ARTICLES } from '../src/state/useLearnArticles';

describe('ALL_LEARN_ARTICLES', () => {
  it('provides 12 distinct articles whose diagrams and challenges are 100% legal in chess.js', () => {
    expect(ALL_LEARN_ARTICLES).toHaveLength(12);
    const ids = new Set(ALL_LEARN_ARTICLES.map((a) => a.id));
    expect(ids.size).toBe(12);

    for (const art of ALL_LEARN_ARTICLES) {
      // Vérifier le diagramme et sa variante démonstrative
      const diagChess = new Chess(art.diagram.fen);
      expect(art.diagram.lineUci.length, `Empty diagram line in ${art.id}`).toBeGreaterThan(0);
      for (const uci of art.diagram.lineUci) {
        const m = diagChess.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          ...(uci[4] ? { promotion: uci[4] as 'q' | 'r' | 'b' | 'n' } : {}),
        });
        expect(m, `Illegal diagram move ${uci} in ${art.id}`).not.toBeNull();
      }

      // Vérifier le mini-défi et ses coups acceptés
      const chalChess = new Chess(art.challenge.fen);
      expect(chalChess.turn(), `Challenge turn mismatch in ${art.id}`).toBe(art.challenge.orientation);
      expect(art.challenge.acceptedUci.length, `No accepted moves in ${art.id}`).toBeGreaterThan(0);
      for (const uci of art.challenge.acceptedUci) {
        const clone = new Chess(art.challenge.fen);
        const m = clone.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          ...(uci[4] ? { promotion: uci[4] as 'q' | 'r' | 'b' | 'n' } : {}),
        });
        expect(m, `Illegal challenge move ${uci} in ${art.id}`).not.toBeNull();
      }
    }
  });
});
