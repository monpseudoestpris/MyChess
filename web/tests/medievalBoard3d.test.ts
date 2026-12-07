import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createMedievalBoard3D } from '../src/themes/medievalBoard3d';

describe('createMedievalBoard3D (diorama Citadelle Médiévale 3D)', () => {
  it('construit le plateau 8x8 à y=0, les remparts crénelés, les corbeaux et les fenêtres ogivales avec géométries valides', () => {
    const board = createMedievalBoard3D();

    try {
      expect(board.surfaceHeight).toBe(0);
      expect(board.group.name).toBe('medieval-fortress-diorama');

      // Vérifie les 64 dalles de pierre
      const tiles = board.group.getObjectByName('board-tiles');
      expect(tiles).toBeDefined();
      expect(tiles!.children).toHaveLength(64);

      tiles!.updateMatrixWorld(true);
      const tilesBox = new THREE.Box3().setFromObject(tiles!);
      expect(tilesBox.max.y).toBeGreaterThanOrEqual(-0.01);
      expect(tilesBox.max.y).toBeLessThanOrEqual(0.01);

      // Vérifie les groupes architecturaux de la forteresse
      const requiredParts = [
        'fortress-battlements',
        'fortress-corbels',
        'fortress-keep-walls',
        'fortress-lancets',
      ];
      for (const name of requiredParts) {
        expect(board.group.getObjectByName(name), `Élément manquant : ${name}`).toBeDefined();
      }

      // Vérifie que tous les meshes ont des sommets et normales finis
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
      expect(meshCount).toBeGreaterThan(150);
    } finally {
      expect(() => board.dispose()).not.toThrow();
    }
  });
});
