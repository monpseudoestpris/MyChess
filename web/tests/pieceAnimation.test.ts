import { describe, expect, it } from 'vitest';
import { computePieceAnimations } from '../src/components/board/pieceAnimation';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('computePieceAnimations', () => {
  it('anime un coup simple vers l’avant', () => {
    const afterE4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1';
    expect(computePieceAnimations(START, afterE4, { from: 'e2', to: 'e4' })).toEqual([
      { from: 'e2', to: 'e4', pieceCode: 'P' },
    ]);
  });

  it('ignore la pièce glissée-déposée manuellement tout en conservant une autre pièce', () => {
    const afterE4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1';
    expect(computePieceAnimations(START, afterE4, { from: 'e2', to: 'e4' }, 'e2')).toEqual([]);
  });

  it('anime roi ET tour lors du roque (et du dé-roque en arrière)', () => {
    const beforeCastle = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
    const afterCastle = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQ1RK1 b kq - 5 4';

    expect(computePieceAnimations(beforeCastle, afterCastle, { from: 'e1', to: 'g1' })).toEqual([
      { from: 'e1', to: 'g1', pieceCode: 'K' },
      { from: 'h1', to: 'f1', pieceCode: 'R' },
    ]);

    // Si on glisse le roi pour roquer, la tour s'anime tout de même jusqu'en f1
    expect(computePieceAnimations(beforeCastle, afterCastle, { from: 'e1', to: 'g1' }, 'e1')).toEqual([
      { from: 'h1', to: 'f1', pieceCode: 'R' },
    ]);

    // Retour arrière en relecture PGN avec lastMove obsolète : roi et tour reviennent
    expect(computePieceAnimations(afterCastle, beforeCastle, { from: 'f8', to: 'c5' })).toEqual([
      { from: 'g1', to: 'e1', pieceCode: 'K' },
      { from: 'f1', to: 'h1', pieceCode: 'R' },
    ]);
  });

  it('anime le retour arrière avec reprise (la pièce qui recule bouge, la pièce capturée réapparaît)', () => {
    const beforeCap = '4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1';
    const afterCap = '4k3/8/8/3P4/8/8/8/4K3 b - - 0 1';
    const back = computePieceAnimations(afterCap, beforeCap, { from: 'e8', to: 'd8' });
    expect(back).toEqual([{ from: 'd5', to: 'e4', pieceCode: 'P' }]);
  });

  it('anime la prise en passant et la promotion avant/arrière', () => {
    const beforeEp = '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1';
    const afterEp = '4k3/8/3P4/8/8/8/8/4K3 b - - 0 1';
    expect(computePieceAnimations(beforeEp, afterEp, { from: 'e5', to: 'd6' })).toEqual([
      { from: 'e5', to: 'd6', pieceCode: 'P' },
    ]);

    const beforePromo = '4k3/4P3/8/8/8/8/8/4K3 w - - 0 1';
    const afterPromo = '4k1Q1/8/8/8/8/8/8/4K3 b - - 0 1'; // cas capture+promo e7-g8 impossible ici sans piece sur g8
    const promoPosBefore = '4k2r/4P3/8/8/8/8/8/4K3 w - - 0 1';
    const promoPosAfter = '4k2Q/8/8/8/8/8/8/4K3 b - - 0 1';
    // e7 -> e8 promotion droite
    const straightAfter = '4Q2k/8/8/8/8/8/8/4K3 b - - 0 1';
    const straightBefore = '7k/4P3/8/8/8/8/8/4K3 w - - 0 1';
    expect(computePieceAnimations(straightBefore, straightAfter, { from: 'e7', to: 'e8', promotion: 'q' })).toEqual([
      { from: 'e7', to: 'e8', pieceCode: 'Q' },
    ]);
    expect(computePieceAnimations(straightAfter, straightBefore, null)).toEqual([
      { from: 'e8', to: 'e7', pieceCode: 'P' },
    ]);
    void promoPosBefore;
    void promoPosAfter;
    void afterPromo;
  });

  it('ne lance aucune animation lors d’une réinitialisation de partie (> 6 cases)', () => {
    const endgame = '4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1';
    expect(computePieceAnimations(START, endgame, null)).toEqual([]);
  });
});
