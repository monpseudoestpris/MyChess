import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createLotrBoard3D } from '../src/themes/lotrBoard3d';

describe('createLotrBoard3D (diorama Terre du Milieu 3D)', () => {
  it('construit le plateau 8x8 à y=0, Barad-dûr + Œil ardent, Montagne du Destin et bastions avec animation valide', () => {
    const board = createLotrBoard3D();

    try {
      expect(board.surfaceHeight).toBe(0);
      expect(board.group.name).toBe('middle-earth-diorama');

      // Vérifie les 64 dalles
      const tiles = board.group.getObjectByName('board-tiles');
      expect(tiles).toBeDefined();
      expect(tiles!.children).toHaveLength(64);

      tiles!.updateMatrixWorld(true);
      const tilesBox = new THREE.Box3().setFromObject(tiles!);
      expect(tilesBox.max.y).toBeGreaterThanOrEqual(-0.01);
      expect(tilesBox.max.y).toBeLessThanOrEqual(0.01);

      // Vérifie les éléments iconiques du diorama
      const requiredParts = [
        'middle-earth-plinth',
        'one-ring-border',
        'barad-dur-eye',
        'mount-doom-volcano',
        'gondor-pillars',
      ];
      for (const name of requiredParts) {
        expect(board.group.getObjectByName(name), `Élément manquant : ${name}`).toBeDefined();
      }

      // Vérifie que la pulsation de l'Œil et de l'Anneau s'exécute sans erreur
      expect(typeof board.update).toBe('function');
      expect(() => {
        board.update!(0);
        board.update!(1.25);
        board.update!(3.7);
      }).not.toThrow();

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
      expect(meshCount).toBeGreaterThan(80);
    } finally {
      expect(() => board.dispose()).not.toThrow();
    }
  });
});
