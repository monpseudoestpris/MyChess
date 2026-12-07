import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { SurfaceMaterialSpec } from '@rcg/shared';
import type { CustomBoard3DInstance } from './morphChessProvider';
import { createMaterial, disposeMaterial } from './proceduralTextures3d';
import { buildDarkSpireTowerGeometry } from './lotrSculptPrimitives';

function makeLotrMaterial(spec: SurfaceMaterialSpec, seed: number, repeat = 1): THREE.Material {
  if (typeof document !== 'undefined') {
    return createMaterial(spec, seed, repeat);
  }
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.base),
    roughness: spec.roughness,
    metalness: spec.metalness,
  });
}

/**
 * Instancie le plateau 3D sculptural « Terre du Milieu (3D) » :
 * - 64 dalles polies Marbre Ambre-Ivoire & Obsidienne Volcanique (surface à y = 0)
 * - Cadre obsidienne sombre incrusté d'un liseré doré ardent (Anneau Unique)
 * - Tour Barad-dûr couronnée de l'Œil de feu pulsant à l'arrière-gauche
 * - Montagne du Destin au cratère rougeoyant à l'arrière-droit
 * - Bastions bas de Minas Tirith aux angles avant
 */
export function createLotrBoard3D(): CustomBoard3DInstance {
  const group = new THREE.Group();
  group.name = 'middle-earth-diorama';

  const ownedGeoms: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];

  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeoms.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMats.push(m);
    return m;
  };

  // Matériaux du plateau
  const lightMarbleMat = trackMat(makeLotrMaterial(
    { kind: 'marble', base: '#cbb282', accent: '#8c6d3e', roughness: 0.24, metalness: 0.18 },
    301,
    1,
  ));
  const darkObsidianMat = trackMat(makeLotrMaterial(
    { kind: 'marble', base: '#1c1816', accent: '#3b2416', roughness: 0.20, metalness: 0.28 },
    302,
    1,
  ));
  const frameStoneMat = trackMat(makeLotrMaterial(
    { kind: 'slate', base: '#1a1715', accent: '#0c0a09', roughness: 0.58, metalness: 0.22 },
    303,
    3,
  ));
  const gondorStoneMat = trackMat(makeLotrMaterial(
    { kind: 'marble', base: '#d9c59e', accent: '#a89062', roughness: 0.45, metalness: 0.08 },
    304,
    1,
  ));
  const volcanoRockMat = trackMat(makeLotrMaterial(
    { kind: 'slate', base: '#241c1a', accent: '#120d0c', roughness: 0.82, metalness: 0.06 },
    305,
    2,
  ));
  const ringGoldMat = trackMat(new THREE.MeshStandardMaterial({
    color: new THREE.Color('#e09b2d'),
    emissive: new THREE.Color('#9a4208'),
    emissiveIntensity: 0.55,
    roughness: 0.24,
    metalness: 0.88,
  }));
  const eyeFireMat = trackMat(new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ff8c1a'),
    emissive: new THREE.Color('#ff4d00'),
    emissiveIntensity: 1.6,
    roughness: 0.2,
    metalness: 0.1,
  }));
  const eyePupilMat = trackMat(new THREE.MeshStandardMaterial({
    color: new THREE.Color('#090504'),
    roughness: 0.4,
    metalness: 0.2,
  }));

  // 1. Dalle de socle sombre en obsidienne / bronze
  const plinth = new THREE.Mesh(trackGeom(new RoundedBoxGeometry(10.4, 0.44, 10.4, 3, 0.05)), frameStoneMat);
  plinth.name = 'middle-earth-plinth';
  plinth.position.y = -0.26;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // 2. 64 dalles polies Marbre Ambre & Obsidienne (surface à y = 0)
  const tileGeo = trackGeom(new RoundedBoxGeometry(0.965, 0.09, 0.965, 2, 0.015));
  const tilesGroup = new THREE.Group();
  tilesGroup.name = 'board-tiles';
  for (let f = 0; f < 8; f++) {
    for (let r = 0; r < 8; r++) {
      const isLight = (f + r) % 2 === 1;
      const tile = new THREE.Mesh(tileGeo, isLight ? lightMarbleMat : darkObsidianMat);
      tile.position.set(f - 3.5, -0.045, 3.5 - r);
      tile.receiveShadow = true;
      tilesGroup.add(tile);
    }
  }
  group.add(tilesGroup);

  // 3. Liseré doré ardent de l'Anneau Unique autour de l'échiquier
  const borderGroup = new THREE.Group();
  borderGroup.name = 'one-ring-border';
  const borderSpecs: Array<[number, number, number, number]> = [
    [8.26, 0.10, 0, -4.08],
    [8.26, 0.10, 0, 4.08],
    [0.10, 8.26, -4.08, 0],
    [0.10, 8.26, 4.08, 0],
  ];
  for (const [w, d, x, z] of borderSpecs) {
    const bar = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(w, 0.035, d)), ringGoldMat);
    bar.position.set(x, -0.005, z);
    borderGroup.add(bar);
  }
  group.add(borderGroup);

  // 4. Tour Barad-dûr + Œil Ardent à l'arrière-gauche (-X, -Z)
  const baradDurGroup = new THREE.Group();
  baradDurGroup.name = 'barad-dur-eye';

  const towerBase = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.55, 0.78, 0.65, 8)), frameStoneMat);
  towerBase.position.y = 0.25;
  towerBase.castShadow = true;
  towerBase.receiveShadow = true;
  baradDurGroup.add(towerBase);

  const spire = new THREE.Mesh(trackGeom(buildDarkSpireTowerGeometry()), frameStoneMat);
  spire.position.y = 0.48;
  spire.scale.set(1.95, 2.05, 1.95);
  spire.castShadow = true;
  spire.receiveShadow = true;
  baradDurGroup.add(spire);

  // Œil de feu suspendu entre les deux cornes de Barad-dûr
  const eyeRing = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(0.19, 0.045, 10, 24)), eyeFireMat);
  eyeRing.position.set(0, 2.38, 0);
  eyeRing.scale.set(1.25, 0.78, 0.8);
  baradDurGroup.add(eyeRing);

  const eyeCore = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.14, 14, 12)), eyeFireMat);
  eyeCore.position.set(0, 2.38, 0);
  eyeCore.scale.set(1.15, 0.72, 0.45);
  baradDurGroup.add(eyeCore);

  const eyeSlit = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.04, 0.22, 0.14)), eyePupilMat);
  eyeSlit.position.set(0, 2.38, 0);
  baradDurGroup.add(eyeSlit);

  const eyeLight = new THREE.PointLight(0xff5a00, 1.4, 7.5);
  eyeLight.position.set(0, 2.42, 0.25);
  baradDurGroup.add(eyeLight);

  baradDurGroup.position.set(-4.72, -0.04, -4.72);
  baradDurGroup.rotation.y = Math.PI / 4;
  group.add(baradDurGroup);

  // 5. Montagne du Destin (volcan rougeoyant) à l'arrière-droit (+X, -Z)
  const mountDoomGroup = new THREE.Group();
  mountDoomGroup.name = 'mount-doom-volcano';

  const mountain = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.32, 1.25, 2.05, 7)), volcanoRockMat);
  mountain.position.y = 0.96;
  mountain.castShadow = true;
  mountain.receiveShadow = true;
  mountDoomGroup.add(mountain);

  const subPeak = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(0.68, 1.25, 6)), volcanoRockMat);
  subPeak.position.set(-0.52, 0.55, 0.35);
  subPeak.castShadow = true;
  subPeak.receiveShadow = true;
  mountDoomGroup.add(subPeak);

  const craterGlow = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.24, 0.18, 0.08, 12)), eyeFireMat);
  craterGlow.position.y = 1.98;
  mountDoomGroup.add(craterGlow);

  const magmaLight = new THREE.PointLight(0xff4200, 1.1, 6.5);
  magmaLight.position.set(0, 2.15, 0);
  mountDoomGroup.add(magmaLight);

  mountDoomGroup.position.set(4.78, -0.04, -4.78);
  group.add(mountDoomGroup);

  // 6. Bastions bas de Minas Tirith aux angles avant (+Z)
  const gondorGroup = new THREE.Group();
  gondorGroup.name = 'gondor-pillars';
  const pillarBaseGeo = trackGeom(new RoundedBoxGeometry(0.72, 0.34, 0.72, 2, 0.03));
  const merlonGeo = trackGeom(new RoundedBoxGeometry(0.16, 0.14, 0.16, 2, 0.015));

  for (const sx of [-4.68, 4.68]) {
    const bastion = new THREE.Group();
    const base = new THREE.Mesh(pillarBaseGeo, gondorStoneMat);
    base.position.y = 0.17;
    base.castShadow = true;
    base.receiveShadow = true;
    bastion.add(base);

    for (const mx of [-0.24, 0.24]) {
      for (const mz of [-0.24, 0.24]) {
        const m = new THREE.Mesh(merlonGeo, gondorStoneMat);
        m.position.set(mx, 0.40, mz);
        m.castShadow = true;
        m.receiveShadow = true;
        bastion.add(m);
      }
    }
    bastion.position.set(sx, -0.04, 4.68);
    gondorGroup.add(bastion);
  }
  group.add(gondorGroup);

  return {
    group,
    surfaceHeight: 0,
    update: (elapsedSeconds: number) => {
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSeconds * 2.2);
      eyeFireMat.emissiveIntensity = 1.35 + pulse * 0.65;
      ringGoldMat.emissiveIntensity = 0.42 + pulse * 0.28;
      eyeLight.intensity = 1.15 + pulse * 0.55;
      magmaLight.intensity = 0.9 + (1 - pulse) * 0.45;
    },
    dispose: () => {
      for (const g of ownedGeoms) g.dispose();
      for (const m of ownedMats) disposeMaterial(m);
    },
  };
}
