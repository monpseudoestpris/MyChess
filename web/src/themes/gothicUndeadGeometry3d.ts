import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { PieceColor, PieceType } from '@rcg/shared';
import type { PieceSetProvider } from './stauntonGeometry3d';
import { buildPleatedRobeGeometry } from './greekSculptPrimitives';
import {
  GOTHIC_PLINTH_TOP_Y,
  buildGothicMitreGeometry,
  buildLichJaggedCrownGeometry,
  buildMetallicBaseRingGeometry,
  buildRoyalCastleTowerGeometry,
  buildRoyalFleurCrownGeometry,
  buildRoyalHorseBustGeometry,
  buildRoyalPawnBodyGeometry,
  buildRoyalPlinthCollarGeometry,
  buildRuinedUndeadTowerGeometry,
  buildUndeadPawnBodyGeometry,
  buildUndeadPlinthCollarGeometry,
  buildUndeadSteedBustGeometry,
} from './gothicUndeadSculptPrimitives';

type MeshAdder = (
  geom: THREE.BufferGeometry,
  mat: THREE.Material,
  x?: number,
  y?: number,
  z?: number,
  rx?: number,
  ry?: number,
  rz?: number,
  sx?: number,
  sy?: number,
  sz?: number,
) => THREE.Mesh;

/**
 * Fournisseur 3D asymétrique « Royaume & Morts-Vivants (sculpté) » (12 sculptures distinctes) :
 * - Blancs (`w`, Royaume d'Ivoire & Or) : socle annulaire doré, Pion baroque, Tour crénelée,
 *   Destrier cuirassé, Évêque barbu en mitre, Reine couronnée et Roi barbu à couronne fleurdelisée.
 * - Noirs (`b`, Légion Mort-Vivante & Bronze Sombre) : socle annulaire bronze sombre, Pion à côtes osseuses,
 *   Tour en ruine, Destrier squelettique couronné, Évêque squelette, Reine squelette et Roi Liche.
 */
export class ProceduralGothicUndeadProvider implements PieceSetProvider {
  readonly id = 'procedural-gothic-undead';
  readonly name = 'Royaume & Morts-Vivants (sculpté)';
  readonly usesOwnMaterials = false;
  private geoms = new Map<string, THREE.BufferGeometry>();
  private accentMats = new Map<string, THREE.Material>();

  private geom(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
    let g = this.geoms.get(key);
    if (!g) {
      g = make();
      this.geoms.set(key, g);
    }
    return g;
  }

  private sphere(key: string, r: number, wSeg = 14, hSeg = 12): THREE.BufferGeometry {
    return this.geom(key, () => new THREE.SphereGeometry(r, wSeg, hSeg));
  }

  private cyl(key: string, rt: number, rb: number, h: number, seg = 14): THREE.BufferGeometry {
    return this.geom(key, () => new THREE.CylinderGeometry(rt, rb, h, seg));
  }

  private rbox(key: string, w: number, h: number, d: number, rad = 0.012): THREE.BufferGeometry {
    return this.geom(key, () => new RoundedBoxGeometry(w, h, d, 2, rad));
  }

  /** Anneau métallique de socle : or poli pour les Blancs, bronze sombre oxydé pour les Noirs. */
  private baseRingMaterial(color: PieceColor): THREE.Material {
    const key = `base-ring-${color}`;
    let m = this.accentMats.get(key);
    if (!m) {
      m =
        color === 'w'
          ? new THREE.MeshStandardMaterial({
              color: new THREE.Color('#d4a238'),
              roughness: 0.24,
              metalness: 0.86,
            })
          : new THREE.MeshStandardMaterial({
              color: new THREE.Color('#2c231b'),
              roughness: 0.28,
              metalness: 0.82,
            });
      this.accentMats.set(key, m);
    }
    return m;
  }

  /** Patine sombre dérivée du matériau actif pour les orbites de crâne et creux gothiques. */
  private hollowMaterial(source: THREE.Material): THREE.Material {
    const key = `hollow-${source.uuid}`;
    let m = this.accentMats.get(key);
    if (!m) {
      const baseColor =
        source instanceof THREE.MeshStandardMaterial
          ? source.color.clone().multiplyScalar(0.16)
          : new THREE.Color('#0c1008');
      m = new THREE.MeshStandardMaterial({
        color: baseColor,
        roughness: 0.86,
        metalness: 0.08,
      });
      this.accentMats.set(key, m);
    }
    return m;
  }

  createPiece(type: PieceType, material: THREE.Material, color: PieceColor = 'w'): THREE.Object3D {
    const group = new THREE.Group();
    const add: MeshAdder = (g, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
      const mesh = new THREE.Mesh(g, mat);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, ry, rz);
      mesh.scale.set(sx, sy, sz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    };

    const ringMat = this.baseRingMaterial(color);
    add(this.geom('base-metallic-ring', buildMetallicBaseRingGeometry), ringMat);

    if (color === 'b') {
      const hollow = this.hollowMaterial(material);
      add(this.geom('base-undead-collar', buildUndeadPlinthCollarGeometry), material);
      switch (type) {
        case 'p': this.buildBlackPawn(add, material, hollow); break;
        case 'r': this.buildBlackRook(add, material, hollow); break;
        case 'n': this.buildBlackKnight(add, material, hollow); break;
        case 'b': this.buildBlackBishop(add, material, hollow); break;
        case 'q': this.buildBlackQueen(add, material, hollow); break;
        case 'k': this.buildBlackKing(add, material, hollow); break;
      }
    } else {
      add(this.geom('base-royal-collar', buildRoyalPlinthCollarGeometry), material);
      switch (type) {
        case 'p': this.buildWhitePawn(add, material); break;
        case 'r': this.buildWhiteRook(add, material); break;
        case 'n': this.buildWhiteKnight(add, material); break;
        case 'b': this.buildWhiteBishop(add, material); break;
        case 'q': this.buildWhiteQueen(add, material); break;
        case 'k': this.buildWhiteKing(add, material); break;
      }
    }

    return group;
  }

  // ==================== CAMP BLANC : ROYAUME D'IVOIRE & OR ====================

  private buildWhitePawn(add: MeshAdder, mat: THREE.Material): void {
    const y0 = GOTHIC_PLINTH_TOP_Y;
    add(this.geom('wp-body', buildRoyalPawnBodyGeometry), mat, 0, y0, 0);
    add(this.sphere('wp-head', 0.145, 18, 14), mat, 0, y0 + 0.67, 0);
  }

  private buildWhiteRook(add: MeshAdder, mat: THREE.Material): void {
    const y0 = GOTHIC_PLINTH_TOP_Y;
    add(this.geom('wr-tower', buildRoyalCastleTowerGeometry), mat, 0, y0, 0);
  }

  private buildWhiteKnight(add: MeshAdder, mat: THREE.Material): void {
    const y0 = GOTHIC_PLINTH_TOP_Y;
    add(this.geom('wn-horse', buildRoyalHorseBustGeometry), mat, 0, y0, 0);
  }

  /** Fou Blanc : Buste d'évêque barbu en chape ouvragée et haute mitre pointue. */
  private buildWhiteBishop(add: MeshAdder, mat: THREE.Material): void {
    const y0 = GOTHIC_PLINTH_TOP_Y;
    // Buste drapé et épaules cérémonielles
    add(this.geom('wb-robe', () => buildPleatedRobeGeometry(0.24, 0.17, 0.42, 12, 0.012, 0.90)), mat, 0, y0, 0);
    add(this.cyl('wb-shoulders', 0.19, 0.16, 0.18, 16), mat, 0, y0 + 0.46, 0, 0, 0, 0, 1.15, 1, 0.78);
    // Étole croisée sur la poitrine (-Z)
    add(this.rbox('wb-stole-l', 0.048, 0.34, 0.036, 0.01), mat, -0.055, y0 + 0.34, -0.14, 0, 0, -0.22);
    add(this.rbox('wb-stole-r', 0.048, 0.34, 0.036, 0.01), mat, 0.055, y0 + 0.34, -0.14, 0, 0, 0.22);
    // Tête noble & barbe sculptée
    add(this.sphere('wb-head', 0.105, 16, 14), mat, 0, y0 + 0.65, -0.01, 0, 0, 0, 0.94, 1.06, 0.96);
    add(this.geom('wb-beard', () => new THREE.ConeGeometry(0.072, 0.14, 10)), mat, 0, y0 + 0.56, -0.065, Math.PI, 0, 0);
    // Haute mitre épiscopale
    add(this.geom('wb-mitre', () => buildGothicMitreGeometry(0.125, 0.33)), mat, 0, y0 + 0.74, 0);
  }

  /** Dame Blanche : Buste royal féminin aux longs cheveux sculptés et haute couronne fleurdelisée. */
  private buildWhiteQueen(add: MeshAdder, mat: THREE.Material): void {
    const y0 = GOTHIC_PLINTH_TOP_Y;
    // Corsage royal & épaules sculptées
    add(this.geom('wq-gown', () => buildPleatedRobeGeometry(0.245, 0.155, 0.48, 14, 0.012, 0.88)), mat, 0, y0, 0);
    add(this.cyl('wq-bust', 0.185, 0.145, 0.22, 16), mat, 0, y0 + 0.53, 0, 0, 0, 0, 1.16, 1, 0.78);
    // Collier royal
    add(this.geom('wq-collar', () => new THREE.TorusGeometry(0.115, 0.022, 10, 22)), mat, 0, y0 + 0.63, -0.01, Math.PI / 2);
    // Visage royal & longues mèches encadrant les épaules
    add(this.sphere('wq-head', 0.106, 16, 14), mat, 0, y0 + 0.75, -0.01, 0, 0, 0, 0.92, 1.06, 0.95);
    add(this.cyl('wq-hair-l', 0.044, 0.055, 0.28, 10), mat, -0.105, y0 + 0.67, 0.02, 0.12, 0, 0.14);
    add(this.cyl('wq-hair-r', 0.044, 0.055, 0.28, 10), mat, 0.105, y0 + 0.67, 0.02, 0.12, 0, -0.14);
    add(this.cyl('wq-hair-back', 0.095, 0.118, 0.30, 12), mat, 0, y0 + 0.66, 0.06, 0.12);
    // Couronne royale fleurdelisée
    add(this.geom('wq-crown', () => buildRoyalFleurCrownGeometry(0.118, 0.30, 6)), mat, 0, y0 + 0.84, 0);
  }

  /** Roi Blanc : Buste royal barbu imposant à manteau sculpté et haute couronne impériale. */
  private buildWhiteKing(add: MeshAdder, mat: THREE.Material): void {
    const y0 = GOTHIC_PLINTH_TOP_Y;
    // Buste large & manteau royal
    add(this.geom('wk-robe', () => buildPleatedRobeGeometry(0.265, 0.185, 0.54, 14, 0.014, 0.88)), mat, 0, y0, 0);
    add(this.cyl('wk-chest', 0.225, 0.18, 0.26, 16), mat, 0, y0 + 0.59, 0, 0, 0, 0, 1.22, 1, 0.80);
    // Épaulières royales & médaillon pectoral
    add(this.sphere('wk-pauldron', 0.095, 12, 10), mat, -0.22, y0 + 0.64, 0, 0, 0, 0, 1.0, 0.85, 0.92);
    add(this.sphere('wk-pauldron', 0.095, 12, 10), mat, 0.22, y0 + 0.64, 0, 0, 0, 0, 1.0, 0.85, 0.92);
    add(this.rbox('wk-emblem', 0.075, 0.16, 0.04, 0.01), mat, 0, y0 + 0.56, -0.17);
    // Tête royale, longue chevelure et barbe majestueuse
    add(this.sphere('wk-head', 0.116, 16, 14), mat, 0, y0 + 0.84, -0.01, 0, 0, 0, 0.95, 1.08, 0.98);
    add(this.geom('wk-beard', () => new THREE.ConeGeometry(0.088, 0.18, 12)), mat, 0, y0 + 0.72, -0.075, Math.PI, 0, 0);
    add(this.cyl('wk-hair-l', 0.052, 0.062, 0.30, 10), mat, -0.118, y0 + 0.76, 0.02, 0.10, 0, 0.12);
    add(this.cyl('wk-hair-r', 0.052, 0.062, 0.30, 10), mat, 0.118, y0 + 0.76, 0.02, 0.10, 0, -0.12);
    add(this.cyl('wk-hair-back', 0.108, 0.132, 0.32, 12), mat, 0, y0 + 0.75, 0.065, 0.10);
    // Plus haute couronne fleurdelisée du jeu
    add(this.geom('wk-crown', () => buildRoyalFleurCrownGeometry(0.132, 0.36, 8)), mat, 0, y0 + 0.94, 0);
  }

  // ==================== CAMP NOIR : LÉGION MORT-VIVANTE ====================

  /** Crâne squelettique réutilisable (Fou, Dame, Roi Noirs) avec orbites & cavité nasale sombres. */
  private addSkullHead(
    add: MeshAdder,
    mat: THREE.Material,
    hollow: THREE.Material,
    y: number,
    scale = 1,
  ): void {
    // Boîte crânienne + pommettes saillantes
    add(this.sphere('skull-cranium', 0.104, 16, 14), mat, 0, y + 0.02 * scale, 0, 0, 0, 0, 0.94 * scale, 1.02 * scale, 0.98 * scale);
    add(this.rbox('skull-jaw', 0.112, 0.078, 0.105, 0.018), mat, 0, y - 0.062 * scale, -0.025 * scale, 0, 0, 0, scale, scale, scale);
    // Orbites sombres enfoncées (-Z)
    add(this.sphere('skull-eye', 0.028, 10, 8), hollow, -0.038 * scale, y + 0.008 * scale, -0.088 * scale, 0, 0, 0, scale, 0.92 * scale, 0.65 * scale);
    add(this.sphere('skull-eye', 0.028, 10, 8), hollow, 0.038 * scale, y + 0.008 * scale, -0.088 * scale, 0, 0, 0, scale, 0.92 * scale, 0.65 * scale);
    // Cavité nasale & rictus dentaire sombre
    add(this.geom('skull-nose', () => new THREE.ConeGeometry(0.016, 0.034, 4)), hollow, 0, y - 0.022 * scale, -0.095 * scale, 0, 0, 0, scale, scale, scale);
    add(this.rbox('skull-grin', 0.078, 0.022, 0.024, 0.004), hollow, 0, y - 0.066 * scale, -0.076 * scale, 0, 0, 0, scale, scale, scale);
  }

  private buildBlackPawn(add: MeshAdder, mat: THREE.Material, hollow: THREE.Material): void {
    const y0 = GOTHIC_PLINTH_TOP_Y;
    add(this.geom('bp-body', buildUndeadPawnBodyGeometry), mat, 0, y0, 0);
    add(this.sphere('bp-head', 0.142, 16, 14), mat, 0, y0 + 0.67, 0);
    // Entaille de combat sombre sur le sommet de la tête (détail visible photo 1)
    add(this.rbox('bp-notch', 0.048, 0.026, 0.072, 0.006), hollow, 0.015, y0 + 0.79, -0.035, 0.35, 0.25, 0);
  }

  private buildBlackRook(add: MeshAdder, mat: THREE.Material, hollow: THREE.Material): void {
    const y0 = GOTHIC_PLINTH_TOP_Y;
    add(this.geom('br-tower', buildRuinedUndeadTowerGeometry), mat, 0, y0, 0);
    // Meurtrières sombres sur les 4 faces
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      add(
        this.rbox('br-slit', 0.034, 0.15, 0.032, 0.005),
        hollow,
        Math.sin(a) * 0.214,
        y0 + 0.48,
        Math.cos(a) * 0.214,
        0,
        a,
        0,
      );
    }
  }

  private buildBlackKnight(add: MeshAdder, mat: THREE.Material, hollow: THREE.Material): void {
    const y0 = GOTHIC_PLINTH_TOP_Y;
    add(this.geom('bn-steed', buildUndeadSteedBustGeometry), mat, 0, y0, 0);
    // Orbites sombres du destrier squelettique
    add(this.sphere('bn-eye', 0.024, 8, 8), hollow, -0.056, y0 + 0.73, -0.105);
    add(this.sphere('bn-eye', 0.024, 8, 8), hollow, 0.056, y0 + 0.73, -0.105);
  }

  /** Fou Noir : Buste d'évêque squelette en chasuble lacérée et haute mitre gothique. */
  private buildBlackBishop(add: MeshAdder, mat: THREE.Material, hollow: THREE.Material): void {
    const y0 = GOTHIC_PLINTH_TOP_Y;
    add(this.geom('bb-robe', () => buildPleatedRobeGeometry(0.24, 0.165, 0.42, 10, 0.016, 0.90)), mat, 0, y0, 0);
    add(this.cyl('bb-shoulders', 0.195, 0.155, 0.18, 14), mat, 0, y0 + 0.46, 0, 0, 0, 0, 1.18, 1, 0.78);
    // Creux pectoral / côtes sombres
    add(this.rbox('bb-chest-hollow', 0.085, 0.16, 0.034, 0.008), hollow, 0, y0 + 0.42, -0.145);
    this.addSkullHead(add, mat, hollow, y0 + 0.65, 1.0);
    add(this.geom('bb-mitre', () => buildGothicMitreGeometry(0.128, 0.34)), mat, 0, y0 + 0.74, 0);
  }

  /** Dame Noire : Buste de reine squelette au suaire déchiqueté et haute couronne d'épines. */
  private buildBlackQueen(add: MeshAdder, mat: THREE.Material, hollow: THREE.Material): void {
    const y0 = GOTHIC_PLINTH_TOP_Y;
    add(this.geom('bq-robe', () => buildPleatedRobeGeometry(0.245, 0.15, 0.48, 12, 0.015, 0.88)), mat, 0, y0, 0);
    add(this.cyl('bq-bust', 0.19, 0.145, 0.22, 14), mat, 0, y0 + 0.53, 0, 0, 0, 0, 1.18, 1, 0.76);
    // Clavicules osseuses & creux thoracique
    add(this.rbox('bq-rib', 0.18, 0.028, 0.04, 0.008), mat, 0, y0 + 0.59, -0.135);
    add(this.rbox('bq-rib-hollow', 0.11, 0.11, 0.032, 0.008), hollow, 0, y0 + 0.50, -0.138);
    // Suaire / longs cheveux déchiquetés
    add(this.cyl('bq-shroud-l', 0.044, 0.058, 0.30, 8), mat, -0.108, y0 + 0.67, 0.02, 0.12, 0, 0.14);
    add(this.cyl('bq-shroud-r', 0.044, 0.058, 0.30, 8), mat, 0.108, y0 + 0.67, 0.02, 0.12, 0, -0.14);
    add(this.cyl('bq-shroud-back', 0.098, 0.124, 0.32, 10), mat, 0, y0 + 0.66, 0.06, 0.12);
    this.addSkullHead(add, mat, hollow, y0 + 0.75, 1.02);
    add(this.geom('bq-crown', () => buildLichJaggedCrownGeometry(0.122, 0.32, 7)), mat, 0, y0 + 0.85, 0);
  }

  /** Roi Noir : Buste de Roi Liche squelette aux épaules massives et très haute couronne d'épines. */
  private buildBlackKing(add: MeshAdder, mat: THREE.Material, hollow: THREE.Material): void {
    const y0 = GOTHIC_PLINTH_TOP_Y;
    add(this.geom('bk-robe', () => buildPleatedRobeGeometry(0.265, 0.18, 0.54, 12, 0.016, 0.88)), mat, 0, y0, 0);
    add(this.cyl('bk-chest', 0.23, 0.18, 0.26, 14), mat, 0, y0 + 0.59, 0, 0, 0, 0, 1.24, 1, 0.80);
    // Épaules osseuses saillantes & cage thoracique en relief
    add(this.sphere('bk-pauldron', 0.098, 10, 8), mat, -0.225, y0 + 0.65, 0, 0, 0, 0, 1.02, 0.88, 0.92);
    add(this.sphere('bk-pauldron', 0.098, 10, 8), mat, 0.225, y0 + 0.65, 0, 0, 0, 0, 1.02, 0.88, 0.92);
    add(this.rbox('bk-rib-hollow', 0.13, 0.15, 0.036, 0.008), hollow, 0, y0 + 0.56, -0.165);
    add(this.rbox('bk-sternum', 0.034, 0.17, 0.044, 0.008), mat, 0, y0 + 0.56, -0.172);
    // Long suaire sombre encadrant le crâne du Roi Liche
    add(this.cyl('bk-shroud-l', 0.054, 0.066, 0.32, 8), mat, -0.122, y0 + 0.76, 0.02, 0.10, 0, 0.12);
    add(this.cyl('bk-shroud-r', 0.054, 0.066, 0.32, 8), mat, 0.122, y0 + 0.76, 0.02, 0.10, 0, -0.12);
    add(this.cyl('bk-shroud-back', 0.11, 0.135, 0.34, 10), mat, 0, y0 + 0.75, 0.065, 0.10);
    this.addSkullHead(add, mat, hollow, y0 + 0.84, 1.10);
    // Plus haute couronne d'épines du jeu
    add(this.geom('bk-crown', () => buildLichJaggedCrownGeometry(0.135, 0.38, 8)), mat, 0, y0 + 0.95, 0);
  }

  dispose(): void {
    for (const g of this.geoms.values()) g.dispose();
    this.geoms.clear();
    for (const m of this.accentMats.values()) m.dispose();
    this.accentMats.clear();
  }
}
