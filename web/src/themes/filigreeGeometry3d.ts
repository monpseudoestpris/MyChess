import * as THREE from 'three';
import type { PieceType } from '@rcg/shared';
import type { PieceSetProvider } from './stauntonGeometry3d';
import {
  buildElvishHoodGeometry,
  buildFiligreeCoreGeometry,
  buildFiligreeKnightParts,
  buildGothicCrownGeometry,
  buildHelicalLatticeGeometry,
  buildSpiralBaseBandsGeometry,
  buildVerticalRibsGeometry,
  type RadiusProfileFn,
} from './filigreeSculptPrimitives';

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
 * Fournisseur 3D procédural « Filigrane Elfique (Forgé) » :
 * Pièces métalliques gothiques/elfiques ajourées à treillis losangés, ogives acérées et patine oxydée sombre.
 */
export class ProceduralFiligreeProvider implements PieceSetProvider {
  readonly id = 'procedural-filigree';
  readonly name = 'Filigrane Elfique (Forgé)';
  readonly usesOwnMaterials = false;
  private geoms = new Map<string, THREE.BufferGeometry>();
  private patinas = new Map<string, THREE.Material>();

  private geom(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
    let g = this.geoms.get(key);
    if (!g) {
      g = make();
      this.geoms.set(key, g);
    }
    return g;
  }

  /**
   * Matériau interne oxydé sombre dérivé automatiquement du matériau métallique actif,
   * afin de faire ressortir le contraste du filigrane en relief (argent ou bronze).
   */
  private patina(source: THREE.Material): THREE.Material {
    let m = this.patinas.get(source.uuid);
    if (!m) {
      const baseColor =
        source instanceof THREE.MeshStandardMaterial
          ? source.color.clone().multiplyScalar(0.32)
          : new THREE.Color('#22201e');
      m = new THREE.MeshStandardMaterial({
        color: baseColor,
        roughness: 0.66,
        metalness: 0.42,
      });
      this.patinas.set(source.uuid, m);
    }
    return m;
  }

  createPiece(type: PieceType, material: THREE.Material): THREE.Object3D {
    const group = new THREE.Group();
    const darkMat = this.patina(material);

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

    switch (type) {
      case 'p':
        this.buildPawn(add, material, darkMat);
        break;
      case 'r':
        this.buildRook(add, material, darkMat);
        break;
      case 'n':
        this.buildKnight(add, material, darkMat);
        break;
      case 'b':
        this.buildBishop(add, material, darkMat);
        break;
      case 'q':
        this.buildQueen(add, material, darkMat);
        break;
      case 'k':
        this.buildKing(add, material, darkMat);
        break;
    }

    return group;
  }

  /** Pion : Base évasée à ogives nervurées et capuche/heaume elfique effilé vers l'arrière. */
  private buildPawn(add: MeshAdder, metal: THREE.Material, dark: THREE.Material): void {
    const profile: RadiusProfileFn = (t) =>
      0.245 * Math.pow(1 - t, 1.35) + 0.088 * t + Math.sin(t * Math.PI) * 0.02;

    add(this.geom('fg-p-core', () => buildFiligreeCoreGeometry(profile, 0, 0.46, 0.022)), dark);
    add(this.geom('fg-p-lattice', () => buildHelicalLatticeGeometry(profile, 0, 0.45, 5, 0.32, 0.016, 14)), metal);
    add(this.geom('fg-p-ribs', () => buildVerticalRibsGeometry(profile, 0, 0.45, 5, 0.015, 14)), metal);

    // Capuche elfique effilée vers l'arrière + renfoncement sombre du visage
    add(this.geom('fg-p-hood', buildElvishHoodGeometry), metal, 0, 0.46, 0.01);
    add(this.geom('fg-p-cowl-dark', () => new THREE.SphereGeometry(0.082, 16, 12)), dark, 0, 0.56, -0.045, 0, 0, 0, 0.85, 1.15, 0.85);
  }

  /** Cavalier : Destrier elfique ciselé aux lames de crinière courbes en couches parallèles. */
  private buildKnight(add: MeshAdder, metal: THREE.Material, dark: THREE.Material): void {
    if (!this.geoms.has('fg-n-core') || !this.geoms.has('fg-n-ribs')) {
      const { core, ribs } = buildFiligreeKnightParts();
      this.geoms.set('fg-n-core', core);
      this.geoms.set('fg-n-ribs', ribs);
    }
    add(this.geoms.get('fg-n-core')!, dark);
    add(this.geoms.get('fg-n-ribs')!, metal);
  }

  /** Fou : Silhouette ogivale élancée, deux pointes d'épaule et fleuron losangé acéré au sommet. */
  private buildBishop(add: MeshAdder, metal: THREE.Material, dark: THREE.Material): void {
    const profile: RadiusProfileFn = (t) => {
      if (t < 0.65) {
        const u = t / 0.65;
        return THREE.MathUtils.lerp(0.26, 0.115, Math.pow(u, 0.85));
      }
      const u = (t - 0.65) / 0.35;
      return THREE.MathUtils.lerp(0.115, 0.158, u);
    };

    add(this.geom('fg-b-core', () => buildFiligreeCoreGeometry(profile, 0, 0.78, 0.022)), dark);
    add(this.geom('fg-b-lattice', () => buildHelicalLatticeGeometry(profile, 0, 0.76, 6, 0.42, 0.015, 16)), metal);
    add(this.geom('fg-b-ribs', () => buildVerticalRibsGeometry(profile, 0, 0.78, 6, 0.016, 16)), metal);

    // Deux pointes latérales acérées aux épaules
    const barb = this.geom('fg-b-barb', () => new THREE.ConeGeometry(0.032, 0.15, 6));
    add(barb, metal, -0.155, 0.80, 0, 0, 0, 0.22);
    add(barb, metal, 0.155, 0.80, 0, 0, 0, -0.22);

    // Col et fleuron losangé (fer de lance gothique) au sommet
    add(this.geom('fg-b-neck', () => new THREE.CylinderGeometry(0.058, 0.095, 0.12, 14)), dark, 0, 0.81, 0);
    add(this.geom('fg-b-finial-core', () => new THREE.OctahedronGeometry(0.092, 0)), metal, 0, 0.96, 0, 0, Math.PI / 4, 0, 0.72, 1.48, 0.72);
    add(this.geom('fg-b-finial-ring', () => new THREE.TorusGeometry(0.072, 0.013, 8, 20)), metal, 0, 0.86, 0, Math.PI / 2);
  }

  /** Tour : Fût sablier gainé d'un treillis losangé croisé et couronne crénelée gothique à 8 pointes. */
  private buildRook(add: MeshAdder, metal: THREE.Material, dark: THREE.Material): void {
    const profile: RadiusProfileFn = (t) => {
      const waist = Math.sin(t * Math.PI);
      return THREE.MathUtils.lerp(0.275, 0.185, t) - waist * 0.068;
    };

    add(this.geom('fg-r-core', () => buildFiligreeCoreGeometry(profile, 0, 0.74, 0.024)), dark);
    add(this.geom('fg-r-lattice', () => buildHelicalLatticeGeometry(profile, 0, 0.73, 6, 0.50, 0.018, 18)), metal);

    // Calice interne sombre + couronne crénelée gothique évasée à 8 pointes
    const cupProfile: RadiusProfileFn = (t) => THREE.MathUtils.lerp(0.155, 0.215, t);
    add(this.geom('fg-r-cup', () => buildFiligreeCoreGeometry(cupProfile, 0.72, 0.88, 0.02, 8)), dark);
    add(this.geom('fg-r-crown', () => buildGothicCrownGeometry(0.168, 0.232, 0.18, 8, 0.015, 0.062)), metal, 0, 0.73, 0);
  }

  /** Dame : Haute silhouette sablier ajourée en treillis hélicoïdal et calice gothique à 6 pointes. */
  private buildQueen(add: MeshAdder, metal: THREE.Material, dark: THREE.Material): void {
    const profile: RadiusProfileFn = (t) => {
      const pinch = Math.sin(Math.pow(t, 0.85) * Math.PI);
      return THREE.MathUtils.lerp(0.28, 0.16, t) - pinch * 0.095;
    };

    add(this.geom('fg-q-core', () => buildFiligreeCoreGeometry(profile, 0, 0.94, 0.022)), dark);
    add(this.geom('fg-q-lattice', () => buildHelicalLatticeGeometry(profile, 0, 0.94, 6, 0.62, 0.016, 20)), metal);

    // Calice interne sombre + couronne gothique élancée à 6 pétales ogivaux
    const cupProfile: RadiusProfileFn = (t) => THREE.MathUtils.lerp(0.13, 0.20, t);
    add(this.geom('fg-q-cup', () => buildFiligreeCoreGeometry(cupProfile, 0.92, 1.13, 0.018, 10)), dark);
    add(this.geom('fg-q-crown', () => buildGothicCrownGeometry(0.145, 0.215, 0.23, 6, 0.016, 0.082)), metal, 0, 0.93, 0);
  }

  /** Roi : Base à bandes spiralées massives, taille filigrane très fine et haute couronne tulipe impériale. */
  private buildKing(add: MeshAdder, metal: THREE.Material, dark: THREE.Material): void {
    // 1. Base massive ceinturée de bandes métalliques spiralées
    const baseProfile: RadiusProfileFn = (t) =>
      THREE.MathUtils.lerp(0.295, 0.145, Math.pow(t, 0.82)) + Math.sin(t * Math.PI) * 0.02;
    add(this.geom('fg-k-base-core', () => buildFiligreeCoreGeometry(baseProfile, 0, 0.36, 0.025, 14)), dark);
    add(this.geom('fg-k-base-spiral', () => buildSpiralBaseBandsGeometry(0.29, 0.152, 0.36)), metal);

    // 2. Taille haute très élancée à nervures verticales et treillis fin
    const waistProfile: RadiusProfileFn = (t) => {
      const pinch = Math.sin(t * Math.PI);
      return THREE.MathUtils.lerp(0.15, 0.142, t) - pinch * 0.056;
    };
    add(this.geom('fg-k-waist-core', () => buildFiligreeCoreGeometry(waistProfile, 0.34, 1.00, 0.02, 16)), dark);
    add(this.geom('fg-k-waist-ribs', () => buildVerticalRibsGeometry(waistProfile, 0.34, 1.00, 6, 0.015, 16)), metal);
    add(this.geom('fg-k-waist-lattice', () => buildHelicalLatticeGeometry(waistProfile, 0.34, 1.00, 6, 0.45, 0.012, 16, true)), metal);

    // 3. Haute couronne tulipe impériale à 6 lancettes pointues
    const cupProfile: RadiusProfileFn = (t) =>
      THREE.MathUtils.lerp(0.125, 0.205, Math.sin(t * Math.PI * 0.65));
    add(this.geom('fg-k-cup', () => buildFiligreeCoreGeometry(cupProfile, 0.98, 1.28, 0.02, 12)), dark);
    add(this.geom('fg-k-crown', () => buildGothicCrownGeometry(0.135, 0.225, 0.32, 6, 0.016, 0.105)), metal, 0, 0.99, 0);
  }

  dispose(): void {
    for (const g of this.geoms.values()) g.dispose();
    this.geoms.clear();
    for (const m of this.patinas.values()) m.dispose();
    this.patinas.clear();
  }
}
