import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { PieceColor, PieceType } from '@rcg/shared';
import { createPieceSetProvider } from '../src/themes/pieceModelFactory';
import { ProceduralLotrProvider } from '../src/themes/lotrGeometry3d';

const ALL_TYPES: readonly PieceType[] = ['p', 'r', 'n', 'b', 'q', 'k'];
const ALL_COLORS: readonly PieceColor[] = ['w', 'b'];

function collectMeshes(obj: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) meshes.push(child);
  });
  return meshes;
}

describe('ProceduralLotrProvider (12 pièces asymétriques Terre du Milieu)', () => {
  it('est instancié par la fabrique pour procedural-lotr', () => {
    const provider = createPieceSetProvider('procedural-lotr');
    expect(provider).toBeInstanceOf(ProceduralLotrProvider);
    expect(provider.id).toBe('procedural-lotr');
    provider.dispose();
  });

  it('construit 12 sculptures distinctes (Blancs Communauté vs Noirs Mordor) ancrées à y=0 avec hiérarchie cohérente', () => {
    const provider = new ProceduralLotrProvider();
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#dfc28a' });
    const blackMat = new THREE.MeshStandardMaterial({ color: '#26262a' });

    try {
      for (const color of ALL_COLORS) {
        const mat = color === 'w' ? whiteMat : blackMat;
        const heights = new Map<PieceType, number>();

        for (const type of ALL_TYPES) {
          const piece = provider.createPiece(type, mat, color);
          const meshes = collectMeshes(piece);
          expect(meshes.length).toBeGreaterThanOrEqual(2);

          for (let mIdx = 0; mIdx < meshes.length; mIdx++) {
            const mesh = meshes[mIdx]!;
            const pos = mesh.geometry.attributes.position;
            const norm = mesh.geometry.attributes.normal;
            expect(pos).toBeDefined();
            expect(norm).toBeDefined();
            expect(pos!.count).toBeGreaterThan(0);
            for (let i = 0; i < pos!.count; i++) {
              expect(Number.isFinite(pos!.getX(i)), `${color}-${type} mesh#${mIdx} v#${i} X`).toBe(true);
              expect(Number.isFinite(pos!.getY(i)), `${color}-${type} mesh#${mIdx} v#${i} Y`).toBe(true);
              expect(Number.isFinite(pos!.getZ(i)), `${color}-${type} mesh#${mIdx} v#${i} Z`).toBe(true);
            }
          }

          piece.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(piece);
          const size = box.getSize(new THREE.Vector3());

          expect(box.min.y).toBeGreaterThanOrEqual(-0.02);
          expect(box.min.y).toBeLessThanOrEqual(0.02);
          expect(size.x).toBeLessThanOrEqual(0.98);
          expect(size.z).toBeLessThanOrEqual(0.98);
          expect(size.y).toBeGreaterThan(0.85);

          heights.set(type, box.max.y);
        }

        // Hiérarchie visuelle par camp : Pion < Tour < Dame < Roi
        expect(heights.get('p')!).toBeLessThan(heights.get('r')!);
        expect(heights.get('r')!).toBeLessThan(heights.get('q')!);
        expect(heights.get('q')!).toBeLessThan(heights.get('k')!);
      }

      // Vérifie l'asymétrie réelle entre les sculptures Blanches et Noires
      const whiteRook = collectMeshes(provider.createPiece('r', whiteMat, 'w'));
      const blackRook = collectMeshes(provider.createPiece('r', blackMat, 'b'));
      expect(whiteRook[0]!.geometry).not.toBe(blackRook[0]!.geometry);
      expect(whiteRook.length).not.toBe(blackRook.length);
    } finally {
      provider.dispose();
      whiteMat.dispose();
      blackMat.dispose();
    }
  });
});
