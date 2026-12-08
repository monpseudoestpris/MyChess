import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { PieceColor, PieceType } from '@rcg/shared';
import { createPieceSetProvider } from '../src/themes/pieceModelFactory';
import { ProceduralGothicUndeadProvider } from '../src/themes/gothicUndeadGeometry3d';

const ALL_TYPES: readonly PieceType[] = ['p', 'r', 'n', 'b', 'q', 'k'];
const ALL_COLORS: readonly PieceColor[] = ['w', 'b'];

function collectMeshes(obj: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) meshes.push(child);
  });
  return meshes;
}

describe('ProceduralGothicUndeadProvider (12 pièces asymétriques Royaume & Morts-Vivants)', () => {
  it('est instancié par la fabrique pour procedural-gothic-undead', () => {
    const provider = createPieceSetProvider('procedural-gothic-undead');
    expect(provider).toBeInstanceOf(ProceduralGothicUndeadProvider);
    expect(provider.id).toBe('procedural-gothic-undead');
    provider.dispose();
  });

  it('construit 12 sculptures distinctes (Royaume d’Ivoire vs Morts-Vivants) ancrées à y=0 avec hiérarchie cohérente', () => {
    const provider = new ProceduralGothicUndeadProvider();
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#eae3d4' });
    const blackMat = new THREE.MeshStandardMaterial({ color: '#4a5c32' });

    try {
      for (const color of ALL_COLORS) {
        const mat = color === 'w' ? whiteMat : blackMat;
        const heights = new Map<PieceType, number>();

        for (const type of ALL_TYPES) {
          const piece = provider.createPiece(type, mat, color);
          const meshes = collectMeshes(piece);
          expect(meshes.length).toBeGreaterThanOrEqual(3);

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

      // Vérifie l'asymétrie réelle et la différenciation des socles métalliques (Or vs Bronze sombre)
      const whiteKing = collectMeshes(provider.createPiece('k', whiteMat, 'w'));
      const blackKing = collectMeshes(provider.createPiece('k', blackMat, 'b'));
      expect(whiteKing[0]!.material).not.toBe(blackKing[0]!.material);
      expect(whiteKing[1]!.geometry).not.toBe(blackKing[1]!.geometry);
      expect(whiteKing.length).not.toBe(blackKing.length);
    } finally {
      provider.dispose();
      whiteMat.dispose();
      blackMat.dispose();
    }
  });
});
