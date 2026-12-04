import { describe, expect, it } from 'vitest';
import { getBoardTheme, listBoardThemes } from '../src/themes/boardThemes';
import { DEFAULT_PIECE_STYLE_ID, getPieceStyle, listPieceStyles } from '../src/themes/pieceStyles';

describe('boardThemes & pieceStyles registries', () => {
  it('expose 9 thèmes d’échiquiers distincts avec fallback sûr', () => {
    const themes = listBoardThemes();
    expect(themes.length).toBeGreaterThanOrEqual(9);
    const ids = new Set(themes.map((t) => t.id));
    expect(ids.size).toBe(themes.length);
    for (const t of themes) {
      expect(t.name.length).toBeGreaterThan(0);
      expect(t.palette2d.lightSquare).toMatch(/^#/);
      expect(t.palette2d.darkSquare).toMatch(/^#/);
      expect(t.scene3d.lightSquareMaterial.base).toMatch(/^#/);
      expect(t.scene3d.darkSquareMaterial.base).toMatch(/^#/);
    }
    expect(getBoardTheme('inconnu').id).toBe('walnut-maple');
  });

  it('expose 7 styles de pièces distincts (2D & 3D) avec fallback sûr', () => {
    const styles = listPieceStyles();
    expect(styles.length).toBeGreaterThanOrEqual(7);
    const ids = new Set(styles.map((s) => s.id));
    expect(ids.size).toBe(styles.length);
    for (const s of styles) {
      expect(s.name.length).toBeGreaterThan(0);
      expect(s.palette2d.whiteGradient).toHaveLength(3);
      expect(s.palette2d.blackGradient).toHaveLength(3);
      expect(s.scene3d.whitePieceMaterial.base).toMatch(/^#/);
      expect(s.scene3d.blackPieceMaterial.base).toMatch(/^#/);
    }
    expect(getPieceStyle('inconnu').id).toBe(DEFAULT_PIECE_STYLE_ID);
    expect(getPieceStyle(undefined).id).toBe(DEFAULT_PIECE_STYLE_ID);
  });
});
