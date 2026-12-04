import * as THREE from 'three';
import type { PieceType } from '@rcg/shared';

/** Fournisseur de pièces 3D : extensible (ex. chargeur .glb) en implémentant la même interface. */
export interface PieceSetProvider {
  id: string;
  name: string;
  /** Crée une géométrie-mesh (origine au centre de la case, base à y=0, hauteur ~ unités de case). */
  createPiece(type: PieceType, material: THREE.Material): THREE.Object3D;
  dispose(): void;
}

const P = (pts: Array<[number, number]>) => pts.map(([r, h]) => new THREE.Vector2(r, h));

// Profils de révolution (rayon, hauteur) — case = 1 unité.
const PROFILES: Record<Exclude<PieceType, 'n'>, THREE.Vector2[]> = {
  p: P([[0, 0], [0.30, 0], [0.31, 0.04], [0.27, 0.09], [0.14, 0.20], [0.10, 0.34], [0.16, 0.38], [0.12, 0.42], [0.17, 0.48], [0.19, 0.58], [0.15, 0.68], [0.08, 0.72], [0, 0.73]]),
  r: P([[0, 0], [0.33, 0], [0.34, 0.05], [0.28, 0.12], [0.20, 0.20], [0.17, 0.5], [0.22, 0.56], [0.26, 0.58], [0.26, 0.72], [0.0, 0.72]]),
  b: P([[0, 0], [0.32, 0], [0.33, 0.05], [0.27, 0.11], [0.16, 0.22], [0.11, 0.45], [0.19, 0.5], [0.12, 0.54], [0.2, 0.66], [0.2, 0.76], [0.1, 0.92], [0.03, 0.98], [0, 0.99]]),
  q: P([[0, 0], [0.34, 0], [0.35, 0.05], [0.29, 0.12], [0.17, 0.24], [0.12, 0.55], [0.21, 0.62], [0.13, 0.67], [0.24, 0.8], [0.27, 0.9], [0.2, 0.93], [0.1, 0.96], [0, 0.96]]),
  k: P([[0, 0], [0.35, 0], [0.36, 0.05], [0.3, 0.12], [0.18, 0.25], [0.13, 0.58], [0.22, 0.65], [0.14, 0.7], [0.25, 0.82], [0.26, 0.93], [0.15, 0.98], [0, 0.98]]),
};

function lathe(profile: THREE.Vector2[]): THREE.BufferGeometry {
  return new THREE.LatheGeometry(profile, 40);
}

function knightHead(): THREE.BufferGeometry {
  // silhouette de cheval simplifiée, extrudée
  const s = new THREE.Shape();
  s.moveTo(-0.2, 0.0);
  s.lineTo(0.22, 0.0);
  s.bezierCurveTo(0.22, 0.25, 0.2, 0.4, 0.06, 0.5);
  s.bezierCurveTo(0.1, 0.6, 0.12, 0.7, 0.04, 0.85);
  s.lineTo(-0.03, 0.8);
  s.lineTo(-0.1, 0.9);
  s.bezierCurveTo(-0.14, 0.78, -0.2, 0.72, -0.3, 0.6);
  s.bezierCurveTo(-0.36, 0.54, -0.34, 0.48, -0.28, 0.46);
  s.lineTo(-0.2, 0.5);
  s.bezierCurveTo(-0.12, 0.42, -0.16, 0.3, -0.2, 0.0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 3, curveSegments: 14 });
  g.translate(0, 0, -0.15);
  return g;
}

export class ProceduralStauntonProvider implements PieceSetProvider {
  readonly id = 'procedural-staunton';
  readonly name = 'Staunton procédural';
  private geoms = new Map<string, THREE.BufferGeometry>();

  private geom(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
    let g = this.geoms.get(key);
    if (!g) { g = make(); this.geoms.set(key, g); }
    return g;
  }

  createPiece(type: PieceType, material: THREE.Material): THREE.Object3D {
    const group = new THREE.Group();
    const add = (g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rotZ = 0): THREE.Mesh => {
      const m = new THREE.Mesh(g, material);
      m.position.set(x, y, z);
      m.rotation.z = rotZ;
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
      return m;
    };
    if (type === 'n') {
      add(this.geom('n-base', () => lathe(P([[0, 0], [0.33, 0], [0.34, 0.05], [0.27, 0.11], [0.2, 0.18], [0.0, 0.2]]))));
      const head = add(this.geom('n-head', knightHead), 0, 0.17, 0);
      head.scale.set(0.95, 0.95, 1);
      head.rotation.y = -Math.PI / 2; // museau vers -z (côté adverse des Blancs) ; la scène retourne les noirs
      return group;
    }
    add(this.geom(type, () => lathe(PROFILES[type])));
    const box = (key: string, w: number, h: number, d: number) => this.geom(key, () => new THREE.BoxGeometry(w, h, d));
    if (type === 'r') {
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        const m = add(box('r-cren', 0.12, 0.12, 0.12), Math.cos(a) * 0.19, 0.78, Math.sin(a) * 0.19);
        m.rotation.y = -a;
      }
    } else if (type === 'q') {
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        add(this.geom('q-bead', () => new THREE.SphereGeometry(0.045, 10, 8)), Math.cos(a) * 0.17, 0.97, Math.sin(a) * 0.17);
      }
      add(this.geom('q-top', () => new THREE.SphereGeometry(0.08, 14, 12)), 0, 1.02, 0);
    } else if (type === 'k') {
      add(box('k-cross-v', 0.07, 0.3, 0.07), 0, 1.12, 0);
      add(box('k-cross-h', 0.2, 0.07, 0.07), 0, 1.16, 0);
    } else if (type === 'b') {
      add(this.geom('b-ball', () => new THREE.SphereGeometry(0.05, 10, 8)), 0, 1.03, 0);
    }
    return group;
  }

  dispose(): void {
    for (const g of this.geoms.values()) g.dispose();
    this.geoms.clear();
  }
}
