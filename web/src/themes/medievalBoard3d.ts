import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { SurfaceMaterialSpec } from '@rcg/shared';
import type { CustomBoard3DInstance } from './morphChessProvider';
import { createMaterial, disposeMaterial } from './proceduralTextures3d';

function makeStoneMaterial(spec: SurfaceMaterialSpec, seed: number, repeat = 1): THREE.Material {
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
 * Construit un cadre de fenêtre ogivale gothique (lancette / meurtrière) en relief.
 * Centré à l'origine, face avant orientée vers +Z.
 */
function buildGothicLancetFrameGeometry(): THREE.BufferGeometry {
  const outer = new THREE.Shape();
  outer.moveTo(-0.14, -0.24);
  outer.lineTo(0.14, -0.24);
  outer.lineTo(0.14, 0.06);
  outer.quadraticCurveTo(0.13, 0.20, 0, 0.30);
  outer.quadraticCurveTo(-0.13, 0.20, -0.14, 0.06);
  outer.closePath();

  const hole = new THREE.Path();
  hole.moveTo(-0.075, -0.20);
  hole.lineTo(0.075, -0.20);
  hole.lineTo(0.075, 0.05);
  hole.quadraticCurveTo(0.07, 0.14, 0, 0.21);
  hole.quadraticCurveTo(-0.07, 0.14, -0.075, 0.05);
  hole.closePath();
  outer.holes.push(hole);

  const geom = new THREE.ExtrudeGeometry(outer, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geom.translate(0, 0, -0.035);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Instancie le plateau 3D sculptural « Citadelle Médiévale » :
 * - 64 dalles de pierre biseautées (ardoise claire & basalte sombre) à y = 0
 * - Remparts crénelés sur les 4 côtés avec créneaux massifs et angles renforcés
 * - Encorbellement & corbeaux / mâchicoulis sous le parapet
 * - Murs extérieurs de donjon avec contreforts, cordons horizontaux et fenêtres ogivales gothiques
 */
export function createMedievalBoard3D(): CustomBoard3DInstance {
  const group = new THREE.Group();
  group.name = 'medieval-fortress-diorama';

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

  // Matériaux pierre & ardoise médiévale
  const lightStoneMat = trackMat(makeStoneMaterial(
    { kind: 'slate', base: '#7d8288', accent: '#5a5f66', roughness: 0.62, metalness: 0.06 },
    201,
    1,
  ));
  const darkStoneMat = trackMat(makeStoneMaterial(
    { kind: 'slate', base: '#3a3e45', accent: '#23262b', roughness: 0.58, metalness: 0.08 },
    202,
    1,
  ));
  const mortarMat = trackMat(makeStoneMaterial(
    { kind: 'slate', base: '#1a1c20', accent: '#0f1012', roughness: 0.85, metalness: 0.04 },
    203,
    2,
  ));
  const fortressStoneMat = trackMat(makeStoneMaterial(
    { kind: 'slate', base: '#4a4e54', accent: '#2e3136', roughness: 0.72, metalness: 0.08 },
    204,
    3,
  ));
  const trimStoneMat = trackMat(makeStoneMaterial(
    { kind: 'slate', base: '#5d6269', accent: '#3d4147', roughness: 0.68, metalness: 0.08 },
    205,
    2,
  ));
  const recessDarkMat = trackMat(makeStoneMaterial(
    { kind: 'plain', base: '#0e1013', roughness: 0.92, metalness: 0.02 },
    206,
    1,
  ));

  // 1. Lit sombre & 64 dalles de pierre biseautées (surface à y = 0)
  const bed = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(8.16, 0.14, 8.16)), mortarMat);
  bed.position.y = -0.09;
  bed.receiveShadow = true;
  group.add(bed);

  const tileGeo = trackGeom(new RoundedBoxGeometry(0.96, 0.10, 0.96, 2, 0.015));
  const tilesGroup = new THREE.Group();
  tilesGroup.name = 'board-tiles';
  for (let f = 0; f < 8; f++) {
    for (let r = 0; r < 8; r++) {
      const isLight = (f + r) % 2 === 1;
      const tile = new THREE.Mesh(tileGeo, isLight ? lightStoneMat : darkStoneMat);
      tile.position.set(f - 3.5, -0.05, 3.5 - r);
      tile.receiveShadow = true;
      tilesGroup.add(tile);
    }
  }
  group.add(tilesGroup);

  // 2. Remparts crénelés autour des 4 côtés (y = -0.10 .. +0.46)
  const battlementsGroup = new THREE.Group();
  battlementsGroup.name = 'fortress-battlements';

  const parapetLongGeo = trackGeom(new RoundedBoxGeometry(9.08, 0.34, 0.48, 2, 0.025));
  const parapetSideGeo = trackGeom(new RoundedBoxGeometry(0.48, 0.34, 8.12, 2, 0.025));
  const parapetPositions: Array<[THREE.BufferGeometry, number, number]> = [
    [parapetLongGeo, 0, -4.30],
    [parapetLongGeo, 0, 4.30],
    [parapetSideGeo, -4.30, 0],
    [parapetSideGeo, 4.30, 0],
  ];
  for (const [geo, x, z] of parapetPositions) {
    const wall = new THREE.Mesh(geo, fortressStoneMat);
    wall.position.set(x, 0.07, z);
    wall.castShadow = true;
    wall.receiveShadow = true;
    battlementsGroup.add(wall);
  }

  // Créneaux (merlons) espacés régulièrement sur les 4 faces + 4 gros créneaux d'angle
  const merlonXGeo = trackGeom(new RoundedBoxGeometry(0.56, 0.24, 0.46, 2, 0.022));
  const merlonZGeo = trackGeom(new RoundedBoxGeometry(0.46, 0.24, 0.56, 2, 0.022));
  const cornerMerlonGeo = trackGeom(new RoundedBoxGeometry(0.60, 0.26, 0.60, 2, 0.024));

  for (const sx of [-4.30, 4.30]) {
    for (const sz of [-4.30, 4.30]) {
      const corner = new THREE.Mesh(cornerMerlonGeo, trimStoneMat);
      corner.position.set(sx, 0.35, sz);
      corner.castShadow = true;
      corner.receiveShadow = true;
      battlementsGroup.add(corner);
    }
  }

  const merlonOffsets = [-3.22, -2.15, -1.08, 0, 1.08, 2.15, 3.22];
  for (const offset of merlonOffsets) {
    for (const sz of [-4.30, 4.30]) {
      const m = new THREE.Mesh(merlonXGeo, trimStoneMat);
      m.position.set(offset, 0.34, sz);
      m.castShadow = true;
      m.receiveShadow = true;
      battlementsGroup.add(m);
    }
    for (const sx of [-4.30, 4.30]) {
      const m = new THREE.Mesh(merlonZGeo, trimStoneMat);
      m.position.set(sx, 0.34, offset);
      m.castShadow = true;
      m.receiveShadow = true;
      battlementsGroup.add(m);
    }
  }
  group.add(battlementsGroup);

  // 3. Encorbellement & corbeaux / mâchicoulis sous le parapet
  const corbelsGroup = new THREE.Group();
  corbelsGroup.name = 'fortress-corbels';

  const overhang = new THREE.Mesh(trackGeom(new RoundedBoxGeometry(9.26, 0.16, 9.26, 2, 0.025)), trimStoneMat);
  overhang.position.y = -0.18;
  overhang.castShadow = true;
  overhang.receiveShadow = true;
  corbelsGroup.add(overhang);

  const corbelGeo = trackGeom(new RoundedBoxGeometry(0.18, 0.24, 0.22, 2, 0.015));
  for (let i = -4; i <= 4; i++) {
    const pos = i * 0.96;
    for (const sz of [-4.44, 4.44]) {
      const c = new THREE.Mesh(corbelGeo, fortressStoneMat);
      c.position.set(pos, -0.34, sz);
      c.castShadow = true;
      c.receiveShadow = true;
      corbelsGroup.add(c);
    }
    for (const sx of [-4.44, 4.44]) {
      const c = new THREE.Mesh(corbelGeo, fortressStoneMat);
      c.position.set(sx, -0.34, pos);
      c.rotation.y = Math.PI / 2;
      c.castShadow = true;
      c.receiveShadow = true;
      corbelsGroup.add(c);
    }
  }
  group.add(corbelsGroup);

  // 4. Corps du donjon, cordons horizontaux, contreforts & fenêtres ogivales gothiques
  const keepGroup = new THREE.Group();
  keepGroup.name = 'fortress-keep-walls';

  const keepBody = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(8.72, 1.24, 8.72)), fortressStoneMat);
  keepBody.position.y = -0.86;
  keepBody.castShadow = true;
  keepBody.receiveShadow = true;
  keepGroup.add(keepBody);

  // Cordons / moulures horizontales de façade
  const upperBand = new THREE.Mesh(trackGeom(new RoundedBoxGeometry(8.92, 0.10, 8.92, 2, 0.02)), trimStoneMat);
  upperBand.position.y = -0.46;
  upperBand.castShadow = true;
  upperBand.receiveShadow = true;
  keepGroup.add(upperBand);

  const lowerPlinth = new THREE.Mesh(trackGeom(new RoundedBoxGeometry(9.04, 0.18, 9.04, 2, 0.025)), trimStoneMat);
  lowerPlinth.position.y = -1.39;
  lowerPlinth.castShadow = true;
  lowerPlinth.receiveShadow = true;
  keepGroup.add(lowerPlinth);

  // Contreforts verticaux & lancettes gothiques sur les 4 faces
  const buttressGeo = trackGeom(new RoundedBoxGeometry(0.28, 1.18, 0.24, 2, 0.02));
  const lancetFrameGeo = trackGeom(buildGothicLancetFrameGeometry());
  const lancetRecessGeo = trackGeom(new THREE.BoxGeometry(0.15, 0.44, 0.04));

  const lancetsGroup = new THREE.Group();
  lancetsGroup.name = 'fortress-lancets';

  const sides: Array<{ rotY: number }> = [
    { rotY: 0 },
    { rotY: Math.PI / 2 },
    { rotY: Math.PI },
    { rotY: -Math.PI / 2 },
  ];

  const buttressXs = [-4.22, -2.55, -0.85, 0.85, 2.55, 4.22];
  const lancetXs = [-3.38, -1.70, 0, 1.70, 3.38];

  for (const { rotY } of sides) {
    const face = new THREE.Group();
    face.rotation.y = rotY;

    for (const bx of buttressXs) {
      const b = new THREE.Mesh(buttressGeo, trimStoneMat);
      b.position.set(bx, -0.86, 4.40);
      b.castShadow = true;
      b.receiveShadow = true;
      face.add(b);
    }

    for (const lx of lancetXs) {
      const recess = new THREE.Mesh(lancetRecessGeo, recessDarkMat);
      recess.position.set(lx, -0.92, 4.37);
      face.add(recess);

      const frame = new THREE.Mesh(lancetFrameGeo, trimStoneMat);
      frame.position.set(lx, -0.92, 4.39);
      frame.castShadow = true;
      frame.receiveShadow = true;
      face.add(frame);
    }

    lancetsGroup.add(face);
  }

  keepGroup.add(lancetsGroup);
  group.add(keepGroup);

  return {
    group,
    surfaceHeight: 0,
    dispose: () => {
      for (const g of ownedGeoms) g.dispose();
      for (const m of ownedMats) disposeMaterial(m);
    },
  };
}
