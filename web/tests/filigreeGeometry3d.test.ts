import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { PieceType } from '@rcg/shared';
import { createPieceSetProvider } from '../src/themes/pieceModelFactory';
import { ProceduralFiligreeProvider } from '../src/themes/filigreeGeometry3d';

const ALL_TYPES: readonly PieceType[] = ['p', 'r', 'n', 'b', 'q', 'k'];

function collectMeshes(obj: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) meshes.push(child);
  });
  return meshes;
}

describe('ProceduralFiligreeProvider (pièces Filigrane Elfique 3D)', () => {
  it('est instancié par la fabrique pour procedural-filigree', () => {
    const provider = createPieceSetProvider('procedural-filigree');
    expect(provider).toBeInstanceOf(ProceduralFiligreeProvider);
    expect(provider.id).toBe('procedural-filigree');
    provider.dispose();
  });

  it('construit les 6 pièces filigrane avec géométries valides, socle à y=0 et proportions cohérentes', () => {
    const provider = new ProceduralFiligreeProvider();
    const mat = new THREE.MeshStandardMaterial({ color: '#d2d7dd', metalness: 0.88, roughness: 0.28 });
    const heights = new Map<PieceType, number>();

    try {
      for (const type of ALL_TYPES) {
        const piece = provider.createPiece(type, mat);
        const meshes = collectMeshes(piece);
        expect(meshes.length).toBeGreaterThanOrEqual(2);

        for (const mesh of meshes) {
          const pos = mesh.geometry.attributes.position;
          const norm = mesh.geometry.attributes.normal;
          expect(pos).toBeDefined();
          expect(norm).toBeDefined();
          expect(pos!.count).toBeGreaterThan(0);
          for (let i = 0; i < pos!.count; i++) {
            expect(Number.isFinite(pos!.getX(i))).toBe(true);
            expect(Number.isFinite(pos!.getY(i))).toBe(true);
            expect(Number.isFinite(pos!.getZ(i))).toBe(true);
          }
        }

        piece.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(piece);
        const size = box.getSize(new THREE.Vector3());

        // Socle posé à y=0
        expect(box.min.y).toBeGreaterThanOrEqual(-0.04);
        expect(box.min.y).toBeLessThanOrEqual(0.03);
        // Empreinte compatible avec une case 1×1
        expect(size.x).toBeLessThanOrEqual(0.86);
        expect(size.z).toBeLessThanOrEqual(0.86);
        expect(size.y).toBeGreaterThan(0.72);

        heights.set(type, box.max.y);
      }

      // Hiérarchie visuelle : Pion < Tour < Dame < Roi
      expect(heights.get('p')!).toBeLessThan(heights.get('r')!);
      expect(heights.get('r')!).toBeLessThan(heights.get('q')!);
      expect(heights.get('q')!).toBeLessThan(heights.get('k')!);

      // Partage du cache de géométries entre deux instances
      const p1 = collectMeshes(provider.createPiece('p', mat));
      const p2 = collectMeshes(provider.createPiece('p', mat));
      expect(p1[0]!.geometry).toBe(p2[0]!.geometry);
    } finally {
      provider.dispose();
      mat.dispose();
    }
  });
});
