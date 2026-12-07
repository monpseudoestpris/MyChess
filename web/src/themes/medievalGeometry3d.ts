import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { PieceType } from '@rcg/shared';
import type { PieceSetProvider } from './stauntonGeometry3d';
import {
  buildLoftedGeometry,
  buildPleatedRobeGeometry,
  type LoftSample,
} from './greekSculptPrimitives';
import { buildRomanPaludamentumGeometry } from './romanSculptPrimitives';
import {
  MEDIEVAL_HEX_BASE_TOP_Y,
  buildBishopMitreGeometry,
  buildHeaterShieldGeometry,
  buildKettleHelmetGeometry,
  buildMedievalBannerGeometry,
  buildMedievalCrownGeometry,
  buildMedievalHexBaseGeometry,
} from './medievalSculptPrimitives';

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
 * Fournisseur 3D procédural de pièces médiévales gothiques (style Citadelle Médiévale) :
 * - Pion (`p`) : Fantassin au chapel de fer, écu médiéval & lance/hallebarde
 * - Tour (`r`) : Donjon cylindrique crénelé à mâchicoulis & meurtrières
 * - Cavalier (`n`) : Chevalier monté en armure sur destrier caparaçonné avec lance de joute
 * - Fou (`b`) : Évêque médiéval en chape drapée, mitre gothique pointue & crosse
 * - Dame (`q`) : Reine médiévale couronnée en robe & cape portant un étendard royal (oriflamme)
 * - Roi (`k`) : Roi médiéval en armure de plates, manteau royal, couronne à croix & grande épée
 */
export class ProceduralMedievalProvider implements PieceSetProvider {
  readonly id = 'procedural-medieval';
  readonly name = 'Médiéval Citadelle (sculpté)';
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

  private sphere(key: string, r: number, wSeg = 14, hSeg = 12): THREE.BufferGeometry {
    return this.geom(key, () => new THREE.SphereGeometry(r, wSeg, hSeg));
  }

  private cyl(key: string, rt: number, rb: number, h: number, seg = 16): THREE.BufferGeometry {
    return this.geom(key, () => new THREE.CylinderGeometry(rt, rb, h, seg));
  }

  private rbox(key: string, w: number, h: number, d: number, rad = 0.012): THREE.BufferGeometry {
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

    switch (type) {
      case 'p':
        add(this.geom('hex-base-std', () => buildMedievalHexBaseGeometry(0.32, false)));
        this.buildPawnInfantry(add);
        break;
      case 'r':
        this.buildRookKeepTower(add);
        break;
      case 'n':
        add(this.geom('hex-base-wide', () => buildMedievalHexBaseGeometry(0.37, false)));
        this.buildKnightMounted(add);
        break;
      case 'b':
        add(this.geom('hex-base-std', () => buildMedievalHexBaseGeometry(0.34, false)));
        this.buildBishopCleric(add);
        break;
      case 'q':
        add(this.geom('hex-base-royal', () => buildMedievalHexBaseGeometry(0.36, true)));
        this.buildQueenBanner(add);
        break;
      case 'k':
        add(this.geom('hex-base-royal', () => buildMedievalHexBaseGeometry(0.36, true)));
        this.buildKingSovereign(add);
        break;
    }

    return group;
  }

  /** Pion : Fantassin médiéval au chapel de fer, écu & lance droite. */
  private buildPawnInfantry(add: MeshAdder): void {
    const y0 = MEDIEVAL_HEX_BASE_TOP_Y;

    // Jambes & bottes
    add(this.cyl('p-leg', 0.042, 0.038, 0.28, 10), -0.062, y0 + 0.14, 0);
    add(this.cyl('p-leg', 0.042, 0.038, 0.28, 10), 0.062, y0 + 0.14, 0);

    // Surcot médiéval plissé
    add(this.geom('p-surcoat', () => buildPleatedRobeGeometry(0.14, 0.112, 0.26, 10, 0.011, 0.86)), 0, y0 + 0.20, 0);

    // Brigandine / torse & épaules
    add(this.cyl('p-torso', 0.122, 0.105, 0.25, 14), 0, y0 + 0.52, 0, 0, 0, 0, 1.05, 1, 0.84);
    add(this.sphere('p-shoulder', 0.056), -0.125, y0 + 0.61, 0);
    add(this.sphere('p-shoulder', 0.056), 0.125, y0 + 0.61, 0);

    // Tête & chapel de fer (kettle helmet)
    add(this.cyl('p-neck', 0.042, 0.048, 0.06, 10), 0, y0 + 0.67, 0);
    add(this.sphere('p-head', 0.08, 14, 12), 0, y0 + 0.74, 0, 0, 0, 0, 0.96, 1.05, 1.0);
    add(this.geom('p-kettle', buildKettleHelmetGeometry), 0, y0 + 0.76, 0);

    // Bras gauche + écu médiéval (heater shield)
    add(this.cyl('p-arm', 0.034, 0.03, 0.24, 10), -0.145, y0 + 0.50, -0.04, 0.35, 0, 0.16);
    add(this.geom('p-shield', () => buildHeaterShieldGeometry(0.20, 0.29)), -0.17, y0 + 0.46, -0.09, 0, -0.45, 0);

    // Bras droit + lance/hallebarde verticale
    add(this.cyl('p-arm', 0.034, 0.03, 0.24, 10), 0.145, y0 + 0.50, -0.04, 0.35, 0, -0.16);
    add(this.cyl('p-spear-shaft', 0.013, 0.013, 0.86, 8), 0.185, y0 + 0.44, -0.07);
    add(this.geom('p-spear-tip', () => new THREE.ConeGeometry(0.026, 0.14, 6)), 0.185, y0 + 0.92, -0.07);
  }

  /** Tour : Donjon cylindrique médiéval crénelé à mâchicoulis (identique au donjon au premier plan). */
  private buildRookKeepTower(add: MeshAdder): void {
    // Socle circulaire massif à degrés (ancré à y = 0)
    add(this.geom('r-base', () => new THREE.LatheGeometry([
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.365, 0.0),
      new THREE.Vector2(0.37, 0.045),
      new THREE.Vector2(0.34, 0.075),
      new THREE.Vector2(0.345, 0.115),
      new THREE.Vector2(0.295, 0.16),
      new THREE.Vector2(0.27, 0.19),
    ], 36)), 0, 0, 0);

    // Fût cylindrique du donjon
    add(this.cyl('r-tower-body', 0.245, 0.268, 0.64, 28), 0, 0.50, 0);

    // Bandeaux de pierre horizontaux (cordons)
    add(this.geom('r-ring-low', () => new THREE.TorusGeometry(0.262, 0.018, 8, 28)), 0, 0.34, 0, Math.PI / 2, 0, 0);
    add(this.geom('r-ring-mid', () => new THREE.TorusGeometry(0.252, 0.018, 8, 28)), 0, 0.62, 0, Math.PI / 2, 0, 0);

    // Contreforts verticaux autour du donjon
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      add(
        this.rbox('r-buttress', 0.065, 0.62, 0.055, 0.008),
        Math.cos(a) * 0.258, 0.49, Math.sin(a) * 0.258,
        0, -a, 0,
      );
    }

    // Collerette en encorbellement (mâchicoulis)
    add(this.cyl('r-corbel-flare', 0.32, 0.25, 0.13, 28), 0, 0.88, 0);
    // Corbeaux sculptés sous les créneaux
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      add(
        this.rbox('r-corbel', 0.045, 0.095, 0.065, 0.008),
        Math.cos(a) * 0.282, 0.85, Math.sin(a) * 0.282,
        0, -a, 0,
      );
    }

    // Plateforme de chemin de ronde & 10 créneaux massifs
    add(this.cyl('r-parapet-floor', 0.315, 0.315, 0.08, 28), 0, 0.98, 0);
    const merlons = 10;
    for (let i = 0; i < merlons; i++) {
      const a = (i / merlons) * Math.PI * 2;
      add(
        this.rbox('r-merlon', 0.105, 0.145, 0.095, 0.012),
        Math.cos(a) * 0.278, 1.09, Math.sin(a) * 0.278,
        0, -a + Math.PI / 2, 0,
      );
    }
  }

  /** Cavalier : Chevalier médiéval en armure monté sur destrier caparaçonné avec lance de joute. */
  private buildKnightMounted(add: MeshAdder): void {
    const y0 = MEDIEVAL_HEX_BASE_TOP_Y;

    // Corps du destrier + caparaçon drapé tombant presque jusqu'au socle
    add(this.geom('n-barding', () => buildPleatedRobeGeometry(0.185, 0.155, 0.34, 12, 0.014, 1.48)), 0, y0 + 0.08, 0.02);
    const horseBody = this.loft('n-horse-body', [
      { x: 0, y: y0 + 0.40, z: 0.22, rx: 0.13, rz: 0.13 },
      { x: 0, y: y0 + 0.43, z: 0.02, rx: 0.145, rz: 0.145 },
      { x: 0, y: y0 + 0.48, z: -0.16, rx: 0.135, rz: 0.14 },
    ], 14);
    add(horseBody);

    // Encolure et tête caparaçonnée (chanfrein) orientée vers -Z
    const horseNeck = this.loft('n-horse-neck', [
      { x: 0, y: y0 + 0.46, z: -0.15, rx: 0.105, rz: 0.12 },
      { x: 0, y: y0 + 0.64, z: -0.20, rx: 0.08, rz: 0.095 },
      { x: 0, y: y0 + 0.78, z: -0.22, rx: 0.062, rz: 0.075 },
    ], 12);
    add(horseNeck);

    const horseHead = this.loft('n-horse-head', [
      { x: 0, y: y0 + 0.78, z: -0.20, rx: 0.062, rz: 0.065 },
      { x: 0, y: y0 + 0.71, z: -0.32, rx: 0.044, rz: 0.046 },
      { x: 0, y: y0 + 0.65, z: -0.38, rx: 0.032, rz: 0.034 },
    ], 10);
    add(horseHead);

    // Pattes du cheval ancrées sur le socle
    for (const sx of [-0.095, 0.095]) {
      add(this.cyl('n-horse-leg', 0.036, 0.03, 0.34, 10), sx, y0 + 0.17, 0.16);
      add(this.cyl('n-horse-leg', 0.036, 0.03, 0.34, 10), sx, y0 + 0.17, -0.14);
    }

    // Cavalier en armure assis en selle
    add(this.cyl('n-rider-torso', 0.115, 0.095, 0.28, 14), 0, y0 + 0.68, 0.04, 0.08, 0, 0, 1.06, 1, 0.85);
    add(this.geom('n-rider-cape', () => buildRomanPaludamentumGeometry(0.14, 0.20, 0.44)), 0, y0 + 0.80, 0.07);
    add(this.sphere('n-rider-pauldron', 0.058), -0.12, y0 + 0.79, 0.04);
    add(this.sphere('n-rider-pauldron', 0.058), 0.12, y0 + 0.79, 0.04);

    // Grand heaume médiéval
    add(this.cyl('n-rider-helm', 0.074, 0.078, 0.14, 14), 0, y0 + 0.90, 0.02);
    add(this.sphere('n-rider-helm-top', 0.074), 0, y0 + 0.96, 0.02, 0, 0, 0, 1, 0.65, 1);

    // Écu au bras gauche & grande lance de joute au bras droit
    add(this.geom('n-shield', () => buildHeaterShieldGeometry(0.19, 0.27)), -0.16, y0 + 0.68, -0.05, 0, -0.35, 0);
    add(this.cyl('n-lance', 0.011, 0.022, 1.08, 10), 0.17, y0 + 0.78, -0.05, -0.12, 0, -0.04);
  }

  /** Fou : Évêque médiéval en chape drapée, mitre gothique pointue & crosse. */
  private buildBishopCleric(add: MeshAdder): void {
    const y0 = MEDIEVAL_HEX_BASE_TOP_Y;

    // Longue soutane / chape plissée jusqu'au socle
    add(this.geom('b-robe', () => buildPleatedRobeGeometry(0.20, 0.128, 0.68, 16, 0.015, 0.88)), 0, y0, 0);
    // Chasuble / manteau d'épaules
    add(this.cyl('b-torso', 0.142, 0.125, 0.28, 16), 0, y0 + 0.76, 0, 0, 0, 0, 1.05, 1, 0.86);
    add(this.geom('b-cape', () => buildRomanPaludamentumGeometry(0.17, 0.23, 0.70)), 0, y0 + 0.86, 0.01);

    // Cou, tête & mitre épiscopale gothique
    add(this.cyl('b-neck', 0.045, 0.052, 0.07, 12), 0, y0 + 0.93, 0);
    add(this.sphere('b-head', 0.088, 14, 12), 0, y0 + 1.01, 0, 0, 0, 0, 0.95, 1.06, 1.0);
    add(this.geom('b-mitre', buildBishopMitreGeometry), 0, y0 + 1.04, 0);

    // Bras & crosse épiscopale
    add(this.cyl('b-arm', 0.036, 0.032, 0.25, 10), -0.14, y0 + 0.74, -0.05, 0.55, 0, 0.25);
    add(this.cyl('b-arm', 0.036, 0.032, 0.25, 10), 0.145, y0 + 0.75, -0.05, 0.45, 0, -0.22);
    add(this.cyl('b-crosier', 0.014, 0.014, 1.04, 10), 0.19, y0 + 0.54, -0.07);
    add(this.geom('b-crosier-hook', () => new THREE.TorusGeometry(0.052, 0.014, 8, 18, Math.PI * 1.45)), 0.19, y0 + 1.10, -0.07, 0, Math.PI / 2, 0);
  }

  /** Dame : Reine médiévale couronnée en robe & cape portant l'étendard royal (oriflamme). */
  private buildQueenBanner(add: MeshAdder): void {
    const y0 = 0.19; // socle double degré

    // Robe médiévale longue plissée
    add(this.geom('q-gown', () => buildPleatedRobeGeometry(0.22, 0.118, 0.72, 18, 0.015, 0.9)), 0, y0, 0);

    // Corsage cuirassé & manteau royal
    add(this.cyl('q-torso', 0.128, 0.112, 0.29, 16), 0, y0 + 0.84, 0, 0, 0, 0, 1.04, 1, 0.84);
    add(this.geom('q-cloak', () => buildRomanPaludamentumGeometry(0.17, 0.24, 0.76)), 0, y0 + 0.94, 0.01);

    // Cou, tête & couronne médiévale gothique
    add(this.cyl('q-neck', 0.042, 0.05, 0.075, 12), 0, y0 + 1.01, 0);
    add(this.sphere('q-head', 0.088, 14, 12), 0, y0 + 1.10, 0, 0, 0, 0, 0.95, 1.06, 1.0);
    add(this.geom('q-crown', () => buildMedievalCrownGeometry(0.086, 6, false)), 0, y0 + 1.15, 0);

    // Bras gauche + bras droit tenant la hampe de l'étendard royal
    add(this.cyl('q-arm', 0.034, 0.03, 0.25, 10), -0.145, y0 + 0.80, -0.04, 0.35, 0, 0.22);
    add(this.cyl('q-arm', 0.034, 0.03, 0.25, 10), 0.15, y0 + 0.82, -0.05, 0.45, 0, -0.22);

    // Hampe de l'étendard + pointe + oriflamme flottante
    add(this.cyl('q-pole', 0.013, 0.013, 1.16, 10), 0.20, y0 + 0.58, -0.07);
    add(this.geom('q-finial', () => new THREE.ConeGeometry(0.024, 0.10, 6)), 0.20, y0 + 1.21, -0.07);
    add(this.geom('q-banner', buildMedievalBannerGeometry), 0.20, y0 + 1.13, -0.07, 0, 0.35, 0);
  }

  /** Roi : Roi médiéval en armure de plates, grand manteau royal, couronne à croix & épée. */
  private buildKingSovereign(add: MeshAdder): void {
    const y0 = 0.19; // socle double degré

    // Jambes en grèves d'armure + cotte de mailles
    add(this.cyl('k-leg', 0.052, 0.046, 0.38, 12), -0.076, y0 + 0.19, 0);
    add(this.cyl('k-leg', 0.052, 0.046, 0.38, 12), 0.076, y0 + 0.19, 0);
    add(this.geom('k-surcoat', () => buildPleatedRobeGeometry(0.19, 0.145, 0.38, 14, 0.014, 0.88)), 0, y0 + 0.26, 0);

    // Cuirasse royale & épaulières d'armure
    add(this.cyl('k-torso', 0.158, 0.135, 0.38, 16), 0, y0 + 0.76, 0, 0, 0, 0, 1.08, 1, 0.85);
    add(this.sphere('k-pauldron', 0.074), -0.17, y0 + 0.91, 0, 0, 0, 0.16, 1.12, 0.86, 0.96);
    add(this.sphere('k-pauldron', 0.074), 0.17, y0 + 0.91, 0, 0, 0, -0.16, 1.12, 0.86, 0.96);

    // Long manteau royal tombant jusqu'au socle
    add(this.geom('k-mantle', () => buildRomanPaludamentumGeometry(0.20, 0.27, 0.90)), 0, y0 + 0.93, 0.01);

    // Cou, tête royale & couronne gothique surmontée d'une croix
    add(this.cyl('k-neck', 0.052, 0.06, 0.095, 12), 0, y0 + 1.02, 0);
    add(this.sphere('k-head', 0.104, 16, 14), 0, y0 + 1.14, 0, 0, 0, 0, 0.96, 1.08, 1.02);
    add(this.geom('k-crown', () => buildMedievalCrownGeometry(0.104, 8, true)), 0, y0 + 1.21, 0);

    // Bras & grande épée royale plantée devant lui
    add(this.cyl('k-arm', 0.042, 0.036, 0.30, 10), -0.17, y0 + 0.77, -0.06, 0.55, 0, 0.28);
    add(this.cyl('k-arm', 0.042, 0.036, 0.30, 10), 0.17, y0 + 0.77, -0.06, 0.55, 0, -0.28);
    // Lame, garde en croix & pommeau de la grande épée
    add(this.rbox('k-sword-blade', 0.04, 0.68, 0.016, 0.004), 0, y0 + 0.34, -0.18);
    add(this.rbox('k-sword-guard', 0.21, 0.028, 0.032, 0.006), 0, y0 + 0.68, -0.18);
    add(this.cyl('k-sword-hilt', 0.018, 0.018, 0.13, 8), 0, y0 + 0.76, -0.18);
    add(this.sphere('k-sword-pommel', 0.032), 0, y0 + 0.84, -0.18);
  }

  dispose(): void {
    for (const g of this.geoms.values()) g.dispose();
    this.geoms.clear();
  }
}
