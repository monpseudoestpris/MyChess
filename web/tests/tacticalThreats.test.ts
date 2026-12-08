import { describe, expect, it } from 'vitest';
import { analyzePositionDangers } from '../src/domain/tacticalThreats';

describe('tacticalThreats', () => {
  it('détecte les dangers simultanément des deux côtés (pièce en prise + attaque par pion)', () => {
    // Blancs : Dame en d4 attaquée par pion noir c5 (dame défendue par Tour d1 -> pièce moindre!)
    // Noirs : Cavalier en f6 non défendu attaqué par Fou blanc c3 -> en prise!
    const fen = '4k3/8/5n2/2p5/3Q4/2B5/8/3RK3 w - - 0 1';
    const dangers = analyzePositionDangers({ fen });

    expect(dangers.white.some((d) => d.kind === 'under-attack' && d.title.includes('Dame d4'))).toBe(true);
    expect(dangers.black.some((d) => d.kind === 'hanging' && d.title.includes('Cavalier f6'))).toBe(true);
  });

  it('détecte un mat en 1 immédiat comme danger critique pour le camp adverse', () => {
    const fen = '6k1/5ppp/8/8/8/8/6K1/4R3 w - - 0 1';
    // Re8# est mat du couloir unique
    const dangers = analyzePositionDangers({ fen });
    const mateDanger = dangers.black.find((d) => d.kind === 'mate');
    expect(mateDanger).toBeDefined();
    expect(mateDanger?.severity).toBe('critical');
    expect(mateDanger?.title).toContain('Re8#');
    expect(mateDanger?.pvUci).toEqual(['e1e8']);
  });

  it('expose une réfutation moteur avec PV complète quand le coup joué était une gaffe', () => {
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2';
    const dangers = analyzePositionDangers({
      fen,
      plyEval: {
        ply: 3,
        turn: 'b',
        bestMove: 'd8h4',
        score: { kind: 'mate', value: 1 },
        lines: [{ rank: 1, score: { kind: 'mate', value: 1 }, pv: ['d8h4'], depth: 18 }],
      },
    });
    expect(dangers.white.some((d) => d.kind === 'mate' && d.severity === 'critical')).toBe(true);
  });

  it('signale un roi en échec pour le camp au trait', () => {
    const fen = '4k3/8/8/8/8/8/4R3/4K3 b - - 0 1';
    const dangers = analyzePositionDangers({ fen });
    expect(dangers.black.some((d) => d.kind === 'check')).toBe(true);
  });
});
