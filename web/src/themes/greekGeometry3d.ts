import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { PieceType } from '@rcg/shared';
import type { PieceSetProvider } from './stauntonGeometry3d';
import {
  GREEK_PEDESTAL_TOP_Y,
  buildCorinthianCrestGeometry,
  buildFlutedColumnGeometry,
  buildGreekPedestalGeometry,
  buildGreekShieldGeometry,
  buildLoftedGeometry,
  buildPegasusWingGeometry,
  buildPleatedRobeGeometry,
  type LoftSample,
} from './greekSculptPrimitives';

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
 * Fournisseur 3D procédural de pièces grecques classiques sculptées :
 * - Tour : Colonne dorique/ionique cannelée
 * - Cavalier : Pégase cabré aux ailes déployées
 * - Fou : Stratège / Hoplite spartiate au casque corinthien à cimier & lance
 * - Dame : Déesse grecque en péplos drapé, diadème & sceptre
 * - Roi : Zeus / Poséidon barbu à couronne radiée & trident
 * - Pion : Hoplite en charge avec bouclier rond (aspis) & épée courte (xiphos)
 */
export class ProceduralGreekProvider implements PieceSetProvider {
  readonly id = 'procedural-greek';
  readonly name = 'Grec classique (sculpté)';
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

  private loft(key: string, samples: readonly LoftSample[], radial = 14): THREE.BufferGeometry {
    return this.geom(key, () => buildLoftedGeometry(samples, radial, true));
  }

  private sphere(key: string, r: number, wSeg = 18, hSeg = 14): THREE.BufferGeometry {
    return this.geom(key, () => new THREE.SphereGeometry(r, wSeg, hSeg));
  }

  private cyl(key: string, rt: number, rb: number, h: number, seg = 18): THREE.BufferGeometry {
    return this.geom(key, () => new THREE.CylinderGeometry(rt, rb, h, seg));
  }

  private rbox(key: string, w: number, h: number, d: number, rad = 0.012): THREE.BufferGeometry {
    return this.geom(key, () => new RoundedBoxGeometry(w, h, d, 3, rad));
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

    // Socle classique mouluré à 3 niveaux commun à tout le jeu.
    add(this.geom('greek-pedestal', buildGreekPedestalGeometry));

    switch (type) {
      case 'r':
        this.buildRookColumn(add);
        break;
      case 'p':
        this.buildPawnHoplite(add);
        break;
      case 'n':
        this.buildKnightPegasus(add);
        break;
      case 'b':
        this.buildBishopStrategos(add);
        break;
      case 'q':
        this.buildQueenGoddess(add);
        break;
      case 'k':
        this.buildKingPoseidon(add);
        break;
    }

    return group;
  }

  /** Tour : Colonne dorique/ionique cannelée sur base attique avec chapiteau et abaque carré. */
  private buildRookColumn(add: MeshAdder): void {
    const baseY = GREEK_PEDESTAL_TOP_Y;
    // Base attique (double tore + gorge)
    add(this.geom('r-attic-base', () => new THREE.LatheGeometry([
      new THREE.Vector2(0.22, 0),
      new THREE.Vector2(0.225, 0.02),
      new THREE.Vector2(0.20, 0.036),
      new THREE.Vector2(0.185, 0.048),
      new THREE.Vector2(0.195, 0.062),
      new THREE.Vector2(0.168, 0.075),
    ], 36)), 0, baseY, 0);

    // Fût cannelé à 20 cannelures concaves et entasis
    add(this.geom('r-fluted-shaft', () => buildFlutedColumnGeometry(0.164, 0.136, 0.70, 20, 18)), 0, baseY + 0.068, 0);

    // Chapiteau : astragale, échine évasée, volutes ioniques latérales et abaque carré
    const capY = baseY + 0.768;
    add(this.geom('r-echinus', () => new THREE.LatheGeometry([
      new THREE.Vector2(0.138, 0),
      new THREE.Vector2(0.152, 0.014),
      new THREE.Vector2(0.145, 0.025),
      new THREE.Vector2(0.175, 0.055),
      new THREE.Vector2(0.205, 0.08),
    ], 36)), 0, capY, 0);

    const volute = this.geom('r-volute', () => new THREE.CylinderGeometry(0.036, 0.036, 0.30, 16));
    add(volute, -0.17, capY + 0.062, 0, Math.PI / 2, 0, 0);
    add(volute, 0.17, capY + 0.062, 0, Math.PI / 2, 0, 0);

    add(this.rbox('r-abacus-lip', 0.36, 0.024, 0.36, 0.008), 0, capY + 0.088, 0);
    add(this.rbox('r-abacus-top', 0.42, 0.064, 0.42, 0.015), 0, capY + 0.128, 0);
  }

  /** Pion : Hoplite grec en charge dynamique, bouclier rond (aspis) et épée courte (xiphos). */
  private buildPawnHoplite(add: MeshAdder): void {
    const y0 = GREEK_PEDESTAL_TOP_Y;

    // Jambe avant (gauche) fléchie vers l'avant (-Z)
    add(this.loft('p-leg-l', [
      { x: -0.06, y: y0, z: -0.125, rx: 0.042, rz: 0.062 },
      { x: -0.068, y: y0 + 0.09, z: -0.105, rx: 0.036, rz: 0.04 },
      { x: -0.072, y: y0 + 0.175, z: -0.10, rx: 0.042, rz: 0.046 },
      { x: -0.055, y: y0 + 0.285, z: -0.015, rx: 0.056, rz: 0.06 },
    ], 12));

    // Jambe arrière (droite) tendue en propulsion (+Z)
    add(this.loft('p-leg-r', [
      { x: 0.072, y: y0, z: 0.135, rx: 0.04, rz: 0.06 },
      { x: 0.07, y: y0 + 0.09, z: 0.105, rx: 0.035, rz: 0.038 },
      { x: 0.068, y: y0 + 0.175, z: 0.075, rx: 0.04, rz: 0.044 },
      { x: 0.052, y: y0 + 0.285, z: 0.015, rx: 0.054, rz: 0.058 },
    ], 12));

    // Jupe de cuirasse (pteruges plissées)
    add(this.geom('p-skirt', () => buildPleatedRobeGeometry(0.115, 0.088, 0.135, 12, 0.01, 0.92)), 0, y0 + 0.23, 0);

    // Torse cuirassé légèrement penché vers l'avant
    add(this.loft('p-torso', [
      { x: 0, y: y0 + 0.31, z: 0.0, rx: 0.084, rz: 0.068 },
      { x: 0, y: y0 + 0.40, z: -0.018, rx: 0.095, rz: 0.076 },
      { x: 0, y: y0 + 0.50, z: -0.035, rx: 0.116, rz: 0.082 },
      { x: 0, y: y0 + 0.555, z: -0.04, rx: 0.062, rz: 0.055 },
    ], 16));

    // Épaulières
    const pauldron = this.sphere('p-pauldron', 0.054, 14, 10);
    add(pauldron, -0.118, y0 + 0.50, -0.035, 0, 0, 0, 1.15, 0.85, 1.0);
    add(pauldron, 0.118, y0 + 0.50, -0.035, 0, 0, 0, 1.15, 0.85, 1.0);

    // Tête et casque attique/corinthien
    add(this.sphere('p-head', 0.066, 16, 14), 0, y0 + 0.62, -0.045, 0, 0, 0, 0.94, 1.08, 1.02);
    add(this.geom('p-helm-ridge', () => new THREE.TorusGeometry(0.066, 0.014, 8, 20, Math.PI * 1.15)),
      0, y0 + 0.635, -0.042, 0, Math.PI / 2, 0.25);

    // Bras gauche + bouclier rond (aspis) orienté vers l'avant-gauche
    add(this.loft('p-arm-l', [
      { x: -0.115, y: y0 + 0.49, z: -0.035, rx: 0.034, rz: 0.034 },
      { x: -0.155, y: y0 + 0.42, z: -0.075, rx: 0.03, rz: 0.03 },
      { x: -0.145, y: y0 + 0.44, z: -0.155, rx: 0.026, rz: 0.026 },
    ], 10));
    add(this.geom('p-shield', () => buildGreekShieldGeometry(0.165, 0.042)),
      -0.16, y0 + 0.445, -0.16, 0.08, -Math.PI * 0.72, 0);

    // Bras droit + épée courte (xiphos) tenue en garde
    add(this.loft('p-arm-r', [
      { x: 0.115, y: y0 + 0.49, z: -0.035, rx: 0.034, rz: 0.034 },
      { x: 0.15, y: y0 + 0.41, z: -0.025, rx: 0.03, rz: 0.03 },
      { x: 0.105, y: y0 + 0.42, z: -0.12, rx: 0.026, rz: 0.026 },
    ], 10));
    // Lame & garde de l'épée courte
    add(this.cyl('p-sword-hilt', 0.012, 0.012, 0.07, 8), 0.105, y0 + 0.42, -0.125, Math.PI / 2 - 0.35, 0, 0.45);
    add(this.rbox('p-sword-guard', 0.06, 0.014, 0.018, 0.004), 0.085, y0 + 0.44, -0.15, 0.35, -0.4, 0.3);
    add(this.geom('p-sword-blade', () => new THREE.ConeGeometry(0.018, 0.24, 4)),
      0.015, y0 + 0.50, -0.22, -Math.PI / 2 + 0.45, 0, 0.65, 0.45, 1, 1);
  }

  /** Cavalier : Pégase cabré aux ailes sculptées en éventail de plumes. */
  private buildKnightPegasus(add: MeshAdder): void {
    const y0 = GREEK_PEDESTAL_TOP_Y;

    // Corps cabré du cheval (croupe -> ventre -> poitrail)
    add(this.loft('n-body', [
      { x: 0, y: y0 + 0.24, z: 0.135, rx: 0.075, rz: 0.075 },
      { x: 0, y: y0 + 0.31, z: 0.08, rx: 0.105, rz: 0.105 },
      { x: 0, y: y0 + 0.39, z: 0.0, rx: 0.098, rz: 0.11 },
      { x: 0, y: y0 + 0.49, z: -0.075, rx: 0.108, rz: 0.12 },
      { x: 0, y: y0 + 0.54, z: -0.105, rx: 0.082, rz: 0.088 },
    ], 16));

    // Encolure arquée + tête fière orientée vers -Z
    add(this.loft('n-neck', [
      { x: 0, y: y0 + 0.50, z: -0.075, rx: 0.078, rz: 0.095 },
      { x: 0, y: y0 + 0.61, z: -0.095, rx: 0.064, rz: 0.082 },
      { x: 0, y: y0 + 0.72, z: -0.085, rx: 0.052, rz: 0.068 },
      { x: 0, y: y0 + 0.79, z: -0.105, rx: 0.048, rz: 0.056 },
    ], 14));

    // Tête & museau équin
    add(this.loft('n-head', [
      { x: 0, y: y0 + 0.79, z: -0.09, rx: 0.05, rz: 0.058 },
      { x: 0, y: y0 + 0.775, z: -0.165, rx: 0.042, rz: 0.048 },
      { x: 0, y: y0 + 0.735, z: -0.245, rx: 0.028, rz: 0.032 },
    ], 12));

    // Oreilles & crinière
    const ear = this.geom('n-ear', () => new THREE.ConeGeometry(0.017, 0.065, 8));
    add(ear, -0.028, y0 + 0.84, -0.095, -0.18, 0, 0.18);
    add(ear, 0.028, y0 + 0.84, -0.095, -0.18, 0, -0.18);

    add(this.loft('n-mane', [
      { x: 0, y: y0 + 0.80, z: -0.065, rx: 0.018, rz: 0.026 },
      { x: 0, y: y0 + 0.71, z: -0.03, rx: 0.022, rz: 0.032 },
      { x: 0, y: y0 + 0.60, z: -0.022, rx: 0.022, rz: 0.03 },
      { x: 0, y: y0 + 0.51, z: -0.01, rx: 0.018, rz: 0.022 },
    ], 10));

    // Jambes arrière plantées sur le socle
    for (const side of [-1, 1] as const) {
      add(this.loft(`n-hind-${side}`, [
        { x: side * 0.068, y: y0, z: 0.095, rx: 0.032, rz: 0.038 },
        { x: side * 0.072, y: y0 + 0.11, z: 0.135, rx: 0.026, rz: 0.032 },
        { x: side * 0.075, y: y0 + 0.21, z: 0.095, rx: 0.042, rz: 0.052 },
        { x: side * 0.065, y: y0 + 0.30, z: 0.085, rx: 0.052, rz: 0.06 },
      ], 10));

      // Jambes avant cabrées et repliées en l'air
      const lift = side === -1 ? 0.04 : 0;
      add(this.loft(`n-fore-${side}`, [
        { x: side * 0.072, y: y0 + 0.48, z: -0.09, rx: 0.036, rz: 0.04 },
        { x: side * 0.082, y: y0 + 0.44 + lift, z: -0.21, rx: 0.028, rz: 0.032 },
        { x: side * 0.078, y: y0 + 0.32 + lift, z: -0.245, rx: 0.022, rz: 0.025 },
        { x: side * 0.076, y: y0 + 0.27 + lift, z: -0.225, rx: 0.024, rz: 0.028 },
      ], 10));
    }

    // Queue flottante
    add(this.loft('n-tail', [
      { x: 0, y: y0 + 0.26, z: 0.145, rx: 0.022, rz: 0.024 },
      { x: 0, y: y0 + 0.20, z: 0.215, rx: 0.036, rz: 0.04 },
      { x: 0, y: y0 + 0.10, z: 0.24, rx: 0.034, rz: 0.038 },
      { x: 0, y: y0 + 0.03, z: 0.21, rx: 0.015, rz: 0.018 },
    ], 10));

    // Paire d'ailes emplumées déployées vers le haut et l'arrière
    add(this.geom('n-wing-l', () => buildPegasusWingGeometry(-1)), -0.075, y0 + 0.50, -0.02);
    add(this.geom('n-wing-r', () => buildPegasusWingGeometry(1)), 0.075, y0 + 0.50, -0.02);
  }

  /** Fou : Stratège / Hoplite spartiate en armure, casque corinthien à grand cimier et lance verticale. */
  private buildBishopStrategos(add: MeshAdder): void {
    const y0 = GREEK_PEDESTAL_TOP_Y;

    // Jambes droites athlétiques avec cnémides
    for (const side of [-1, 1] as const) {
      add(this.loft(`b-leg-${side}`, [
        { x: side * 0.068, y: y0, z: side * 0.02, rx: 0.04, rz: 0.056 },
        { x: side * 0.068, y: y0 + 0.16, z: side * 0.012, rx: 0.038, rz: 0.042 },
        { x: side * 0.06, y: y0 + 0.34, z: 0, rx: 0.054, rz: 0.056 },
      ], 12));
    }

    // Tunique militaire plissée & ceinturon
    add(this.geom('b-skirt', () => buildPleatedRobeGeometry(0.125, 0.092, 0.19, 14, 0.012, 0.9)), 0, y0 + 0.28, 0);
    add(this.cyl('b-belt', 0.098, 0.098, 0.035, 20), 0, y0 + 0.47, 0);

    // Cuirasse musclée et épaulières larges
    add(this.loft('b-torso', [
      { x: 0, y: y0 + 0.46, z: 0, rx: 0.092, rz: 0.074 },
      { x: 0, y: y0 + 0.58, z: -0.006, rx: 0.115, rz: 0.085 },
      { x: 0, y: y0 + 0.69, z: -0.008, rx: 0.132, rz: 0.088 },
      { x: 0, y: y0 + 0.74, z: 0, rx: 0.065, rz: 0.058 },
    ], 16));

    const pauldron = this.sphere('b-pauldron', 0.06, 14, 10);
    add(pauldron, -0.135, y0 + 0.68, 0, 0, 0, 0, 1.18, 0.85, 1.05);
    add(pauldron, 0.135, y0 + 0.68, 0, 0, 0, 0, 1.18, 0.85, 1.05);

    // Casque corinthien + grand cimier en crin de cheval (lophos)
    add(this.sphere('b-helm', 0.072, 16, 14), 0, y0 + 0.82, 0, 0, 0, 0, 0.94, 1.12, 1.04);
    add(this.geom('b-crest', buildCorinthianCrestGeometry), 0, y0 + 0.88, 0.005);

    // Bras gauche au côté + bras droit tenant la lance (dory)
    add(this.loft('b-arm-l', [
      { x: -0.135, y: y0 + 0.67, z: 0, rx: 0.036, rz: 0.036 },
      { x: -0.165, y: y0 + 0.53, z: 0.015, rx: 0.031, rz: 0.031 },
      { x: -0.135, y: y0 + 0.43, z: -0.035, rx: 0.026, rz: 0.026 },
    ], 10));

    add(this.loft('b-arm-r', [
      { x: 0.135, y: y0 + 0.67, z: 0, rx: 0.036, rz: 0.036 },
      { x: 0.175, y: y0 + 0.56, z: -0.02, rx: 0.031, rz: 0.031 },
      { x: 0.17, y: y0 + 0.63, z: -0.06, rx: 0.027, rz: 0.027 },
    ], 10));

    // Lance verticale (dory) plantée sur le socle
    add(this.cyl('b-spear-shaft', 0.013, 0.013, 0.90, 10), 0.17, y0 + 0.45, -0.065);
    add(this.geom('b-spear-tip', () => new THREE.ConeGeometry(0.028, 0.13, 6)),
      0.17, y0 + 0.955, -0.065, 0, 0, 0, 0.55, 1, 1);
  }

  /** Dame : Déesse grecque (Athéna / Héra) en péplos drapé plissé, diadème et sceptre. */
  private buildQueenGoddess(add: MeshAdder): void {
    const y0 = GREEK_PEDESTAL_TOP_Y;

    // Péplos / chiton long à plis verticaux fluides
    add(this.geom('q-peplos', () => buildPleatedRobeGeometry(0.185, 0.096, 0.56, 16, 0.016, 0.92)), 0, y0, 0);

    // Ceinture haute (zone)
    add(this.cyl('q-sash', 0.098, 0.102, 0.032, 24), 0, y0 + 0.56, 0, 0, 0, 0, 1, 1, 0.9);

    // Buste drapé et châle sur les épaules
    add(this.loft('q-bodice', [
      { x: 0, y: y0 + 0.55, z: 0, rx: 0.092, rz: 0.08 },
      { x: 0, y: y0 + 0.67, z: -0.008, rx: 0.108, rz: 0.088 },
      { x: 0, y: y0 + 0.77, z: 0, rx: 0.118, rz: 0.078 },
      { x: 0, y: y0 + 0.82, z: 0, rx: 0.052, rz: 0.05 },
    ], 16));

    // Bras gracieusement posés (gauche sur la taille, droit tenant le sceptre)
    add(this.loft('q-arm-l', [
      { x: -0.112, y: y0 + 0.75, z: 0, rx: 0.03, rz: 0.03 },
      { x: -0.14, y: y0 + 0.61, z: -0.01, rx: 0.026, rz: 0.026 },
      { x: -0.095, y: y0 + 0.53, z: -0.06, rx: 0.022, rz: 0.022 },
    ], 10));
    add(this.loft('q-arm-r', [
      { x: 0.112, y: y0 + 0.75, z: 0, rx: 0.03, rz: 0.03 },
      { x: 0.145, y: y0 + 0.63, z: -0.025, rx: 0.026, rz: 0.026 },
      { x: 0.14, y: y0 + 0.66, z: -0.075, rx: 0.022, rz: 0.022 },
    ], 10));

    // Sceptre royal tenu à droite
    add(this.cyl('q-scepter', 0.011, 0.011, 0.88, 10), 0.142, y0 + 0.44, -0.075);
    add(this.sphere('q-scepter-orb', 0.03, 12, 10), 0.142, y0 + 0.90, -0.075);

    // Tête classique, chignon grec à l'arrière et diadème (stéphané)
    add(this.sphere('q-head', 0.068, 18, 14), 0, y0 + 0.90, 0, 0, 0, 0, 0.94, 1.08, 0.98);
    add(this.sphere('q-chignon', 0.052, 14, 10), 0, y0 + 0.88, 0.055, 0, 0, 0, 0.95, 0.95, 0.85);
    add(this.geom('q-diadem', () => new THREE.CylinderGeometry(0.086, 0.066, 0.075, 24, 1, false, Math.PI * 0.55, Math.PI * 0.9)),
      0, y0 + 0.975, -0.01);
    // Pointes discrètes du diadème
    const tip = this.geom('q-diadem-tip', () => new THREE.ConeGeometry(0.014, 0.045, 8));
    for (let i = -2; i <= 2; i++) {
      const a = i * 0.34;
      const scaleH = 1.25 - Math.abs(i) * 0.18;
      add(tip, Math.sin(a) * 0.074, y0 + 1.01 + (scaleH - 1) * 0.02, -Math.cos(a) * 0.074, 0, 0, 0, 1, scaleH, 1);
    }
  }

  /** Roi : Zeus / Poséidon barbu à couronne radiée, torse héroïque et trident. */
  private buildKingPoseidon(add: MeshAdder): void {
    const y0 = GREEK_PEDESTAL_TOP_Y;

    // Jambes héroïques plantées
    for (const side of [-1, 1] as const) {
      add(this.loft(`k-leg-${side}`, [
        { x: side * 0.075, y: y0, z: 0, rx: 0.044, rz: 0.062 },
        { x: side * 0.075, y: y0 + 0.19, z: 0, rx: 0.042, rz: 0.046 },
        { x: side * 0.065, y: y0 + 0.38, z: 0, rx: 0.058, rz: 0.062 },
      ], 12));
    }

    // Drapé impérial (himation / jupe plissée jusqu'aux genoux)
    add(this.geom('k-himation', () => buildPleatedRobeGeometry(0.145, 0.108, 0.30, 14, 0.015, 0.9)), 0, y0 + 0.22, 0);
    add(this.cyl('k-belt', 0.112, 0.112, 0.04, 24), 0, y0 + 0.52, 0);

    // Torse musclé large et majestueux
    add(this.loft('k-torso', [
      { x: 0, y: y0 + 0.51, z: 0, rx: 0.105, rz: 0.084 },
      { x: 0, y: y0 + 0.66, z: -0.008, rx: 0.132, rz: 0.098 },
      { x: 0, y: y0 + 0.80, z: -0.01, rx: 0.152, rz: 0.098 },
      { x: 0, y: y0 + 0.86, z: 0, rx: 0.07, rz: 0.062 },
    ], 16));

    // Drapé diagonal sur l'épaule gauche
    add(this.loft('k-drape', [
      { x: -0.14, y: y0 + 0.80, z: -0.01, rx: 0.042, rz: 0.055 },
      { x: -0.07, y: y0 + 0.67, z: -0.075, rx: 0.036, rz: 0.025 },
      { x: 0.04, y: y0 + 0.54, z: -0.08, rx: 0.032, rz: 0.022 },
    ], 10));

    // Bras gauche replié sur le torse/taille
    add(this.loft('k-arm-l', [
      { x: -0.152, y: y0 + 0.78, z: 0, rx: 0.042, rz: 0.042 },
      { x: -0.185, y: y0 + 0.64, z: -0.015, rx: 0.036, rz: 0.036 },
      { x: -0.09, y: y0 + 0.63, z: -0.095, rx: 0.03, rz: 0.03 },
    ], 10));

    // Bras droit tenant le Trident
    add(this.loft('k-arm-r', [
      { x: 0.152, y: y0 + 0.78, z: 0, rx: 0.042, rz: 0.042 },
      { x: 0.195, y: y0 + 0.66, z: -0.02, rx: 0.036, rz: 0.036 },
      { x: 0.19, y: y0 + 0.72, z: -0.065, rx: 0.032, rz: 0.032 },
    ], 10));

    // Trident royal (hampe + traverse + 3 pointes acérées)
    const tx = 0.192;
    const tz = -0.068;
    add(this.cyl('k-trident-shaft', 0.014, 0.014, 0.96, 10), tx, y0 + 0.48, tz);
    add(this.rbox('k-trident-bar', 0.125, 0.024, 0.024, 0.008), tx, y0 + 0.96, tz);
    const prong = this.geom('k-trident-prong', () => new THREE.ConeGeometry(0.016, 0.19, 8));
    add(prong, tx, y0 + 1.075, tz);
    add(prong, tx - 0.055, y0 + 1.055, tz, 0, 0, 0.12);
    add(prong, tx + 0.055, y0 + 1.055, tz, 0, 0, -0.12);

    // Tête noble barbue (Zeus / Poséidon)
    add(this.sphere('k-head', 0.076, 18, 14), 0, y0 + 0.955, 0, 0, 0, 0, 0.95, 1.08, 1.0);
    add(this.geom('k-beard', () => new THREE.ConeGeometry(0.056, 0.115, 12)),
      0, y0 + 0.875, -0.032, Math.PI + 0.18, 0, 0, 0.95, 1, 0.8);
    add(this.sphere('k-hair-back', 0.065, 14, 10), 0, y0 + 0.945, 0.038, 0, 0, 0, 1.05, 1.05, 0.85);

    // Couronne royale radiée (bandeau + 7 pointes)
    add(this.cyl('k-crown-band', 0.078, 0.072, 0.048, 24), 0, y0 + 1.035, 0);
    const spike = this.geom('k-crown-spike', () => new THREE.ConeGeometry(0.018, 0.095, 8));
    const spikeCount = 7;
    for (let i = 0; i < spikeCount; i++) {
      const a = (i * Math.PI * 2) / spikeCount;
      add(spike, Math.cos(a) * 0.068, y0 + 1.10, Math.sin(a) * 0.068,
        Math.sin(a) * 0.18, 0, -Math.cos(a) * 0.18);
    }
    // Orbe discret au sommet intérieur de la couronne
    add(this.sphere('k-crown-cap', 0.058, 14, 10), 0, y0 + 1.055, 0, 0, 0, 0, 1, 0.65, 1);
  }

  dispose(): void {
    for (const g of this.geoms.values()) g.dispose();
    this.geoms.clear();
  }
}
