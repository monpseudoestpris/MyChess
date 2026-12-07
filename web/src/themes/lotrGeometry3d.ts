import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { PieceColor, PieceType } from '@rcg/shared';
import type { PieceSetProvider } from './stauntonGeometry3d';
import {
  buildGreekShieldGeometry,
  buildLoftedGeometry,
  buildPleatedRobeGeometry,
  type LoftSample,
} from './greekSculptPrimitives';
import { buildRomanPaludamentumGeometry } from './romanSculptPrimitives';
import {
  LOTR_BASE_TOP_Y,
  buildDarkSpireTowerGeometry,
  buildDoubleBattleAxeGeometry,
  buildElvenBowGeometry,
  buildGondorBattlementBaseGeometry,
  buildGondorWingedCrownGeometry,
  buildMordorObsidianBaseGeometry,
  buildSauronSpikedHelmGeometry,
  buildWizardHatGeometry,
} from './lotrSculptPrimitives';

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
 * Fournisseur 3D asymétrique inspiré de la Terre du Milieu (12 sculptures distinctes) :
 * - Blancs (`w`, La Communauté) : Hobbit (Pion), Nain à la double hache (Tour), Elfe archer monté (Cavalier),
 *   Magicien au chapeau pointu (Fou), Reine Elfe (Dame), Roi du Gondor à la couronne ailée (Roi).
 * - Noirs (`b`, Mordor) : Uruk-hai (Pion), Tour Sombre à deux cornes (Tour), Nazgûl monté (Cavalier),
 *   Sorcier Noir au Palantír (Fou), Araignée Géante / Reine Sombre (Dame), Seigneur des Ténèbres (Roi).
 */
export class ProceduralLotrProvider implements PieceSetProvider {
  readonly id = 'procedural-lotr';
  readonly name = 'Terre du Milieu (sculpté)';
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

  private sphere(key: string, r: number, wSeg = 14, hSeg = 12): THREE.BufferGeometry {
    return this.geom(key, () => new THREE.SphereGeometry(r, wSeg, hSeg));
  }

  private cyl(key: string, rt: number, rb: number, h: number, seg = 14): THREE.BufferGeometry {
    return this.geom(key, () => new THREE.CylinderGeometry(rt, rb, h, seg));
  }

  private rbox(key: string, w: number, h: number, d: number, rad = 0.012): THREE.BufferGeometry {
    return this.geom(key, () => new RoundedBoxGeometry(w, h, d, 2, rad));
  }

  createPiece(type: PieceType, material: THREE.Material, color: PieceColor = 'w'): THREE.Object3D {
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

    if (color === 'b') {
      add(this.geom('base-mordor', buildMordorObsidianBaseGeometry));
      switch (type) {
        case 'p': this.buildBlackPawnUruk(add); break;
        case 'r': this.buildBlackRookDarkTower(add); break;
        case 'n': this.buildBlackKnightNazgul(add); break;
        case 'b': this.buildBlackBishopDarkWizard(add); break;
        case 'q': this.buildBlackQueenSpider(add); break;
        case 'k': this.buildBlackKingDarkLord(add); break;
      }
    } else {
      add(this.geom('base-gondor', buildGondorBattlementBaseGeometry));
      switch (type) {
        case 'p': this.buildWhitePawnHobbit(add); break;
        case 'r': this.buildWhiteRookDwarf(add); break;
        case 'n': this.buildWhiteKnightElfRider(add); break;
        case 'b': this.buildWhiteBishopWizard(add); break;
        case 'q': this.buildWhiteQueenElf(add); break;
        case 'k': this.buildWhiteKingGondor(add); break;
      }
    }

    return group;
  }

  // ==================== ARMÉE BLANCHE : LA COMMUNAUTÉ ====================

  /** Pion Blanc : Hobbit en cape de la Lorien & dague. */
  private buildWhitePawnHobbit(add: MeshAdder): void {
    const y0 = LOTR_BASE_TOP_Y;
    add(this.cyl('wp-leg', 0.038, 0.035, 0.22, 10), -0.052, y0 + 0.11, 0);
    add(this.cyl('wp-leg', 0.038, 0.035, 0.22, 10), 0.052, y0 + 0.11, 0);
    add(this.geom('wp-tunic', () => buildPleatedRobeGeometry(0.13, 0.105, 0.26, 10, 0.01, 0.88)), 0, y0 + 0.16, 0);
    add(this.cyl('wp-torso', 0.108, 0.098, 0.22, 14), 0, y0 + 0.44, 0, 0, 0, 0, 1.02, 1, 0.86);
    add(this.geom('wp-cloak', () => buildRomanPaludamentumGeometry(0.145, 0.21, 0.50)), 0, y0 + 0.54, 0.01);
    add(this.sphere('wp-head', 0.088, 14, 12), 0, y0 + 0.64, 0, 0, 0, 0, 0.98, 1.04, 1.0);
    // Cheveux bouclés de Hobbit
    add(this.sphere('wp-hair', 0.092, 12, 10), 0, y0 + 0.67, 0.015, 0, 0, 0, 1.02, 0.78, 1.04);
    // Bras repliés tenant l'Anneau / broche devant la poitrine
    add(this.cyl('wp-arm', 0.03, 0.026, 0.20, 10), -0.11, y0 + 0.43, -0.05, 0.65, 0, 0.35);
    add(this.cyl('wp-arm', 0.03, 0.026, 0.20, 10), 0.11, y0 + 0.43, -0.05, 0.65, 0, -0.35);
  }

  /** Tour Blanche : Nain Guerrier (Gimli) en armure lourde & double hache de bataille. */
  private buildWhiteRookDwarf(add: MeshAdder): void {
    const y0 = LOTR_BASE_TOP_Y;
    add(this.cyl('wr-leg', 0.058, 0.054, 0.26, 12), -0.085, y0 + 0.13, 0);
    add(this.cyl('wr-leg', 0.058, 0.054, 0.26, 12), 0.085, y0 + 0.13, 0);
    add(this.geom('wr-mail', () => buildPleatedRobeGeometry(0.19, 0.165, 0.30, 12, 0.012, 0.86)), 0, y0 + 0.18, 0);
    add(this.cyl('wr-torso', 0.175, 0.155, 0.32, 16), 0, y0 + 0.56, 0, 0, 0, 0, 1.12, 1, 0.88);
    add(this.sphere('wr-pauldron', 0.082), -0.185, y0 + 0.67, 0);
    add(this.sphere('wr-pauldron', 0.082), 0.185, y0 + 0.67, 0);
    // Tête, casque nain & longue barbe sculptée
    add(this.sphere('wr-head', 0.102, 14, 12), 0, y0 + 0.78, 0);
    add(this.geom('wr-helm', () => new THREE.SphereGeometry(0.11, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55)), 0, y0 + 0.80, 0);
    add(this.geom('wr-beard', () => new THREE.ConeGeometry(0.085, 0.24, 10)), 0, y0 + 0.64, -0.095, Math.PI, 0, 0);
    // Grande double hache tenue en travers devant lui
    add(this.cyl('wr-arm', 0.044, 0.038, 0.25, 10), -0.18, y0 + 0.54, -0.07, 0.65, 0, 0.3);
    add(this.cyl('wr-arm', 0.044, 0.038, 0.25, 10), 0.18, y0 + 0.54, -0.07, 0.65, 0, -0.3);
    add(this.geom('wr-axe', buildDoubleBattleAxeGeometry), 0.04, y0 + 0.56, -0.16, 0, 0, -0.92);
  }

  /** Cavalier Blanc : Elfe Archer Monté (Legolas & Destrier) avec arc recourbé & carquois. */
  private buildWhiteKnightElfRider(add: MeshAdder): void {
    const y0 = LOTR_BASE_TOP_Y;
    const horseBody = this.loft('wn-body', [
      { x: 0, y: y0 + 0.34, z: 0.20, rx: 0.115, rz: 0.12 },
      { x: 0, y: y0 + 0.40, z: 0.02, rx: 0.125, rz: 0.13 },
      { x: 0, y: y0 + 0.49, z: -0.15, rx: 0.12, rz: 0.125 },
    ], 14);
    add(horseBody);

    const horseNeck = this.loft('wn-neck', [
      { x: 0, y: y0 + 0.47, z: -0.14, rx: 0.09, rz: 0.10 },
      { x: 0, y: y0 + 0.66, z: -0.19, rx: 0.07, rz: 0.082 },
      { x: 0, y: y0 + 0.78, z: -0.24, rx: 0.055, rz: 0.065 },
    ], 12);
    add(horseNeck);

    const horseHead = this.loft('wn-head', [
      { x: 0, y: y0 + 0.78, z: -0.22, rx: 0.055, rz: 0.058 },
      { x: 0, y: y0 + 0.70, z: -0.34, rx: 0.038, rz: 0.04 },
    ], 10);
    add(horseHead);

    for (const sx of [-0.085, 0.085]) {
      add(this.cyl('wn-leg', 0.032, 0.026, 0.34, 10), sx, y0 + 0.17, 0.14);
      add(this.cyl('wn-leg', 0.032, 0.026, 0.34, 10), sx, y0 + 0.20, -0.14, 0.35, 0, 0);
    }

    // Archer Elfe en selle avec carquois & arc elfique
    add(this.cyl('wn-rider', 0.10, 0.088, 0.28, 14), 0, y0 + 0.66, 0.03, 0, 0, 0, 1.0, 1, 0.85);
    add(this.sphere('wn-rider-head', 0.078), 0, y0 + 0.88, 0.02);
    add(this.cyl('wn-quiver', 0.032, 0.026, 0.24, 10), -0.09, y0 + 0.74, 0.11, 0.2, 0, 0.35);
    add(this.geom('wn-bow', buildElvenBowGeometry), 0, y0 + 0.66, -0.16, 0.18, 0, 0);
  }

  /** Fou Blanc : Magicien (Gandalf) en robe longue, barbe, chapeau pointu & bâton. */
  private buildWhiteBishopWizard(add: MeshAdder): void {
    const y0 = LOTR_BASE_TOP_Y;
    add(this.geom('wb-robe', () => buildPleatedRobeGeometry(0.20, 0.125, 0.66, 16, 0.015, 0.88)), 0, y0, 0);
    add(this.cyl('wb-torso', 0.135, 0.12, 0.26, 16), 0, y0 + 0.74, 0, 0, 0, 0, 1.04, 1, 0.86);
    add(this.geom('wb-cloak', () => buildRomanPaludamentumGeometry(0.175, 0.24, 0.74)), 0, y0 + 0.84, 0.01);
    add(this.sphere('wb-head', 0.085), 0, y0 + 0.94, 0);
    add(this.geom('wb-beard', () => new THREE.ConeGeometry(0.068, 0.22, 10)), 0, y0 + 0.81, -0.072, Math.PI, 0, 0);
    // Chapeau pointu iconique
    add(this.geom('wb-hat', buildWizardHatGeometry), 0, y0 + 0.99, 0);
    // Bras & bâton de magicien
    add(this.cyl('wb-arm', 0.034, 0.03, 0.24, 10), -0.14, y0 + 0.72, -0.04, 0.35, 0, 0.22);
    add(this.cyl('wb-arm', 0.034, 0.03, 0.24, 10), 0.145, y0 + 0.72, -0.04, 0.35, 0, -0.22);
    add(this.cyl('wb-staff', 0.016, 0.014, 1.02, 10), 0.20, y0 + 0.51, -0.07);
    add(this.geom('wb-staff-top', () => new THREE.ConeGeometry(0.036, 0.10, 6)), 0.20, y0 + 1.06, -0.07, Math.PI, 0, 0);
  }

  /** Dame Blanche : Reine Elfe (Galadriel) en robe fluide, diadème & fiole de lumière. */
  private buildWhiteQueenElf(add: MeshAdder): void {
    const y0 = LOTR_BASE_TOP_Y;
    add(this.geom('wq-gown', () => buildPleatedRobeGeometry(0.215, 0.112, 0.74, 18, 0.014, 0.9)), 0, y0, 0);
    add(this.cyl('wq-torso', 0.118, 0.106, 0.29, 16), 0, y0 + 0.85, 0, 0, 0, 0, 1.02, 1, 0.84);
    add(this.geom('wq-hair-cloak', () => buildRomanPaludamentumGeometry(0.155, 0.23, 0.82)), 0, y0 + 1.04, 0.02);
    add(this.cyl('wq-neck', 0.04, 0.046, 0.08, 12), 0, y0 + 1.03, 0);
    add(this.sphere('wq-head', 0.086), 0, y0 + 1.12, 0, 0, 0, 0, 0.94, 1.06, 1.0);
    // Diadème elfique élancé
    add(this.geom('wq-circlet', () => new THREE.TorusGeometry(0.086, 0.011, 8, 22)), 0, y0 + 1.16, 0, Math.PI / 2, 0, 0);
    add(this.geom('wq-tiara', () => new THREE.ConeGeometry(0.045, 0.10, 6)), 0, y0 + 1.22, -0.02);
    // Bras repliés tenant la fiole de lumière
    add(this.cyl('wq-arm', 0.03, 0.026, 0.24, 10), -0.125, y0 + 0.80, -0.06, 0.65, 0, 0.35);
    add(this.cyl('wq-arm', 0.03, 0.026, 0.24, 10), 0.125, y0 + 0.80, -0.06, 0.65, 0, -0.35);
    add(this.sphere('wq-phial', 0.036, 12, 10), 0, y0 + 0.78, -0.15, 0, 0, 0, 0.85, 1.3, 0.85);
  }

  /** Roi Blanc : Roi du Gondor (Aragorn) en cuirasse, cape, couronne ailée & épée Andúril. */
  private buildWhiteKingGondor(add: MeshAdder): void {
    const y0 = LOTR_BASE_TOP_Y;
    add(this.cyl('wk-leg', 0.052, 0.046, 0.36, 12), -0.075, y0 + 0.18, 0);
    add(this.cyl('wk-leg', 0.052, 0.046, 0.36, 12), 0.075, y0 + 0.18, 0);
    add(this.geom('wk-coat', () => buildPleatedRobeGeometry(0.185, 0.142, 0.38, 14, 0.014, 0.88)), 0, y0 + 0.24, 0);
    add(this.cyl('wk-torso', 0.152, 0.132, 0.38, 16), 0, y0 + 0.74, 0, 0, 0, 0, 1.08, 1, 0.84);
    add(this.sphere('wk-pauldron', 0.07), -0.165, y0 + 0.89, 0);
    add(this.sphere('wk-pauldron', 0.07), 0.165, y0 + 0.89, 0);
    add(this.geom('wk-cape', () => buildRomanPaludamentumGeometry(0.19, 0.26, 0.86)), 0, y0 + 0.91, 0.01);
    add(this.cyl('wk-neck', 0.05, 0.058, 0.08, 12), 0, y0 + 0.97, 0);
    add(this.sphere('wk-head', 0.098), 0, y0 + 1.08, 0, 0, 0, 0, 0.96, 1.08, 1.02);
    // Couronne ailée du Gondor
    add(this.geom('wk-crown', buildGondorWingedCrownGeometry), 0, y0 + 1.15, 0);
    // Épée Andúril au côté
    add(this.cyl('wk-arm', 0.04, 0.034, 0.28, 10), -0.165, y0 + 0.74, -0.04, 0.35, 0, 0.2);
    add(this.cyl('wk-arm', 0.04, 0.034, 0.28, 10), 0.165, y0 + 0.74, -0.04, 0.35, 0, -0.2);
    add(this.rbox('wk-sword', 0.034, 0.64, 0.014, 0.004), 0.17, y0 + 0.44, -0.12, 0.12, 0, -0.1);
    add(this.rbox('wk-guard', 0.16, 0.024, 0.026, 0.005), 0.19, y0 + 0.74, -0.15, 0.12, 0, -0.1);
  }

  // ==================== ARMÉE NOIRE : MORDOR ====================

  /** Pion Noir : Uruk-hai / Orque du Mordor massif au bouclier rond & cimeterre. */
  private buildBlackPawnUruk(add: MeshAdder): void {
    const y0 = LOTR_BASE_TOP_Y;
    add(this.cyl('bp-leg', 0.052, 0.046, 0.24, 10), -0.078, y0 + 0.12, 0);
    add(this.cyl('bp-leg', 0.052, 0.046, 0.24, 10), 0.078, y0 + 0.12, 0);
    add(this.geom('bp-skirt', () => buildPleatedRobeGeometry(0.16, 0.135, 0.20, 8, 0.015, 0.88)), 0, y0 + 0.18, 0);
    add(this.cyl('bp-torso', 0.155, 0.125, 0.26, 12), 0, y0 + 0.46, -0.02, 0.14, 0, 0, 1.12, 1, 0.88);
    // Épaulières hérissées
    add(this.sphere('bp-pauldron', 0.075), -0.165, y0 + 0.56, -0.01);
    add(this.sphere('bp-pauldron', 0.075), 0.165, y0 + 0.56, -0.01);
    add(this.sphere('bp-head', 0.088), 0, y0 + 0.66, -0.05);
    add(this.geom('bp-crest', () => new THREE.ConeGeometry(0.032, 0.10, 5)), 0, y0 + 0.76, -0.05);
    // Bouclier rond clouté & cimeterre
    add(this.geom('bp-shield', () => buildGreekShieldGeometry(0.16, 0.04)), -0.20, y0 + 0.42, -0.08, 0, -0.65, 0);
    add(this.rbox('bp-blade', 0.036, 0.34, 0.014, 0.004), 0.20, y0 + 0.36, -0.14, 0.55, 0, -0.2);
  }

  /** Tour Noire : Tour Sombre d'Orthanc / Barad-dûr à deux hautes cornes acérées. */
  private buildBlackRookDarkTower(add: MeshAdder): void {
    add(this.geom('br-spire', buildDarkSpireTowerGeometry), 0, LOTR_BASE_TOP_Y, 0);
  }

  /** Cavalier Noir : Nazgûl / Cavalier Noir spectral sur destrier caparaçonné. */
  private buildBlackKnightNazgul(add: MeshAdder): void {
    const y0 = LOTR_BASE_TOP_Y;
    add(this.geom('bn-barding', () => buildPleatedRobeGeometry(0.185, 0.15, 0.34, 12, 0.016, 1.45)), 0, y0 + 0.06, 0.02);
    const horseBody = this.loft('bn-body', [
      { x: 0, y: y0 + 0.36, z: 0.20, rx: 0.125, rz: 0.125 },
      { x: 0, y: y0 + 0.42, z: 0.0, rx: 0.135, rz: 0.14 },
      { x: 0, y: y0 + 0.50, z: -0.16, rx: 0.125, rz: 0.13 },
    ], 14);
    add(horseBody);
    const horseNeck = this.loft('bn-neck', [
      { x: 0, y: y0 + 0.48, z: -0.15, rx: 0.095, rz: 0.11 },
      { x: 0, y: y0 + 0.66, z: -0.21, rx: 0.075, rz: 0.088 },
      { x: 0, y: y0 + 0.76, z: -0.27, rx: 0.055, rz: 0.064 },
    ], 12);
    add(horseNeck);
    // Spectre encapuchonné / Roi-Sorcier couronné de pointes + épée de Morgul
    add(this.cyl('bn-rider', 0.115, 0.10, 0.30, 12), 0, y0 + 0.68, 0.04);
    add(this.geom('bn-cloak', () => buildRomanPaludamentumGeometry(0.16, 0.25, 0.54)), 0, y0 + 0.82, 0.07);
    add(this.geom('bn-hood', () => new THREE.ConeGeometry(0.085, 0.22, 8)), 0, y0 + 0.94, 0.02, -0.12, 0, 0);
    add(this.rbox('bn-sword', 0.028, 0.48, 0.012, 0.003), 0.18, y0 + 0.86, -0.08, -0.2, 0, -0.15);
  }

  /** Fou Noir : Sorcier Noir encapuchonné tenant le bâton d'Orthanc & le Palantír. */
  private buildBlackBishopDarkWizard(add: MeshAdder): void {
    const y0 = LOTR_BASE_TOP_Y;
    add(this.geom('bb-robe', () => buildPleatedRobeGeometry(0.205, 0.13, 0.68, 14, 0.016, 0.88)), 0, y0, 0);
    add(this.cyl('bb-torso', 0.14, 0.125, 0.28, 14), 0, y0 + 0.76, 0);
    add(this.geom('bb-cloak', () => buildRomanPaludamentumGeometry(0.18, 0.25, 0.74)), 0, y0 + 0.88, 0.01);
    // Capuche gothique profonde
    add(this.geom('bb-hood', () => new THREE.ConeGeometry(0.105, 0.24, 10)), 0, y0 + 1.02, 0, -0.12, 0, 0);
    // Palantír dans la main gauche & bâton d'Orthanc dans la main droite
    add(this.sphere('bb-palantir', 0.052, 14, 12), -0.16, y0 + 0.78, -0.12);
    add(this.cyl('bb-staff', 0.016, 0.014, 1.04, 10), 0.20, y0 + 0.52, -0.07);
    add(this.geom('bb-staff-fork', () => new THREE.ConeGeometry(0.042, 0.12, 4)), 0.20, y0 + 1.08, -0.07);
  }

  /** Dame Noire : Araignée Géante / Reine Sombre (Arachne / Shelob) aux 8 pattes arquées. */
  private buildBlackQueenSpider(add: MeshAdder): void {
    const y0 = LOTR_BASE_TOP_Y;
    // Abdomen & céphalothorax arachnide massif
    add(this.sphere('bq-abdomen', 0.22, 16, 14), 0, y0 + 0.44, 0.10, -0.25, 0, 0, 0.92, 1.15, 1.18);
    add(this.sphere('bq-thorax', 0.15, 14, 12), 0, y0 + 0.52, -0.10, 0, 0, 0, 1.0, 0.88, 1.05);

    // 8 pattes d'araignée arquées acérées tout autour du socle
    for (const side of [-1, 1] as const) {
      for (let i = 0; i < 4; i++) {
        const zOff = -0.12 + i * 0.10;
        const spread = 0.28 + (i === 1 || i === 2 ? 0.06 : 0.01);
        const leg = this.loft(`bq-leg-${side}-${i}`, [
          { x: side * 0.11, y: y0 + 0.48, z: zOff, rx: 0.026, rz: 0.026 },
          { x: side * (spread * 0.85), y: y0 + 0.66 - i * 0.03, z: zOff * 1.25, rx: 0.022, rz: 0.022 },
          { x: side * spread, y: y0 + 0.34, z: zOff * 1.45, rx: 0.018, rz: 0.018 },
          { x: side * (spread * 0.86), y: y0 + 0.02, z: zOff * 1.35, rx: 0.012, rz: 0.012 },
        ], 8);
        add(leg);
      }
    }

    // Buste de Reine Sombre couronnée émergeant au sommet (fidèle à la figurine de la photo)
    add(this.cyl('bq-bust', 0.095, 0.082, 0.28, 14), 0, y0 + 0.78, -0.02);
    add(this.sphere('bq-head', 0.082), 0, y0 + 1.00, -0.02);
    add(this.geom('bq-crown', () => new THREE.ConeGeometry(0.068, 0.18, 6)), 0, y0 + 1.14, -0.02);
  }

  /** Roi Noir : Seigneur des Ténèbres (Sauron) en armure hérissée, heaume à 7 pointes & masse. */
  private buildBlackKingDarkLord(add: MeshAdder): void {
    const y0 = LOTR_BASE_TOP_Y;
    add(this.cyl('bk-leg', 0.056, 0.048, 0.36, 12), -0.078, y0 + 0.18, 0);
    add(this.cyl('bk-leg', 0.056, 0.048, 0.36, 12), 0.078, y0 + 0.18, 0);
    add(this.geom('bk-skirt', () => buildPleatedRobeGeometry(0.205, 0.145, 0.44, 12, 0.018, 0.9)), 0, y0 + 0.16, 0);
    add(this.cyl('bk-torso', 0.162, 0.135, 0.38, 14), 0, y0 + 0.76, 0, 0, 0, 0, 1.1, 1, 0.86);
    add(this.geom('bk-cape', () => buildRomanPaludamentumGeometry(0.21, 0.28, 0.92)), 0, y0 + 0.94, 0.02);

    // Épaulières acérées hérissées de pointes
    for (const side of [-1, 1] as const) {
      add(this.sphere('bk-pauldron', 0.082), side * 0.175, y0 + 0.91, 0);
      add(this.geom('bk-spike', () => new THREE.ConeGeometry(0.028, 0.14, 5)), side * 0.22, y0 + 1.00, 0, 0, 0, -side * 0.45);
    }

    // Grand heaume couronné à 7 pointes de Sauron
    add(this.geom('bk-helm', buildSauronSpikedHelmGeometry), 0, y0 + 0.99, 0);

    // Masse d'armes noire tenue dans la main droite
    add(this.cyl('bk-arm', 0.042, 0.036, 0.28, 10), -0.175, y0 + 0.76, -0.05, 0.35, 0, 0.2);
    add(this.cyl('bk-arm', 0.042, 0.036, 0.28, 10), 0.175, y0 + 0.76, -0.05, 0.35, 0, -0.2);
    add(this.cyl('bk-mace-shaft', 0.018, 0.016, 0.74, 8), 0.21, y0 + 0.56, -0.10);
    add(this.geom('bk-mace-head', () => new THREE.OctahedronGeometry(0.082, 0)), 0.21, y0 + 0.96, -0.10, 0, 0, 0, 0.95, 1.35, 0.95);
  }

  dispose(): void {
    for (const g of this.geoms.values()) g.dispose();
    this.geoms.clear();
  }
}
