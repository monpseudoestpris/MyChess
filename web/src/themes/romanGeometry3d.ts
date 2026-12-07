import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { PieceType } from '@rcg/shared';
import type { PieceSetProvider } from './stauntonGeometry3d';
import {
  buildCorinthianCrestGeometry,
  buildFlutedColumnGeometry,
  buildLoftedGeometry,
  buildPegasusWingGeometry,
  buildPleatedRobeGeometry,
  type LoftSample,
} from './greekSculptPrimitives';
import {
  ROMAN_PEDESTAL_TOP_Y,
  buildRomanAquilaGeometry,
  buildRomanLaurelCrownGeometry,
  buildRomanPaludamentumGeometry,
  buildRomanPedestalGeometry,
  buildRomanScutumGeometry,
} from './romanSculptPrimitives';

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
 * Fournisseur 3D procédural de pièces romaines impériales (style Acropole / Rome Antique) :
 * - Pion (`p`) : Légionnaire romain en lorica avec casque galea à cimier, scutum courbé & gladius
 * - Tour (`r`) : Colonne romaine cannelée sur base attique, chapiteau corinthien & abaque
 * - Cavalier (`n`) : Destrier ailé / Pégase impérial cabré aux ailes déployées
 * - Fou (`b`) : Sénateur / Aquilifer romain en toge drapée portant l'étendard à l'aigle (Aquila)
 * - Dame (`q`) : Impératrice romaine (Augusta) en stola plissée, diadème impérial & sceptre
 * - Roi (`k`) : Empereur romain (Imperator) en cuirasse, cape paludamentum, laurier & sceptre à l'aigle
 */
export class ProceduralRomanProvider implements PieceSetProvider {
  readonly id = 'procedural-roman';
  readonly name = 'Romain Impérial (sculpté)';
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

  private sphere(key: string, r: number, wSeg = 16, hSeg = 12): THREE.BufferGeometry {
    return this.geom(key, () => new THREE.SphereGeometry(r, wSeg, hSeg));
  }

  private cyl(key: string, rt: number, rb: number, h: number, seg = 16): THREE.BufferGeometry {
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

    // Socle impérial mouluré ancré à y = 0.
    add(this.geom('roman-pedestal', buildRomanPedestalGeometry));

    switch (type) {
      case 'p':
        this.buildPawnLegionary(add);
        break;
      case 'r':
        this.buildRookColumn(add);
        break;
      case 'n':
        this.buildKnightPegasus(add);
        break;
      case 'b':
        this.buildBishopAquilifer(add);
        break;
      case 'q':
        this.buildQueenAugusta(add);
        break;
      case 'k':
        this.buildKingImperator(add);
        break;
    }

    return group;
  }

  /** Pion : Légionnaire romain en lorica segmentata, casque galea à cimier, scutum courbé & gladius. */
  private buildPawnLegionary(add: MeshAdder): void {
    const y0 = ROMAN_PEDESTAL_TOP_Y;

    // Jambes en appui solide
    add(this.cyl('p-leg', 0.044, 0.04, 0.24, 12), -0.068, y0 + 0.12, 0.01);
    add(this.cyl('p-leg', 0.044, 0.04, 0.24, 12), 0.068, y0 + 0.12, -0.01);

    // Tunique militaire plissée (pteruges)
    add(this.geom('p-tunic', () => buildPleatedRobeGeometry(0.145, 0.12, 0.20, 12, 0.012, 0.86)), 0, y0 + 0.18, 0);

    // Cuirasse (lorica segmentata)
    add(this.cyl('p-torso', 0.128, 0.108, 0.24, 16), 0, y0 + 0.45, 0, 0, 0, 0, 1.04, 1, 0.84);
    // Épaulières segmentées
    add(this.sphere('p-pauldron', 0.065), -0.135, y0 + 0.54, 0, 0, 0, 0.2, 1.1, 0.82, 0.95);
    add(this.sphere('p-pauldron', 0.065), 0.135, y0 + 0.54, 0, 0, 0, -0.2, 1.1, 0.82, 0.95);

    // Cou, tête & casque romain galea
    add(this.cyl('p-neck', 0.045, 0.052, 0.07, 12), 0, y0 + 0.60, 0);
    add(this.sphere('p-head', 0.088, 16, 14), 0, y0 + 0.68, 0, 0, 0, 0, 0.96, 1.06, 1.02);
    // Visière + protège-nuque du casque galea
    add(this.cyl('p-helmet-brim', 0.105, 0.115, 0.025, 16), 0, y0 + 0.66, 0.01, 0.16, 0, 0);
    // Cimier romain
    add(this.geom('p-crest', buildCorinthianCrestGeometry), 0, y0 + 0.74, 0.01, 0, 0, 0, 0.82, 0.82, 0.82);

    // Bras gauche portant le grand bouclier scutum romain
    add(this.cyl('p-arm', 0.036, 0.032, 0.22, 10), -0.155, y0 + 0.43, -0.05, 0.45, 0, 0.18);
    add(
      this.geom('p-scutum', () => buildRomanScutumGeometry(0.24, 0.39, 0.026)),
      -0.175, y0 + 0.39, -0.12,
      0.04, -0.42, 0.03,
    );

    // Bras droit tenant le glaive (gladius)
    add(this.cyl('p-arm', 0.036, 0.032, 0.22, 10), 0.155, y0 + 0.43, -0.05, 0.55, 0, -0.18);
    add(this.cyl('p-gladius-hilt', 0.015, 0.015, 0.085, 8), 0.175, y0 + 0.37, -0.14, 0.65, 0, -0.1);
    add(this.rbox('p-gladius-guard', 0.075, 0.018, 0.024, 0.005), 0.18, y0 + 0.40, -0.17, 0.65, 0, -0.1);
    add(this.rbox('p-gladius-blade', 0.028, 0.27, 0.012, 0.004), 0.19, y0 + 0.52, -0.24, 0.65, 0, -0.1);
  }

  /** Tour : Colonne romaine cannelée sur base attique, chapiteau corinthien & abaque carré. */
  private buildRookColumn(add: MeshAdder): void {
    const y0 = ROMAN_PEDESTAL_TOP_Y;

    // Base attique (plinthe carrée + double tore)
    add(this.rbox('r-plinth', 0.44, 0.055, 0.44, 0.012), 0, y0 + 0.028, 0);
    add(this.geom('r-attic-base', () => new THREE.LatheGeometry([
      new THREE.Vector2(0.215, 0),
      new THREE.Vector2(0.225, 0.025),
      new THREE.Vector2(0.192, 0.045),
      new THREE.Vector2(0.205, 0.068),
      new THREE.Vector2(0.168, 0.09),
    ], 36)), 0, y0 + 0.052, 0);

    // Fût cannelé à 18 cannelures
    add(this.geom('r-shaft', () => buildFlutedColumnGeometry(0.162, 0.138, 0.64, 18, 18)), 0, y0 + 0.14, 0);

    // Chapiteau corinthien stylisé (astragale + couronne d'acanthe + échine + abaque mouluré)
    add(this.geom('r-capital', () => new THREE.LatheGeometry([
      new THREE.Vector2(0.14, 0),
      new THREE.Vector2(0.16, 0.02),
      new THREE.Vector2(0.15, 0.042),
      new THREE.Vector2(0.185, 0.085),
      new THREE.Vector2(0.225, 0.135),
      new THREE.Vector2(0.235, 0.155),
    ], 36)), 0, y0 + 0.77, 0);

    // Feuilles d'acanthe en relief autour du chapiteau
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      add(
        this.sphere('r-acanthus', 0.036, 10, 8),
        Math.cos(a) * 0.17, y0 + 0.84, Math.sin(a) * 0.17,
        0, -a, 0.25,
        0.75, 1.45, 0.65,
      );
    }

    // Abaque supérieur carré à bords biseautés
    add(this.rbox('r-abacus', 0.45, 0.068, 0.45, 0.015), 0, y0 + 0.94, 0);
  }

  /** Cavalier : Destrier impérial / Pégase cabré ailé (silhouette fidèle à la photo). */
  private buildKnightPegasus(add: MeshAdder): void {
    const y0 = ROMAN_PEDESTAL_TOP_Y;

    // Corps & croupe cabrée
    const body = this.loft('n-body', [
      { x: 0, y: y0 + 0.25, z: 0.16, rx: 0.115, rz: 0.125 },
      { x: 0, y: y0 + 0.39, z: 0.07, rx: 0.125, rz: 0.145 },
      { x: 0, y: y0 + 0.56, z: -0.04, rx: 0.135, rz: 0.155 },
      { x: 0, y: y0 + 0.69, z: -0.09, rx: 0.11, rz: 0.125 },
    ], 16);
    add(body);

    // Encolure arquée puissante
    const neck = this.loft('n-neck', [
      { x: 0, y: y0 + 0.64, z: -0.08, rx: 0.105, rz: 0.12 },
      { x: 0, y: y0 + 0.79, z: -0.10, rx: 0.088, rz: 0.108 },
      { x: 0, y: y0 + 0.93, z: -0.12, rx: 0.072, rz: 0.092 },
      { x: 0, y: y0 + 1.01, z: -0.16, rx: 0.062, rz: 0.075 },
    ], 14);
    add(neck);

    // Tête & museau sculptés orientés vers -Z
    const head = this.loft('n-head', [
      { x: 0, y: y0 + 1.00, z: -0.13, rx: 0.068, rz: 0.072 },
      { x: 0, y: y0 + 0.96, z: -0.23, rx: 0.056, rz: 0.058 },
      { x: 0, y: y0 + 0.89, z: -0.32, rx: 0.042, rz: 0.044 },
      { x: 0, y: y0 + 0.86, z: -0.36, rx: 0.032, rz: 0.034 },
    ], 12);
    add(head);

    // Oreilles & crinière impériale
    add(this.geom('n-ear', () => new THREE.ConeGeometry(0.022, 0.075, 8)), -0.036, y0 + 1.06, -0.13, -0.18, 0, 0.2);
    add(this.geom('n-ear', () => new THREE.ConeGeometry(0.022, 0.075, 8)), 0.036, y0 + 1.06, -0.13, -0.18, 0, -0.2);
    add(this.geom('n-mane', buildCorinthianCrestGeometry), 0, y0 + 0.88, -0.05, 0.35, 0, 0, 0.92, 1.15, 0.95);

    // Jambes arrière ancrées sur le socle
    for (const side of [-1, 1] as const) {
      const hindLeg = this.loft(`n-hind-${side}`, [
        { x: side * 0.085, y: y0 + 0.31, z: 0.14, rx: 0.055, rz: 0.065 },
        { x: side * 0.09, y: y0 + 0.16, z: 0.17, rx: 0.038, rz: 0.042 },
        { x: side * 0.085, y: y0 + 0.02, z: 0.12, rx: 0.032, rz: 0.038 },
      ], 10);
      add(hindLeg);

      // Jambes avant cabrées
      const foreLeg = this.loft(`n-fore-${side}`, [
        { x: side * 0.095, y: y0 + 0.56, z: -0.09, rx: 0.044, rz: 0.048 },
        { x: side * 0.105, y: y0 + 0.45, z: -0.22, rx: 0.032, rz: 0.034 },
        { x: side * 0.095, y: y0 + 0.32, z: -0.18, rx: 0.026, rz: 0.03 },
      ], 10);
      add(foreLeg);
    }

    // Queue fluide reliant le dos au socle (stabilité sculpturale)
    const tail = this.loft('n-tail', [
      { x: 0, y: y0 + 0.32, z: 0.22, rx: 0.044, rz: 0.048 },
      { x: 0, y: y0 + 0.20, z: 0.28, rx: 0.052, rz: 0.058 },
      { x: 0, y: y0 + 0.04, z: 0.22, rx: 0.042, rz: 0.046 },
    ], 10);
    add(tail);

    // Ailes de Pégase déployées
    add(this.geom('n-wing-l', () => buildPegasusWingGeometry(-1)), -0.09, y0 + 0.56, 0.02, 0.06, 0, 0, 0.92, 0.92, 0.92);
    add(this.geom('n-wing-r', () => buildPegasusWingGeometry(1)), 0.09, y0 + 0.56, 0.02, 0.06, 0, 0, 0.92, 0.92, 0.92);
  }

  /** Fou : Sénateur / Aquilifer romain en toge drapée tenant l'étendard à l'aigle (Aquila). */
  private buildBishopAquilifer(add: MeshAdder): void {
    const y0 = ROMAN_PEDESTAL_TOP_Y;

    // Toge romaine plissée tombant jusqu'au socle
    add(this.geom('b-toga', () => buildPleatedRobeGeometry(0.195, 0.132, 0.62, 16, 0.015, 0.88)), 0, y0, 0);

    // Buste drapé + bande de toge transversale (sinus)
    add(this.cyl('b-torso', 0.138, 0.125, 0.28, 16), 0, y0 + 0.72, 0, 0, 0, 0, 1.06, 1, 0.84);
    add(this.geom('b-sash', () => new THREE.TorusGeometry(0.145, 0.032, 10, 24)), 0, y0 + 0.72, 0, 0.92, 0.28, 0.55);

    // Tête noble & couronne de laurier
    add(this.cyl('b-neck', 0.046, 0.054, 0.075, 12), 0, y0 + 0.89, 0);
    add(this.sphere('b-head', 0.092, 16, 14), 0, y0 + 0.98, 0, 0, 0, 0, 0.95, 1.08, 1.0);
    add(this.geom('b-laurel', () => buildRomanLaurelCrownGeometry(0.088)), 0, y0 + 1.01, 0, 0.14, 0, 0);

    // Bras gauche replié tenant un rouleau (volumen)
    add(this.cyl('b-arm', 0.038, 0.034, 0.24, 10), -0.14, y0 + 0.68, -0.05, 0.55, 0, 0.25);
    add(this.cyl('b-scroll', 0.022, 0.022, 0.14, 10), -0.08, y0 + 0.62, -0.14, 0.1, 0.2, 1.15);

    // Bras droit tenant la hampe de l'étendard romain (Aquila)
    add(this.cyl('b-arm', 0.038, 0.034, 0.24, 10), 0.155, y0 + 0.70, -0.04, 0.4, 0, -0.22);
    add(this.cyl('b-staff', 0.015, 0.015, 1.04, 10), 0.21, y0 + 0.52, -0.08);
    // Médaillons (phalerae) sur la hampe
    add(this.cyl('b-phalera', 0.042, 0.042, 0.018, 14), 0.21, y0 + 0.84, -0.08, Math.PI / 2, 0, 0);
    add(this.cyl('b-phalera', 0.042, 0.042, 0.018, 14), 0.21, y0 + 0.94, -0.08, Math.PI / 2, 0, 0);
    // Aigle impérial (Aquila) au sommet
    add(this.geom('b-aquila', () => buildRomanAquilaGeometry(0.9)), 0.21, y0 + 1.03, -0.08);
  }

  /** Dame : Impératrice romaine (Augusta) en stola plissée, manteau palla, diadème impérial & sceptre. */
  private buildQueenAugusta(add: MeshAdder): void {
    const y0 = ROMAN_PEDESTAL_TOP_Y;

    // Longue stola plissée fluide
    add(this.geom('q-stola', () => buildPleatedRobeGeometry(0.215, 0.118, 0.72, 18, 0.015, 0.9)), 0, y0, 0);

    // Buste & manteau (palla) drapé sur les épaules
    add(this.cyl('q-torso', 0.125, 0.112, 0.28, 16), 0, y0 + 0.83, 0, 0, 0, 0, 1.02, 1, 0.84);
    add(this.geom('q-palla', () => buildRomanPaludamentumGeometry(0.16, 0.22, 0.64)), 0, y0 + 0.93, 0.01);

    // Cou élancé, tête & chignon romain classique
    add(this.cyl('q-neck', 0.042, 0.05, 0.08, 12), 0, y0 + 1.00, 0);
    add(this.sphere('q-head', 0.088, 16, 14), 0, y0 + 1.09, 0, 0, 0, 0, 0.94, 1.06, 1.0);
    add(this.sphere('q-chignon', 0.052, 12, 10), 0, y0 + 1.09, 0.085);

    // Diadème impérial à double bandeau & crête solaire
    add(this.geom('q-diadem', () => buildRomanLaurelCrownGeometry(0.086)), 0, y0 + 1.13, 0, 0.18, 0, 0);
    add(this.geom('q-tiara', () => new THREE.ConeGeometry(0.058, 0.095, 6)), 0, y0 + 1.20, -0.02, -0.15, 0, 0);

    // Bras & sceptre impérial
    add(this.cyl('q-arm', 0.034, 0.03, 0.25, 10), -0.14, y0 + 0.79, -0.04, 0.45, 0, 0.22);
    add(this.cyl('q-arm', 0.034, 0.03, 0.25, 10), 0.145, y0 + 0.80, -0.04, 0.42, 0, -0.22);
    add(this.cyl('q-scepter', 0.013, 0.013, 1.06, 10), 0.20, y0 + 0.55, -0.07);
    add(this.sphere('q-orb', 0.038, 14, 12), 0.20, y0 + 1.10, -0.07);
    add(this.sphere('q-orb-left', 0.04, 12, 10), -0.14, y0 + 0.69, -0.12);
  }

  /** Roi : Empereur romain (Imperator / César) en cuirasse, cape paludamentum, laurier & sceptre à l'aigle. */
  private buildKingImperator(add: MeshAdder): void {
    const y0 = ROMAN_PEDESTAL_TOP_Y;

    // Jambes cuirassées + jupe de cuir (pteruges)
    add(this.cyl('k-leg', 0.052, 0.046, 0.34, 12), -0.075, y0 + 0.17, 0.01);
    add(this.cyl('k-leg', 0.052, 0.046, 0.34, 12), 0.075, y0 + 0.17, -0.01);
    add(this.geom('k-pteruges', () => buildPleatedRobeGeometry(0.185, 0.145, 0.34, 14, 0.014, 0.88)), 0, y0 + 0.24, 0);

    // Cuirasse musculaire impériale (lorica musculata) & ceinturon (cingulum)
    add(this.cyl('k-torso', 0.155, 0.132, 0.36, 18), 0, y0 + 0.72, 0, 0, 0, 0, 1.08, 1, 0.84);
    add(this.geom('k-belt', () => new THREE.TorusGeometry(0.142, 0.022, 8, 22)), 0, y0 + 0.58, 0, Math.PI / 2, 0, 0);
    // Épaulières impériales
    add(this.sphere('k-pauldron', 0.074), -0.165, y0 + 0.86, 0, 0, 0, 0.18, 1.12, 0.84, 0.96);
    add(this.sphere('k-pauldron', 0.074), 0.165, y0 + 0.86, 0, 0, 0, -0.18, 1.12, 0.84, 0.96);

    // Grande cape impériale (paludamentum) descendant derrière lui
    add(this.geom('k-cape', () => buildRomanPaludamentumGeometry(0.19, 0.26, 0.82)), 0, y0 + 0.88, 0.01);

    // Cou, tête impériale & couronne de laurier + crête impériale
    add(this.cyl('k-neck', 0.052, 0.06, 0.085, 12), 0, y0 + 0.94, 0);
    add(this.sphere('k-head', 0.102, 16, 14), 0, y0 + 1.05, 0, 0, 0, 0, 0.96, 1.08, 1.02);
    add(this.geom('k-laurel', () => buildRomanLaurelCrownGeometry(0.102)), 0, y0 + 1.09, 0, 0.14, 0, 0);
    // Couronne radiée impériale au sommet (signature visuelle immédiate du Roi)
    for (let i = 0; i < 7; i++) {
      const a = -0.95 + (i / 6) * 1.9;
      add(
        this.geom('k-ray', () => new THREE.ConeGeometry(0.015, 0.105, 6)),
        Math.sin(a) * 0.082, y0 + 1.18, -Math.cos(a) * 0.065,
        -0.32 * Math.cos(a), 0, -0.32 * Math.sin(a),
      );
    }

    // Bras gauche portant le globe impérial (orbis)
    add(this.cyl('k-arm', 0.042, 0.036, 0.28, 10), -0.175, y0 + 0.74, -0.05, 0.5, 0, 0.2);
    add(this.sphere('k-orbis', 0.056, 14, 12), -0.16, y0 + 0.64, -0.15);

    // Bras droit tenant le sceptre impérial surmonté de l'Aigle (Scipio Eburneus)
    add(this.cyl('k-arm', 0.042, 0.036, 0.28, 10), 0.18, y0 + 0.75, -0.05, 0.45, 0, -0.2);
    add(this.cyl('k-scepter', 0.016, 0.016, 1.24, 10), 0.23, y0 + 0.62, -0.08);
    add(this.geom('k-aquila', () => buildRomanAquilaGeometry(1.05)), 0.23, y0 + 1.24, -0.08);
  }

  dispose(): void {
    for (const g of this.geoms.values()) g.dispose();
    this.geoms.clear();
  }
}
