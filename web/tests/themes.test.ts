import { describe, expect, it } from 'vitest';
import type { PieceType } from '@rcg/shared';
import { getBoardTheme, listBoardThemes } from '../src/themes/boardThemes';
import { DEFAULT_PIECE_STYLE_ID, getPieceStyle, listPieceStyles } from '../src/themes/pieceStyles';
import { DEFAULT_PIECE_MODEL_ID, getPieceModel, listPieceModels } from '../src/themes/pieceModelRegistry';
import { DEFAULT_PIECE_MODEL_2D_ID, getPieceModel2d, listPieceModels2d } from '../src/themes/pieceModels2d';

describe('boardThemes, pieceStyles & pieceModelRegistry', () => {
  it('expose 15 thèmes d’échiquiers distincts (dont Dusk Mirror, Midnight Silver, Acropole, Citadelle, Terre du Milieu & Bureau d’Étude) avec fallback sûr', () => {
    const themes = listBoardThemes();
    expect(themes.length).toBeGreaterThanOrEqual(15);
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
    expect(getBoardTheme('acropolis-roman').scene3d.customBoard3d).toBe('acropolis-roman');
    expect(getBoardTheme('medieval-fortress').scene3d.customBoard3d).toBe('medieval-fortress');
    expect(getBoardTheme('middle-earth-mordor').scene3d.customBoard3d).toBe('middle-earth-mordor');
    expect(getBoardTheme('study-desk').scene3d.customBoard3d).toBe('study-desk');
    expect(getBoardTheme('inconnu').id).toBe('walnut-maple');
  });

  it('expose 11 styles de pièces distincts (2D & 3D) avec fallback sûr', () => {
    const styles = listPieceStyles();
    expect(styles.length).toBeGreaterThanOrEqual(11);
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

  it('expose 14 modèles 3D de pièces (Staunton, Grec, Romain, Médiéval, Terre du Milieu, Royaume & Morts-Vivants, Blood Bowl, Filigrane, ibra-kdbra, CIS-Ajay, Morph Chess) avec jeux de couleurs distincts', () => {
    const models = listPieceModels();
    expect(models.length).toBe(14);
    const ids = new Set(models.map((m) => m.id));
    expect(ids.size).toBe(models.length);
    const defaultStyles = new Set(models.map((m) => m.defaultPieceStyleId));
    expect(defaultStyles.size).toBe(models.length);
    for (const m of models) {
      expect(getPieceStyle(m.defaultPieceStyleId).id).toBe(m.defaultPieceStyleId);
    }
    expect(getPieceModel('procedural-greek').defaultPieceStyleId).toBe('greek-basalt');
    expect(getPieceModel('procedural-roman').defaultPieceStyleId).toBe('roman-gold-terracotta');
    expect(getPieceModel('procedural-medieval').defaultPieceStyleId).toBe('medieval-bronze-iron');
    expect(getPieceModel('procedural-lotr').defaultPieceStyleId).toBe('lotr-ivory-obsidian');
    expect(getPieceModel('procedural-gothic-undead').defaultPieceStyleId).toBe('ivory-gold-undead-moss');
    expect(getPieceModel('procedural-bloodbowl').defaultPieceStyleId).toBe('bloodbowl-waaagh');
    expect(getPieceModel('procedural-filigree').defaultPieceStyleId).toBe('elvish-metal');
    expect(getPieceModel('morph-ruby').usesOwnMaterials).toBe(true);
    expect(getPieceModel('morph-night-oath').usesOwnMaterials).toBe(true);
    expect(getPieceModel('inconnu').id).toBe(DEFAULT_PIECE_MODEL_ID);
    expect(getPieceModel(undefined).id).toBe(DEFAULT_PIECE_MODEL_ID);
  });

  it('expose 10 modèles 2D de pièces distincts couvrant les 6 types de pièces avec fallback sûr', () => {
    const models = listPieceModels2d();
    expect(models.length).toBe(10);
    const ids = new Set(models.map((m) => m.id));
    expect(ids.size).toBe(models.length);

    const pieceTypes: PieceType[] = ['p', 'r', 'n', 'b', 'q', 'k'];
    const kingSignatures = new Set<string>();

    for (const m of models) {
      expect(m.name.length).toBeGreaterThan(0);
      expect(m.description.length).toBeGreaterThan(0);
      for (const t of pieceTypes) {
        const geom = m.getGeometry(t);
        expect(geom.paths.length).toBeGreaterThan(0);
        for (const d of geom.paths) {
          expect(d.trim().startsWith('M')).toBe(true);
          expect(d).not.toContain('NaN');
        }
      }
      kingSignatures.add(m.getGeometry('k').paths.join('|'));
    }

    expect(kingSignatures.size).toBe(models.length);
    expect(getPieceModel2d('pixel-retro').getGeometry('k').crispEdges).toBe(true);
    expect(getPieceModel2d('inconnu').id).toBe(DEFAULT_PIECE_MODEL_2D_ID);
    expect(getPieceModel2d(undefined).id).toBe(DEFAULT_PIECE_MODEL_2D_ID);
  });
});
