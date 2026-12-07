import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createStudyDeskBoard3D } from '../src/themes/studyDeskBoard3d';

describe('createStudyDeskBoard3D (diorama Bureau d’Étude 3D)', () => {
  it('construit le plateau 8x8 à y=0 sans Z-fighting et tous les accessoires de bureau avec géométries valides', () => {
    const board = createStudyDeskBoard3D();

    try {
      expect(board.surfaceHeight).toBe(0);
      expect(board.group.name).toBe('study-desk-diorama');

      const tiles = board.group.getObjectByName('board-tiles');
      expect(tiles).toBeDefined();
      expect(tiles!.children).toHaveLength(64);
      tiles!.updateMatrixWorld(true);
      const tilesBox = new THREE.Box3().setFromObject(tiles!);
      expect(tilesBox.max.y).toBeGreaterThanOrEqual(-0.01);
      expect(tilesBox.max.y).toBeLessThanOrEqual(0.01);

      // Garde anti Z-fighting : le cadre sous les cases doit être nettement sous y = 0
      const frame = board.group.getObjectByName('board-frame');
      expect(frame).toBeDefined();
      frame!.updateMatrixWorld(true);
      const frameBox = new THREE.Box3().setFromObject(frame!);
      expect(frameBox.max.y).toBeLessThanOrEqual(-0.02);

      const requiredParts = [
        'desk-surface',
        'desk-mat',
        'potted-plant',
        'pen-cup-and-pens',
        'chess-notebook',
        'coffee-mug',
        'desk-lamp',
        'book-stack',
      ];
      for (const name of requiredParts) {
        expect(board.group.getObjectByName(name), `Accessoire manquant : ${name}`).toBeDefined();
      }

      let meshCount = 0;
      board.group.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          meshCount++;
          const pos = child.geometry.attributes.position;
          const norm = child.geometry.attributes.normal;
          expect(pos).toBeDefined();
          expect(norm).toBeDefined();
          expect(pos!.count).toBeGreaterThan(0);
          for (let i = 0; i < pos!.count; i++) {
            expect(Number.isFinite(pos!.getX(i))).toBe(true);
            expect(Number.isFinite(pos!.getY(i))).toBe(true);
            expect(Number.isFinite(pos!.getZ(i))).toBe(true);
          }
        }
      });
      expect(meshCount).toBeGreaterThan(100);
    } finally {
      expect(() => board.dispose()).not.toThrow();
    }
  });
});
