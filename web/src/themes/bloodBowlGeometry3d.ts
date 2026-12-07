import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { PieceType } from '@rcg/shared';
import type { PieceSetProvider } from './stauntonGeometry3d';
import { buildLoftedGeometry, buildPleatedRobeGeometry, type LoftSample } from './greekSculptPrimitives';
import {
  BB_BASE_TOP_Y,
  BB_BOSS_BASE_TOP_Y,
  buildBloodBowlBaseGeometry,
  buildBossBannerGeometry,
  buildCurvedHornGeometry,
  buildOgreGutplateGeometry,
  buildSpikedBallGeometry,
  buildSpikedPauldronGeometry,
  buildTrophyCupGeometry,
} from './bloodBowlSculptPrimitives';

type MeshAdder = (
  geom: THREE.BufferGeometry,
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
 * Fournisseur 3D procédural de pièces style Blood Bowl — famille Orques & Ogres :
 * - Pion : Gobelin / Lineman Orque en charge avec ballon à pointes
 * - Tour : Blocker Orque Noir massif aux épaulières blindées XXL
 * - Cavalier : Blitzer Orque chevauchant un Sanglier de Guerre blindé
 * - Fou : Chaman / Passeur Orque à coiffe cornue haute & bâton-totem Waaagh
 * - Dame : Star Player Ogre / Troll massif à plaque ventrale (gutplate)
 * - Roi : Big Boss Orque / Tyran Ogre couronné au trophée Blood Bowl & étendard dorsal
 */
export class ProceduralBloodBowlProvider implements PieceSetProvider {
  readonly id = 'procedural-bloodbowl';
  readonly name = 'Blood Bowl (Orques & Ogres)';
  readonly usesOwnMaterials = false;
  private geoms = new Map<string, THREE.BufferGeometry>();

  private geom(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
    let g = this.geoms.get(key);
    if (!g) {
      g = make();
      this.geoms.set(key, g);
    }
    return g;
  }

  private loft(key: string, samples: readonly LoftSample[], radial = 12): THREE.BufferGeometry {
    return this.geom(key, () => buildLoftedGeometry(samples, radial, true));
  }

  private sphere(key: string, r: number, wSeg = 16, hSeg = 12): THREE.BufferGeometry {
    return this.geom(key, () => new THREE.SphereGeometry(r, wSeg, hSeg));
  }

  private cyl(key: string, rt: number, rb: number, h: number, seg = 14): THREE.BufferGeometry {
    return this.geom(key, () => new THREE.CylinderGeometry(rt, rb, h, seg));
  }

  private rbox(key: string, w: number, h: number, d: number, rad = 0.014): THREE.BufferGeometry {
    return this.geom(key, () => new RoundedBoxGeometry(w, h, d, 2, rad));
  }

  createPiece(type: PieceType, material: THREE.Material): THREE.Object3D {
    const group = new THREE.Group();
    const add: MeshAdder = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
      const mesh = new THREE.Mesh(g, material);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, ry, rz);
      mesh.scale.set(sx, sy, sz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    };

    if (type === 'k') {
      add(this.geom('bb-base-boss', () => buildBloodBowlBaseGeometry(true)));
    } else {
      add(this.geom('bb-base-std', () => buildBloodBowlBaseGeometry(false)));
    }

    switch (type) {
      case 'p':
        this.buildPawnLineman(add);
        break;
      case 'r':
        this.buildRookBlackOrc(add);
        break;
      case 'n':
        this.buildKnightBoarRider(add);
        break;
      case 'b':
        this.buildBishopShaman(add);
        break;
      case 'q':
        this.buildQueenOgre(add);
        break;
      case 'k':
        this.buildKingWarboss(add);
        break;
    }

    return group;
  }

  /** Pion : Gobelin / Lineman Orque trapu en charge, épaulières à pointes et ballon sous le bras. */
  private buildPawnLineman(add: MeshAdder): void {
    const y0 = BB_BASE_TOP_Y;

    // Jambes arquées massives en course
    add(this.loft('bb-p-leg-l', [
      { x: -0.08, y: y0, z: -0.09, rx: 0.048, rz: 0.068 },
      { x: -0.095, y: y0 + 0.11, z: -0.065, rx: 0.046, rz: 0.048 },
      { x: -0.072, y: y0 + 0.22, z: -0.01, rx: 0.058, rz: 0.058 },
    ]));
    add(this.loft('bb-p-leg-r', [
      { x: 0.085, y: y0, z: 0.10, rx: 0.048, rz: 0.068 },
      { x: 0.092, y: y0 + 0.11, z: 0.06, rx: 0.045, rz: 0.046 },
      { x: 0.07, y: y0 + 0.22, z: 0.01, rx: 0.056, rz: 0.058 },
    ]));

    // Torse trapu et voûté vers l'avant
    add(this.loft('bb-p-torso', [
      { x: 0, y: y0 + 0.20, z: 0, rx: 0.115, rz: 0.095 },
      { x: 0, y: y0 + 0.34, z: -0.025, rx: 0.135, rz: 0.11 },
      { x: 0, y: y0 + 0.45, z: -0.05, rx: 0.125, rz: 0.10 },
    ], 14));

    // Épaulières Blood Bowl à pointes
    add(this.geom('bb-p-pauld-l', () => buildSpikedPauldronGeometry(-1, 0.088, 0.072, 3)), -0.14, y0 + 0.43, -0.04);
    add(this.geom('bb-p-pauld-r', () => buildSpikedPauldronGeometry(1, 0.088, 0.072, 3)), 0.14, y0 + 0.43, -0.04);

    // Tête d'Orque casquée basse entre les épaules + mâchoire & crocs + petites cornes
    add(this.sphere('bb-p-head', 0.082, 14, 12), 0, y0 + 0.50, -0.105, 0, 0, 0, 1.04, 0.96, 1.05);
    add(this.rbox('bb-p-jaw', 0.105, 0.048, 0.075, 0.014), 0, y0 + 0.455, -0.145);
    const tusk = this.geom('bb-p-tusk', () => new THREE.ConeGeometry(0.013, 0.045, 6));
    add(tusk, -0.036, y0 + 0.485, -0.175, -0.35, 0, 0.18);
    add(tusk, 0.036, y0 + 0.485, -0.175, -0.35, 0, -0.18);
    add(this.geom('bb-p-horn-l', () => buildCurvedHornGeometry(-1, 0.085, 0.018, 0.025)), -0.068, y0 + 0.54, -0.10);
    add(this.geom('bb-p-horn-r', () => buildCurvedHornGeometry(1, 0.085, 0.018, 0.025)), 0.068, y0 + 0.54, -0.10);

    // Bras gauche tendu en rafiot / blocage + poing ganté
    add(this.loft('bb-p-arm-l', [
      { x: -0.14, y: y0 + 0.40, z: -0.04, rx: 0.042, rz: 0.042 },
      { x: -0.18, y: y0 + 0.34, z: -0.11, rx: 0.038, rz: 0.038 },
      { x: -0.15, y: y0 + 0.37, z: -0.20, rx: 0.046, rz: 0.046 },
    ]));

    // Bras droit serrant le ballon Blood Bowl à pointes
    add(this.loft('bb-p-arm-r', [
      { x: 0.14, y: y0 + 0.40, z: -0.04, rx: 0.042, rz: 0.042 },
      { x: 0.175, y: y0 + 0.31, z: -0.075, rx: 0.038, rz: 0.038 },
      { x: 0.125, y: y0 + 0.32, z: -0.155, rx: 0.042, rz: 0.042 },
    ]));
    add(this.geom('bb-ball', () => buildSpikedBallGeometry(0.16, 0.056)), 0.145, y0 + 0.355, -0.145, 0.2, 0.35, 0.1);
  }

  /** Tour : Blocker Orque Noir massif — mur d'acier large, épaulières XXL et poings de blocage. */
  private buildRookBlackOrc(add: MeshAdder): void {
    const y0 = BB_BASE_TOP_Y;

    // Jambes blindées ultra-larges en appui solide
    for (const side of [-1, 1] as const) {
      add(this.loft(`bb-r-leg-${side}`, [
        { x: side * 0.105, y: y0, z: 0, rx: 0.062, rz: 0.078 },
        { x: side * 0.11, y: y0 + 0.16, z: 0, rx: 0.062, rz: 0.065 },
        { x: side * 0.095, y: y0 + 0.30, z: 0, rx: 0.072, rz: 0.072 },
      ]));
    }

    // Torse cubique/massif de Blocker + plaque ventrale
    add(this.loft('bb-r-torso', [
      { x: 0, y: y0 + 0.27, z: 0, rx: 0.155, rz: 0.125 },
      { x: 0, y: y0 + 0.44, z: -0.01, rx: 0.178, rz: 0.142 },
      { x: 0, y: y0 + 0.60, z: -0.015, rx: 0.185, rz: 0.135 },
      { x: 0, y: y0 + 0.66, z: -0.01, rx: 0.12, rz: 0.105 },
    ], 16));
    add(this.geom('bb-r-gutplate', () => buildOgreGutplateGeometry(0.125)), 0, y0 + 0.41, -0.125);

    // Épaulières blindées XXL (silhouette carrée de Tour)
    add(this.geom('bb-r-pauld-l', () => buildSpikedPauldronGeometry(-1, 0.125, 0.095, 4)), -0.20, y0 + 0.60, -0.01);
    add(this.geom('bb-r-pauld-r', () => buildSpikedPauldronGeometry(1, 0.125, 0.095, 4)), 0.20, y0 + 0.60, -0.01);

    // Heaume de fer à grille frontale & cornes trapues
    add(this.cyl('bb-r-helm', 0.095, 0.105, 0.175, 14), 0, y0 + 0.725, -0.035);
    add(this.rbox('bb-r-jawguard', 0.145, 0.075, 0.095, 0.016), 0, y0 + 0.67, -0.095);
    add(this.geom('bb-r-horn-l', () => buildCurvedHornGeometry(-1, 0.115, 0.025, 0.04)), -0.09, y0 + 0.76, -0.035);
    add(this.geom('bb-r-horn-r', () => buildCurvedHornGeometry(1, 0.115, 0.025, 0.04)), 0.09, y0 + 0.76, -0.035);

    // Bras & gros gantelets cloutés croisés en garde de blocage
    for (const side of [-1, 1] as const) {
      add(this.loft(`bb-r-arm-${side}`, [
        { x: side * 0.195, y: y0 + 0.54, z: -0.01, rx: 0.056, rz: 0.056 },
        { x: side * 0.225, y: y0 + 0.41, z: -0.075, rx: 0.052, rz: 0.052 },
        { x: side * 0.12, y: y0 + 0.46, z: -0.185, rx: 0.062, rz: 0.062 },
      ]));
      // Pointe de poing américain
      add(this.geom('bb-r-knuckle', () => new THREE.ConeGeometry(0.02, 0.055, 6)),
        side * 0.12, y0 + 0.46, -0.245, -Math.PI / 2, 0, 0);
    }
  }

  /** Cavalier : Blitzer Orque chevauchant un Sanglier de Guerre blindé en pleine charge. */
  private buildKnightBoarRider(add: MeshAdder): void {
    const y0 = BB_BASE_TOP_Y;

    // Corps massif du Sanglier de Guerre orienté vers -Z
    add(this.loft('bb-n-boar-body', [
      { x: 0, y: y0 + 0.27, z: 0.20, rx: 0.095, rz: 0.09 },
      { x: 0, y: y0 + 0.30, z: 0.08, rx: 0.135, rz: 0.125 },
      { x: 0, y: y0 + 0.32, z: -0.06, rx: 0.145, rz: 0.135 },
      { x: 0, y: y0 + 0.30, z: -0.19, rx: 0.115, rz: 0.115 },
      { x: 0, y: y0 + 0.24, z: -0.295, rx: 0.055, rz: 0.058 },
    ], 14));

    // Crête dorsale hérissée du sanglier + défenses recourbées
    add(this.rbox('bb-n-boar-mohawk', 0.036, 0.075, 0.30, 0.01), 0, y0 + 0.42, -0.04);
    add(this.geom('bb-n-tusk-l', () => buildCurvedHornGeometry(-1, 0.11, 0.02, 0.045)), -0.055, y0 + 0.23, -0.265);
    add(this.geom('bb-n-tusk-r', () => buildCurvedHornGeometry(1, 0.11, 0.02, 0.045)), 0.055, y0 + 0.23, -0.265);

    // 4 pattes robustes du sanglier en charge
    for (const side of [-1, 1] as const) {
      add(this.loft(`bb-n-bleg-b-${side}`, [
        { x: side * 0.085, y: y0, z: 0.16, rx: 0.036, rz: 0.042 },
        { x: side * 0.095, y: y0 + 0.13, z: 0.14, rx: 0.042, rz: 0.046 },
        { x: side * 0.09, y: y0 + 0.26, z: 0.11, rx: 0.054, rz: 0.058 },
      ]));
      add(this.loft(`bb-n-bleg-f-${side}`, [
        { x: side * 0.088, y: y0, z: -0.18, rx: 0.036, rz: 0.042 },
        { x: side * 0.096, y: y0 + 0.13, z: -0.15, rx: 0.044, rz: 0.046 },
        { x: side * 0.092, y: y0 + 0.26, z: -0.12, rx: 0.055, rz: 0.058 },
      ]));
    }

    // Cavalier Blitzer Orque en selle
    add(this.loft('bb-n-rider-torso', [
      { x: 0, y: y0 + 0.40, z: 0.02, rx: 0.105, rz: 0.095 },
      { x: 0, y: y0 + 0.56, z: -0.02, rx: 0.128, rz: 0.105 },
      { x: 0, y: y0 + 0.68, z: -0.05, rx: 0.118, rz: 0.095 },
    ], 14));

    add(this.geom('bb-n-pauld-l', () => buildSpikedPauldronGeometry(-1, 0.092, 0.075, 3)), -0.14, y0 + 0.66, -0.04);
    add(this.geom('bb-n-pauld-r', () => buildSpikedPauldronGeometry(1, 0.092, 0.075, 3)), 0.14, y0 + 0.66, -0.04);

    // Tête casquée cornue du Blitzer
    add(this.sphere('bb-n-head', 0.078, 14, 12), 0, y0 + 0.76, -0.07, 0, 0, 0, 1.02, 1.0, 1.04);
    add(this.geom('bb-n-horn-l', () => buildCurvedHornGeometry(-1, 0.11, 0.02, 0.035)), -0.068, y0 + 0.80, -0.065);
    add(this.geom('bb-n-horn-r', () => buildCurvedHornGeometry(1, 0.11, 0.02, 0.035)), 0.068, y0 + 0.80, -0.065);

    // Bras gauche tenant le harnais + bras droit levé brandissant un ballon à pointes
    add(this.loft('bb-n-arm-l', [
      { x: -0.14, y: y0 + 0.63, z: -0.04, rx: 0.04, rz: 0.04 },
      { x: -0.16, y: y0 + 0.52, z: -0.12, rx: 0.036, rz: 0.036 },
      { x: -0.09, y: y0 + 0.45, z: -0.18, rx: 0.038, rz: 0.038 },
    ]));
    add(this.loft('bb-n-arm-r', [
      { x: 0.14, y: y0 + 0.63, z: -0.04, rx: 0.04, rz: 0.04 },
      { x: 0.18, y: y0 + 0.76, z: -0.06, rx: 0.038, rz: 0.038 },
      { x: 0.15, y: y0 + 0.90, z: -0.09, rx: 0.044, rz: 0.044 },
    ]));
    add(this.geom('bb-ball', () => buildSpikedBallGeometry(0.16, 0.056)), 0.14, y0 + 0.96, -0.09, 0.4, 0.2, 0.3);
  }

  /** Fou : Chaman / Passeur Orque à haute coiffe cornue, bâton-totem Waaagh et ballon. */
  private buildBishopShaman(add: MeshAdder): void {
    const y0 = BB_BASE_TOP_Y;

    // Jambes + pagne de guerre plissé
    for (const side of [-1, 1] as const) {
      add(this.loft(`bb-b-leg-${side}`, [
        { x: side * 0.075, y: y0, z: 0, rx: 0.046, rz: 0.06 },
        { x: side * 0.075, y: y0 + 0.16, z: 0, rx: 0.044, rz: 0.048 },
        { x: side * 0.065, y: y0 + 0.30, z: 0, rx: 0.056, rz: 0.058 },
      ]));
    }
    add(this.geom('bb-b-kilt', () => buildPleatedRobeGeometry(0.145, 0.105, 0.22, 10, 0.015, 0.92)), 0, y0 + 0.22, 0);

    // Torse & épaulières pointues
    add(this.loft('bb-b-torso', [
      { x: 0, y: y0 + 0.42, z: 0, rx: 0.105, rz: 0.09 },
      { x: 0, y: y0 + 0.56, z: -0.01, rx: 0.128, rz: 0.105 },
      { x: 0, y: y0 + 0.68, z: -0.015, rx: 0.12, rz: 0.095 },
    ], 14));
    add(this.geom('bb-b-pauld-l', () => buildSpikedPauldronGeometry(-1, 0.095, 0.08, 3)), -0.145, y0 + 0.66, -0.01);
    add(this.geom('bb-b-pauld-r', () => buildSpikedPauldronGeometry(1, 0.095, 0.08, 3)), 0.145, y0 + 0.66, -0.01);

    // Tête + haute coiffe chamanique / mitre cornue (silhouette de Fou)
    add(this.sphere('bb-b-head', 0.076, 14, 12), 0, y0 + 0.77, -0.015);
    add(this.geom('bb-b-hood', () => new THREE.ConeGeometry(0.092, 0.24, 10)), 0, y0 + 0.93, -0.005);
    add(this.geom('bb-b-horn-l', () => buildCurvedHornGeometry(-1, 0.12, 0.02, 0.03)), -0.07, y0 + 0.85, -0.01);
    add(this.geom('bb-b-horn-r', () => buildCurvedHornGeometry(1, 0.12, 0.02, 0.03)), 0.07, y0 + 0.85, -0.01);

    // Bras droit + bâton-totem Waaagh surmonté d'un anneau-crâne
    add(this.loft('bb-b-arm-r', [
      { x: 0.145, y: y0 + 0.64, z: -0.01, rx: 0.04, rz: 0.04 },
      { x: 0.185, y: y0 + 0.54, z: -0.04, rx: 0.036, rz: 0.036 },
      { x: 0.18, y: y0 + 0.64, z: -0.075, rx: 0.038, rz: 0.038 },
    ]));
    add(this.cyl('bb-b-staff', 0.016, 0.018, 0.90, 10), 0.185, y0 + 0.45, -0.08);
    add(this.geom('bb-b-totem-ring', () => new THREE.TorusGeometry(0.062, 0.014, 8, 18)), 0.185, y0 + 0.96, -0.08);
    add(this.sphere('bb-b-totem-skull', 0.038, 12, 10), 0.185, y0 + 0.96, -0.08);

    // Bras gauche armant une passe de ballon Blood Bowl
    add(this.loft('bb-b-arm-l', [
      { x: -0.145, y: y0 + 0.64, z: -0.01, rx: 0.04, rz: 0.04 },
      { x: -0.195, y: y0 + 0.70, z: 0.02, rx: 0.036, rz: 0.036 },
      { x: -0.17, y: y0 + 0.80, z: -0.02, rx: 0.04, rz: 0.04 },
    ]));
    add(this.geom('bb-ball', () => buildSpikedBallGeometry(0.16, 0.056)), -0.165, y0 + 0.86, -0.02, 0.3, -0.4, 0.2);
  }

  /** Dame : Star Player Ogre / Troll massif à plaque ventrale géante et poing brandi. */
  private buildQueenOgre(add: MeshAdder): void {
    const y0 = BB_BASE_TOP_Y;

    // Jambes colossales d'Ogre
    for (const side of [-1, 1] as const) {
      add(this.loft(`bb-q-leg-${side}`, [
        { x: side * 0.105, y: y0, z: 0, rx: 0.064, rz: 0.08 },
        { x: side * 0.11, y: y0 + 0.19, z: 0, rx: 0.066, rz: 0.068 },
        { x: side * 0.098, y: y0 + 0.36, z: 0, rx: 0.078, rz: 0.078 },
      ]));
    }

    // Ventre et torse monumentaux d'Ogre + Gutplate emblématique
    add(this.loft('bb-q-torso', [
      { x: 0, y: y0 + 0.33, z: 0, rx: 0.165, rz: 0.145 },
      { x: 0, y: y0 + 0.52, z: -0.02, rx: 0.195, rz: 0.17 },
      { x: 0, y: y0 + 0.72, z: -0.015, rx: 0.19, rz: 0.145 },
      { x: 0, y: y0 + 0.82, z: -0.01, rx: 0.13, rz: 0.11 },
    ], 16));
    add(this.geom('bb-q-gutplate', () => buildOgreGutplateGeometry(0.155)), 0, y0 + 0.49, -0.155);

    // Épaulières colossales à 4 pointes
    add(this.geom('bb-q-pauld-l', () => buildSpikedPauldronGeometry(-1, 0.132, 0.105, 4)), -0.21, y0 + 0.74, -0.01);
    add(this.geom('bb-q-pauld-r', () => buildSpikedPauldronGeometry(1, 0.132, 0.105, 4)), 0.21, y0 + 0.74, -0.01);

    // Tête rugissante d'Ogre + plaque de mâchoire + grandes cornes
    add(this.sphere('bb-q-head', 0.095, 16, 12), 0, y0 + 0.90, -0.035, 0, 0, 0, 1.05, 1.02, 1.05);
    add(this.rbox('bb-q-jaw', 0.135, 0.062, 0.088, 0.016), 0, y0 + 0.84, -0.095);
    add(this.geom('bb-q-horn-l', () => buildCurvedHornGeometry(-1, 0.145, 0.026, 0.04)), -0.082, y0 + 0.94, -0.03);
    add(this.geom('bb-q-horn-r', () => buildCurvedHornGeometry(1, 0.145, 0.026, 0.04)), 0.082, y0 + 0.94, -0.03);

    // Bras gauche massif en poing de fer
    add(this.loft('bb-q-arm-l', [
      { x: -0.205, y: y0 + 0.70, z: -0.01, rx: 0.06, rz: 0.06 },
      { x: -0.245, y: y0 + 0.52, z: -0.04, rx: 0.056, rz: 0.056 },
      { x: -0.20, y: y0 + 0.46, z: -0.14, rx: 0.068, rz: 0.068 },
    ]));

    // Bras droit levé brandissant un ballon Blood Bowl au-dessus de l'épaule
    add(this.loft('bb-q-arm-r', [
      { x: 0.205, y: y0 + 0.70, z: -0.01, rx: 0.06, rz: 0.06 },
      { x: 0.24, y: y0 + 0.88, z: -0.03, rx: 0.056, rz: 0.056 },
      { x: 0.19, y: y0 + 1.04, z: -0.05, rx: 0.062, rz: 0.062 },
    ]));
    add(this.geom('bb-ball', () => buildSpikedBallGeometry(0.16, 0.056)), 0.18, y0 + 1.11, -0.05, 0.25, 0.2, -0.2);
  }

  /** Roi : Big Boss Orque / Tyran Ogre couronné au trophée Blood Bowl et étendard dorsal. */
  private buildKingWarboss(add: MeshAdder): void {
    const y0 = BB_BOSS_BASE_TOP_Y;

    // Jambes blindées massives + pagne de guerre
    for (const side of [-1, 1] as const) {
      add(this.loft(`bb-k-leg-${side}`, [
        { x: side * 0.105, y: y0, z: 0, rx: 0.062, rz: 0.078 },
        { x: side * 0.108, y: y0 + 0.18, z: 0, rx: 0.062, rz: 0.064 },
        { x: side * 0.095, y: y0 + 0.35, z: 0, rx: 0.074, rz: 0.076 },
      ]));
    }
    add(this.geom('bb-k-skirt', () => buildPleatedRobeGeometry(0.165, 0.135, 0.22, 12, 0.016, 0.9)), 0, y0 + 0.24, 0);

    // Torse royal massif + Gutplate
    add(this.loft('bb-k-torso', [
      { x: 0, y: y0 + 0.34, z: 0, rx: 0.158, rz: 0.135 },
      { x: 0, y: y0 + 0.54, z: -0.01, rx: 0.188, rz: 0.155 },
      { x: 0, y: y0 + 0.72, z: -0.015, rx: 0.192, rz: 0.14 },
      { x: 0, y: y0 + 0.80, z: -0.01, rx: 0.125, rz: 0.108 },
    ], 16));
    add(this.geom('bb-k-gutplate', () => buildOgreGutplateGeometry(0.145)), 0, y0 + 0.49, -0.145);

    // Épaulières royales à 4 pointes
    add(this.geom('bb-k-pauld-l', () => buildSpikedPauldronGeometry(-1, 0.135, 0.11, 4)), -0.21, y0 + 0.73, -0.01);
    add(this.geom('bb-k-pauld-r', () => buildSpikedPauldronGeometry(1, 0.135, 0.11, 4)), 0.21, y0 + 0.73, -0.01);

    // Étendard dorsal de Big Boss (silhouette la plus haute du terrain)
    add(this.geom('bb-k-banner', buildBossBannerGeometry), 0, y0 + 0.76, 0.115);

    // Tête de Warboss + couronne de fer dentelée + grandes cornes de taureau
    add(this.sphere('bb-k-head', 0.092, 16, 12), 0, y0 + 0.89, -0.03, 0, 0, 0, 1.04, 1.04, 1.04);
    add(this.rbox('bb-k-jaw', 0.135, 0.058, 0.088, 0.015), 0, y0 + 0.835, -0.09);
    add(this.cyl('bb-k-crown-band', 0.094, 0.088, 0.055, 18), 0, y0 + 0.97, -0.03);
    const spike = this.geom('bb-k-crown-spike', () => new THREE.ConeGeometry(0.022, 0.105, 6));
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6;
      add(spike, Math.cos(a) * 0.082, y0 + 1.04, -0.03 + Math.sin(a) * 0.082,
        Math.sin(a) * 0.15, 0, -Math.cos(a) * 0.15);
    }
    add(this.geom('bb-k-horn-l', () => buildCurvedHornGeometry(-1, 0.16, 0.028, 0.045)), -0.085, y0 + 0.94, -0.03);
    add(this.geom('bb-k-horn-r', () => buildCurvedHornGeometry(1, 0.16, 0.028, 0.045)), 0.085, y0 + 0.94, -0.03);

    // Bras gauche massif + gantelet de guerre
    add(this.loft('bb-k-arm-l', [
      { x: -0.205, y: y0 + 0.68, z: -0.01, rx: 0.058, rz: 0.058 },
      { x: -0.24, y: y0 + 0.50, z: -0.03, rx: 0.054, rz: 0.054 },
      { x: -0.185, y: y0 + 0.44, z: -0.135, rx: 0.066, rz: 0.066 },
    ]));

    // Bras droit levant le Trophée Blood Bowl
    add(this.loft('bb-k-arm-r', [
      { x: 0.205, y: y0 + 0.68, z: -0.01, rx: 0.058, rz: 0.058 },
      { x: 0.24, y: y0 + 0.58, z: -0.075, rx: 0.054, rz: 0.054 },
      { x: 0.215, y: y0 + 0.72, z: -0.145, rx: 0.056, rz: 0.056 },
    ]));
    add(this.geom('bb-k-trophy', buildTrophyCupGeometry), 0.215, y0 + 0.76, -0.145);
  }

  dispose(): void {
    for (const g of this.geoms.values()) g.dispose();
    this.geoms.clear();
  }
}
