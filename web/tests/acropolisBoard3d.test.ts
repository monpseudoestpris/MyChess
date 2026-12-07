import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createAcropolisBoard3D } from '../src/themes/acropolisBoard3d';

describe('createAcropolisBoard3D (diorama Acropole Romaine 3D)', () => {
  it('construit le plateau 8x8 à y=0 et tous les éléments architecturaux du diorama avec géométries valides', () => {
    const board = createAcropolisBoard3D();

    try {
      expect(board.surfaceHeight).toBe(0);
      expect(board.group.name).toBe('acropolis-roman-diorama');

      // Vérifie les 64 dalles de l'échiquier
      const tiles = board.group.getObjectByName('board-tiles');
      expect(tiles).toBeDefined();
      expect(tiles!.children).toHaveLength(64);

      tiles!.updateMatrixWorld(true);
      const tilesBox = new THREE.Box3().setFromObject(tiles!);
      expect(tilesBox.max.y).toBeGreaterThanOrEqual(-0.01);
      expect(tilesBox.max.y).toBeLessThanOrEqual(0.01);

      // Régression Z-fighting : la dalle de marbre sous le plateau doit rester nettement sous y = 0
      const plinth = board.group.getObjectByName('acropolis-marble-plinth');
      expect(plinth).toBeDefined();
      plinth!.updateMatrixWorld(true);
      const plinthBox = new THREE.Box3().setFromObject(plinth!);
      expect(plinthBox.max.y).toBeLessThanOrEqual(-0.02);

      // Vérifie la présence de chaque monument/statue du diorama
      const requiredParts = [
        'wooden-table',
        'acropolis-marble-plinth',
        'acropolis-ruin-walls',
        'left-portico-4col',
        'back-temple-6col',
        'center-emblem-wall',
        'back-left-gold-statue',
        'right-terracotta-statue',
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
      expect(meshCount).toBeGreaterThan(100);
    } finally {
      expect(() => board.dispose()).not.toThrow();
    }
  });
});
