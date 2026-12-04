import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { PieceColor, PieceType } from '@rcg/shared';
import { knightHeadShape, profilePoints, radiusAt, type ProfileKey } from './pieceProfiles';

/** Fournisseur de pièces 3D : extensible (ex. JSON, GLTF/GLB, shaders gemmes). */
export interface PieceSetProvider {
  id: string;
  name: string;
  /** true lorsque les pièces embarquent leurs propres matériaux/shaders (ex. Morph Chess). */
  readonly usesOwnMaterials?: boolean;
  /** Préchargement asynchrone optionnel (modèles externes ou compilation shaders). */
  preload?(renderer: THREE.WebGLRenderer): Promise<void>;
  /** Applique un jeu de couleurs (pour les fournisseurs à shaders dédiés comme Morph Chess). */
  setStylePalette?(styleId: string): void;
  /** Origine au centre de la case, base à y=0, hauteur ~ unités de case. */
  createPiece(type: PieceType, material: THREE.Material, color?: PieceColor): THREE.Object3D;
  dispose(): void;
}

export class ProceduralStauntonProvider implements PieceSetProvider {
  readonly id = 'procedural-staunton';
  readonly name = 'Staunton procédural';
  private geoms = new Map<string, THREE.BufferGeometry>();
  private accents = new Map<string, THREE.Material>();

  private geom(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
    let g = this.geoms.get(key);
    if (!g) { g = make(); this.geoms.set(key, g); }
    return g;
  }

  /** Matériau sombre dérivé (fente du fou, yeux) mis en cache par matériau source. */
  private accent(source: THREE.Material): THREE.Material {
    let m = this.accents.get(source.uuid);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color: '#0c0a08', roughness: 0.6, metalness: 0 });
      this.accents.set(source.uuid, m);
    }
    return m;
  }

  private lathe(key: ProfileKey): THREE.BufferGeometry {
    return this.geom(`lathe-${key}`, () => new THREE.LatheGeometry(profilePoints(key, 14), 64));
  }

  /** Ruban sombre collant à la surface de la mitre : entaille diagonale devant et derrière. */
  private slitRibbon(): THREE.BufferGeometry {
    return this.geom('b-slit', () => {
      const pos: number[] = [];
      const idx: number[] = [];
      const N = 18, half = 0.0075, slope = Math.tan(0.72), x0 = -0.13, x1 = 0.13;
      for (const side of [1, -1]) {
        const base = pos.length / 3;
        for (let i = 0; i <= N; i++) {
          const x = x0 + ((x1 - x0) * i) / N;
          const y = 0.84 + x * slope;
          const r = radiusAt('b', y);
          const z = side * (Math.sqrt(Math.max(r * r - x * x, 0)) + 0.003);
          pos.push(x, y - half, z, x, y + half, z);
        }
        for (let i = 0; i < N; i++) {
          const a = base + i * 2;
          if (side > 0) idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
          else idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    });
  }

  createPiece(type: PieceType, material: THREE.Material): THREE.Object3D {
    const group = new THREE.Group();
    const add = (g: THREE.BufferGeometry, x = 0, y = 0, z = 0, mat: THREE.Material = material): THREE.Mesh => {
      const m = new THREE.Mesh(g, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
      return m;
    };
    const sphere = (key: string, r: number) => this.geom(key, () => new THREE.SphereGeometry(r, 32, 20));
    const rbox = (key: string, w: number, h: number, d: number, rad = 0.012) =>
      this.geom(key, () => new RoundedBoxGeometry(w, h, d, 3, rad));

    switch (type) {
      case 'p':
        add(this.lathe('p'));
        add(sphere('p-head', 0.15), 0, 0.66, 0);
        break;
      case 'r': {
        add(this.lathe('r'));
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          const m = add(rbox('r-merlon', 0.13, 0.11, 0.075), Math.cos(a) * 0.27, 0.825, Math.sin(a) * 0.27);
          m.rotation.y = -a + Math.PI / 2;
        }
        break;
      }
      case 'b': {
        add(this.lathe('b'));
        add(sphere('b-ball', 0.05), 0, 1.04, 0);
        const slit = add(this.slitRibbon(), 0, 0, 0, this.accent(material));
        slit.castShadow = false;
        break;
      }
      case 'q': {
        add(this.lathe('q'));
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          add(this.geom('q-point', () => new THREE.ConeGeometry(0.052, 0.14, 16)), Math.cos(a) * 0.265, 1.1, Math.sin(a) * 0.265);
          add(sphere('q-tip', 0.04), Math.cos(a) * 0.265, 1.185, Math.sin(a) * 0.265);
        }
        add(sphere('q-orb', 0.075), 0, 1.07, 0);
        break;
      }
      case 'k': {
        add(this.lathe('k'));
        add(this.geom('k-ring', () => new THREE.TorusGeometry(0.2, 0.025, 12, 48)), 0, 1.03, 0).rotation.x = Math.PI / 2;
        add(rbox('k-cross-v', 0.075, 0.32, 0.075), 0, 1.17, 0);
        add(rbox('k-cross-h', 0.22, 0.075, 0.075), 0, 1.22, 0);
        break;
      }
      case 'n': {
        add(this.lathe('n-base'));
        // La tête est construite en coordonnées locales du profil (museau vers -x), puis tournée.
        const horse = new THREE.Group();
        horse.position.y = 0.22;
        horse.rotation.y = -Math.PI / 2; // museau vers -z ; la scène retourne les noirs
        horse.scale.setScalar(0.92);
        horse.rotation.z = 0.14; // encolure inclinée vers l'avant
        group.add(horse);
        const put = (g: THREE.BufferGeometry, x: number, y: number, z: number, mat: THREE.Material = material, sx = 1, sy = 1, sz = 1) => {
          const m = new THREE.Mesh(g, mat);
          m.position.set(x, y, z);
          m.scale.set(sx, sy, sz);
          m.castShadow = true;
          m.receiveShadow = true;
          horse.add(m);
          return m;
        };
        put(this.geom('n-head', () => {
          const g = new THREE.ExtrudeGeometry(knightHeadShape(), {
            depth: 0.2, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.05, bevelSegments: 8, curveSegments: 28,
          });
          g.translate(0, 0, -0.1);
          g.computeVertexNormals();
          return g;
        }), 0, 0, 0);
        // volumes pour casser l'aspect extrudé : joues, crinière, museau
        put(sphere('n-cheek', 0.16), -0.05, 0.4, 0, material, 1.0, 1.25, 1.2);
        put(sphere('n-muzzle', 0.1), -0.29, 0.29, 0, material, 1.15, 0.85, 1.0);
        // crinière : un seul boudin lisse le long du dos plutôt que des capsules posées
        put(this.geom('n-mane', () => new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(0.225, 0.1, 0), new THREE.Vector3(0.255, 0.28, 0), new THREE.Vector3(0.245, 0.44, 0),
            new THREE.Vector3(0.2, 0.58, 0), new THREE.Vector3(0.165, 0.67, 0),
          ]), 24, 0.05, 12, false,
        )), 0, 0, 0);
        for (const side of [-1, 1]) put(sphere('n-eye', 0.026), -0.1, 0.52, side * 0.165, this.accent(material)).castShadow = false;
        break;
      }
    }
    return group;
  }

  dispose(): void {
    for (const g of this.geoms.values()) g.dispose();
    this.geoms.clear();
    for (const m of this.accents.values()) m.dispose();
    this.accents.clear();
  }
}
