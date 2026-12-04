import { describe, expect, it } from 'vitest';
import { getBoardTheme, listBoardThemes } from '../src/themes/boardThemes';
import { DEFAULT_PIECE_STYLE_ID, getPieceStyle, listPieceStyles } from '../src/themes/pieceStyles';
import { DEFAULT_PIECE_MODEL_ID, getPieceModel, listPieceModels } from '../src/themes/pieceModelRegistry';

describe('boardThemes, pieceStyles & pieceModelRegistry', () => {
  it('expose 11 thèmes d’échiquiers distincts (dont Dusk Mirror & Midnight Silver) avec fallback sûr', () => {
    const themes = listBoardThemes();
    expect(themes.length).toBeGreaterThanOrEqual(11);
    const ids = new Set(themes.map((t) => t.id));
    expect(ids.size).toBe(themes.length);
    for (const t of themes) {
      expect(t.name.length).toBeGreaterThan(0);
      expect(t.palette2d.lightSquare).toMatch(/^#/);
      expect(t.palette2d.darkSquare).toMatch(/^#/);
      expect(t.scene3d.lightSquareMaterial.base).toMatch(/^#/);
      expect(t.scene3d.darkSquareMaterial.base).toMatch(/^#/);
    }
    expect(getBoardTheme('dusk-mirror').scene3d.customBoard3d).toBe('dusk-mirror');
    expect(getBoardTheme('midnight-silver').scene3d.customBoard3d).toBe('midnight-silver');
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

  it('expose 7 modèles 3D de pièces (ibra-kdbra, CIS-Ajay, Morph Chess) avec fallback sûr', () => {
    const models = listPieceModels();
    expect(models.length).toBe(7);
    const ids = new Set(models.map((m) => m.id));
    expect(ids.size).toBe(models.length);
    expect(getPieceModel('ibra-classic').usesOwnMaterials).toBe(false);
    expect(getPieceModel('ibra-iconic').usesOwnMaterials).toBe(false);
    expect(getPieceModel('ibra-minions').usesOwnMaterials).toBe(false);
    expect(getPieceModel('cis-ajay-gltf').usesOwnMaterials).toBe(false);
    expect(getPieceModel('morph-ruby').usesOwnMaterials).toBe(true);
    expect(getPieceModel('morph-night-oath').usesOwnMaterials).toBe(true);
    expect(getPieceModel('inconnu').id).toBe(DEFAULT_PIECE_MODEL_ID);
    expect(getPieceModel(undefined).id).toBe(DEFAULT_PIECE_MODEL_ID);
  });
});
