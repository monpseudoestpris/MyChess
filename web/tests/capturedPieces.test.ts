import { describe, expect, it } from 'vitest';
import { computeCapturedPieces } from '../src/components/board/capturedPieces';

describe('computeCapturedPieces', () => {
  it('retourne aucune prise ni avantage sur la position initiale', () => {
    const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    expect(computeCapturedPieces(startFen)).toEqual({
      byWhite: [],
      byBlack: [],
      whiteAdvantage: 0,
      blackAdvantage: 0,
    });
  });

  it('liste les pièces prises dans l’ordre décroissant de valeur et calcule l’avantage', () => {
    // Blancs ont pris : 1 dame noire + 2 pions noirs ; Noirs ont pris : 1 tour blanche + 1 cavalier blanc
    const fen = 'rnb1kbnr/pp1ppp1p/8/8/8/8/PPPPPPPP/1NBQKB1R w KQkq - 0 10';
    const res = computeCapturedPieces(fen);
    expect(res.byWhite).toEqual([
      { type: 'q', count: 1 },
      { type: 'p', count: 2 },
    ]);
    expect(res.byBlack).toEqual([
      { type: 'r', count: 1 },
      { type: 'n', count: 1 },
    ]);
    // Blancs ont +9+2 = 11 pris, Noirs ont +5+3 = 8 pris -> avantage Blancs +3
    expect(res.whiteAdvantage).toBe(3);
    expect(res.blackAdvantage).toBe(0);
  });

  it('gère les promotions sans compteur négatif et reflète le matériel réel', () => {
    // Les Noirs ont promu un pion en 2e dame (7 pions noirs, 2 dames noires)
    const fen = 'rnbqkbnr/ppppppp1/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 40';
    const fenWithTwoBlackQueens = 'rnbqkbnr/pppppppq/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 40';
    expect(computeCapturedPieces(fen).byWhite).toEqual([{ type: 'p', count: 1 }]);
    const promo = computeCapturedPieces(fenWithTwoBlackQueens);
    expect(promo.byWhite).toEqual([{ type: 'p', count: 1 }]);
    expect(promo.byBlack).toEqual([]);
    expect(promo.whiteAdvantage).toBe(0);
    // +9 (dame) - 1 (pion) = +8 pour les Noirs
    expect(promo.blackAdvantage).toBe(8);
  });
});
