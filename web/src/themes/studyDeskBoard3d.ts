import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { SurfaceMaterialSpec } from '@rcg/shared';
import type { CustomBoard3DInstance } from './morphChessProvider';
import { createMaterial, disposeMaterial } from './proceduralTextures3d';

function makeDeskMaterial(spec: SurfaceMaterialSpec, seed: number, repeat = 1): THREE.Material {
  if (typeof document !== 'undefined') {
    return createMaterial(spec, seed, repeat);
  }
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.base),
    roughness: spec.roughness,
    metalness: spec.metalness,
  });
}

function buildLeafGeometry(length = 0.62, width = 0.24): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(width * 0.72, length * 0.35, width * 0.38, length * 0.76);
  shape.quadraticCurveTo(width * 0.14, length * 0.95, 0, length);
  shape.quadraticCurveTo(-width * 0.14, length * 0.95, -width * 0.38, length * 0.76);
  shape.quadraticCurveTo(-width * 0.72, length * 0.35, 0, 0);

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 1,
    curveSegments: 8,
  });
  geom.translate(0, 0, -0.007);
  // Courbure naturelle retombante de la feuille
  const pos = geom.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = y / length;
    pos.setZ(i, z + t * t * 0.22);
  }
  geom.computeVertexNormals();
  return geom;
}

/**
 * Instancie le plateau 3D « Bureau d'Étude (3D) » :
 * - Grand bureau en chêne/noyer chaud + sous-main en cuir sombre
 * - Échiquier érable & noyer biseauté (surface exacte à y = 0, cadre en dessous pour zéro Z-fighting)
 * - Pot de fleur en terre cuite avec feuillage vert & fleurs
 * - Pot à crayons garni de stylos & crayons + stylo plume posé
 * - Carnet de notes ouvert, mug de café sur sous-verre, pile de livres & lampe de banquier en laiton
 */
export function createStudyDeskBoard3D(): CustomBoard3DInstance {
  const group = new THREE.Group();
  group.name = 'study-desk-diorama';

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

  // Matériaux du bureau et des accessoires
  const deskWoodMat = trackMat(makeDeskMaterial(
    { kind: 'wood', base: '#7c512d', accent: '#4f3016', roughness: 0.54, metalness: 0.02 },
    401,
    5,
  ));
  const leatherMat = trackMat(makeDeskMaterial(
    { kind: 'slate', base: '#212622', accent: '#141815', roughness: 0.72, metalness: 0.04 },
    402,
    2,
  ));
  const lightSquareMat = trackMat(makeDeskMaterial(
    { kind: 'wood', base: '#ebd6ad', accent: '#cbb07c', roughness: 0.44, metalness: 0.02 },
    403,
    1,
  ));
  const darkSquareMat = trackMat(makeDeskMaterial(
    { kind: 'wood', base: '#7c4b27', accent: '#4d2b12', roughness: 0.42, metalness: 0.02 },
    404,
    1,
  ));
  const frameWoodMat = trackMat(makeDeskMaterial(
    { kind: 'wood', base: '#422512', accent: '#261307', roughness: 0.46, metalness: 0.02 },
    405,
    3,
  ));
  const brassMat = trackMat(makeDeskMaterial(
    { kind: 'metal', base: '#d4af4c', accent: '#8c6d1f', roughness: 0.24, metalness: 0.88 },
    406,
    1,
  ));
  const terracottaPotMat = trackMat(makeDeskMaterial(
    { kind: 'slate', base: '#b55939', accent: '#7c341c', roughness: 0.72, metalness: 0.04 },
    407,
    1,
  ));
  const soilMat = trackMat(new THREE.MeshStandardMaterial({ color: '#2b1e14', roughness: 0.95 }));
  const leafGreenMat = trackMat(new THREE.MeshStandardMaterial({ color: '#3b7a47', roughness: 0.52, metalness: 0.02 }));
  const leafDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#265931', roughness: 0.55, metalness: 0.02 }));
  const flowerMat = trackMat(new THREE.MeshStandardMaterial({ color: '#f2c14e', roughness: 0.45 }));
  const flowerCenterMat = trackMat(new THREE.MeshStandardMaterial({ color: '#d96b27', roughness: 0.5 }));
  const ceramicCupMat = trackMat(new THREE.MeshStandardMaterial({ color: '#2b3a4a', roughness: 0.28, metalness: 0.08 }));
  const ceramicMugMat = trackMat(new THREE.MeshStandardMaterial({ color: '#ebe4d5', roughness: 0.24, metalness: 0.04 }));
  const coffeeMat = trackMat(new THREE.MeshStandardMaterial({ color: '#26150a', roughness: 0.14, metalness: 0.1 }));
  const corkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#a87d4b', roughness: 0.88 }));
  const paperMat = trackMat(new THREE.MeshStandardMaterial({ color: '#f5efe1', roughness: 0.82 }));
  const bookRedMat = trackMat(new THREE.MeshStandardMaterial({ color: '#6b2222', roughness: 0.65 }));
  const bookGreenMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1f4734', roughness: 0.65 }));
  const lampShadeMat = trackMat(new THREE.MeshStandardMaterial({
    color: '#1b6b45',
    emissive: '#0e3d24',
    emissiveIntensity: 0.45,
    roughness: 0.18,
    metalness: 0.08,
  }));

  const deskTopY = -0.34;

  // 1. Grand plateau de bureau en bois + sous-main en cuir sombre
  const deskMesh = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(24, 0.40, 18)), deskWoodMat);
  deskMesh.name = 'desk-surface';
  deskMesh.position.y = deskTopY - 0.20;
  deskMesh.receiveShadow = true;
  group.add(deskMesh);

  const deskMatMesh = new THREE.Mesh(trackGeom(new RoundedBoxGeometry(13.6, 0.03, 10.6, 2, 0.01)), leatherMat);
  deskMatMesh.name = 'desk-mat';
  deskMatMesh.position.set(0.25, deskTopY + 0.015, 0.15);
  deskMatMesh.receiveShadow = true;
  group.add(deskMatMesh);

  // 2. Cadre d'échiquier en noyer (top à y = -0.045, sous les dalles pour zéro Z-fighting)
  const frameMesh = new THREE.Mesh(trackGeom(new RoundedBoxGeometry(9.35, 0.28, 9.35, 3, 0.04)), frameWoodMat);
  frameMesh.name = 'board-frame';
  frameMesh.position.y = -0.185;
  frameMesh.castShadow = true;
  frameMesh.receiveShadow = true;
  group.add(frameMesh);

  // Liseré laiton fin autour du damier (top à y = -0.025)
  const trimBed = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(8.18, 0.04, 8.18)), brassMat);
  trimBed.position.y = -0.045;
  trimBed.receiveShadow = true;
  group.add(trimBed);

  // 64 dalles biseautées Érable & Noyer (surface exacte à y = 0)
  const tileGeo = trackGeom(new RoundedBoxGeometry(0.975, 0.08, 0.975, 2, 0.012));
  const tilesGroup = new THREE.Group();
  tilesGroup.name = 'board-tiles';
  for (let f = 0; f < 8; f++) {
    for (let r = 0; r < 8; r++) {
      const isLight = (f + r) % 2 === 1;
      const tile = new THREE.Mesh(tileGeo, isLight ? lightSquareMat : darkSquareMat);
      tile.position.set(f - 3.5, -0.04, 3.5 - r);
      tile.receiveShadow = true;
      tilesGroup.add(tile);
    }
  }
  group.add(tilesGroup);

  // 3. Pot de fleur en terre cuite avec feuillage vert & fleurs (arrière-gauche)
  const plantGroup = new THREE.Group();
  plantGroup.name = 'potted-plant';
  const potBody = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.62, 0.44, 0.96, 24)), terracottaPotMat);
  potBody.position.y = 0.48;
  potBody.castShadow = true;
  potBody.receiveShadow = true;
  plantGroup.add(potBody);

  const potRim = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.68, 0.65, 0.16, 24)), terracottaPotMat);
  potRim.position.y = 0.92;
  potRim.castShadow = true;
  potRim.receiveShadow = true;
  plantGroup.add(potRim);

  const soil = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.56, 0.56, 0.06, 20)), soilMat);
  soil.position.y = 0.91;
  plantGroup.add(soil);

  // Feuillage en rosette (11 feuilles courbées sur 2 étages)
  const leafLargeGeo = trackGeom(buildLeafGeometry(0.85, 0.30));
  const leafSmallGeo = trackGeom(buildLeafGeometry(0.58, 0.22));
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const leaf = new THREE.Mesh(leafLargeGeo, i % 2 === 0 ? leafGreenMat : leafDarkMat);
    leaf.position.set(Math.cos(a) * 0.12, 0.92, Math.sin(a) * 0.12);
    leaf.rotation.set(0.52, -a + Math.PI / 2, 0);
    leaf.castShadow = true;
    plantGroup.add(leaf);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.45;
    const leaf = new THREE.Mesh(leafSmallGeo, leafGreenMat);
    leaf.position.set(Math.cos(a) * 0.08, 0.95, Math.sin(a) * 0.08);
    leaf.rotation.set(0.24, -a + Math.PI / 2, 0);
    leaf.castShadow = true;
    plantGroup.add(leaf);
  }

  // 3 petites fleurs sur tiges fines
  const stemGeo = trackGeom(new THREE.CylinderGeometry(0.018, 0.022, 0.72, 8));
  const petalGeo = trackGeom(new THREE.SphereGeometry(0.075, 10, 8));
  const centerGeo = trackGeom(new THREE.SphereGeometry(0.055, 10, 8));
  const flowerOffsets: Array<[number, number, number, number]> = [
    [0.08, 0.14, 0.18, -0.12],
    [-0.14, -0.08, -0.16, 0.18],
    [0.12, -0.16, 0.10, 0.22],
  ];
  for (const [fx, fz, rx, rz] of flowerOffsets) {
    const stemGroup = new THREE.Group();
    const stem = new THREE.Mesh(stemGeo, leafDarkMat);
    stem.position.y = 0.36;
    stem.castShadow = true;
    stemGroup.add(stem);

    const head = new THREE.Group();
    head.position.y = 0.72;
    head.add(new THREE.Mesh(centerGeo, flowerCenterMat));
    for (let p = 0; p < 5; p++) {
      const pa = (p / 5) * Math.PI * 2;
      const petal = new THREE.Mesh(petalGeo, flowerMat);
      petal.position.set(Math.cos(pa) * 0.085, 0.01, Math.sin(pa) * 0.085);
      petal.scale.set(1.0, 0.45, 0.85);
      petal.castShadow = true;
      head.add(petal);
    }
    stemGroup.add(head);
    stemGroup.position.set(fx, 0.92, fz);
    stemGroup.rotation.set(rx, 0, rz);
    plantGroup.add(stemGroup);
  }

  plantGroup.position.set(-5.85, deskTopY, -3.55);
  group.add(plantGroup);

  // 4. Pot à crayons & stylos (arrière-droit)
  const penCupGroup = new THREE.Group();
  penCupGroup.name = 'pen-cup-and-pens';

  const cupBody = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.42, 0.38, 0.96, 20)), ceramicCupMat);
  cupBody.position.y = 0.48;
  cupBody.castShadow = true;
  cupBody.receiveShadow = true;
  penCupGroup.add(cupBody);

  const cupRim = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(0.41, 0.028, 10, 24)), brassMat);
  cupRim.rotation.x = Math.PI / 2;
  cupRim.position.y = 0.96;
  penCupGroup.add(cupRim);

  // 5 stylos et crayons inclinés dans le pot
  const penShaftGeo = trackGeom(new THREE.CylinderGeometry(0.036, 0.036, 1.48, 10));
  const penTipGeo = trackGeom(new THREE.ConeGeometry(0.036, 0.16, 10));
  const penCapGeo = trackGeom(new THREE.CylinderGeometry(0.038, 0.038, 0.11, 10));
  const penSpecs: Array<{ color: string; x: number; z: number; rx: number; rz: number }> = [
    { color: '#e6b83c', x: -0.14, z: -0.06, rx: -0.14, rz: 0.22 }, // Crayon bois jaune
    { color: '#1e3a5f', x: 0.12, z: -0.10, rx: -0.18, rz: -0.16 }, // Stylo plume bleu nuit
    { color: '#a82c2c', x: 0.04, z: 0.14, rx: 0.20, rz: -0.08 },   // Stylo bordeaux
    { color: '#c4cbd4', x: -0.10, z: 0.12, rx: 0.16, rz: 0.18 },   // Porte-mine argenté
    { color: '#2b6b4d', x: 0.16, z: 0.06, rx: 0.10, rz: -0.24 },   // Stylo vert anglais
  ];
  for (const spec of penSpecs) {
    const pMat = trackMat(new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.32, metalness: 0.18 }));
    const pen = new THREE.Group();
    const shaft = new THREE.Mesh(penShaftGeo, pMat);
    shaft.position.y = 0.74;
    shaft.castShadow = true;
    pen.add(shaft);

    const tip = new THREE.Mesh(penTipGeo, brassMat);
    tip.position.y = 1.56;
    pen.add(tip);

    const cap = new THREE.Mesh(penCapGeo, brassMat);
    cap.position.y = 0.98;
    pen.add(cap);

    pen.position.set(spec.x, 0.06, spec.z);
    pen.rotation.set(spec.rx, 0, spec.rz);
    penCupGroup.add(pen);
  }
  penCupGroup.position.set(5.75, deskTopY, -3.35);
  group.add(penCupGroup);

  // 5. Carnet de notes d'échecs + stylo posé à côté (côté droit)
  const notebookGroup = new THREE.Group();
  notebookGroup.name = 'chess-notebook';
  const cover = new THREE.Mesh(trackGeom(new RoundedBoxGeometry(1.55, 0.14, 2.05, 2, 0.02)), bookGreenMat);
  cover.position.y = 0.07;
  cover.castShadow = true;
  cover.receiveShadow = true;
  notebookGroup.add(cover);

  const pages = new THREE.Mesh(trackGeom(new RoundedBoxGeometry(1.44, 0.12, 1.94, 2, 0.015)), paperMat);
  pages.position.set(0.02, 0.12, 0);
  pages.castShadow = true;
  pages.receiveShadow = true;
  notebookGroup.add(pages);

  // Stylo plume posé en diagonale sur le carnet
  const loosePen = new THREE.Group();
  const lpShaft = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.036, 0.036, 1.38, 12)), ceramicCupMat);
  lpShaft.rotation.z = Math.PI / 2;
  lpShaft.castShadow = true;
  loosePen.add(lpShaft);
  const lpTip = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(0.036, 0.18, 12)), brassMat);
  lpTip.rotation.z = -Math.PI / 2;
  lpTip.position.x = 0.78;
  loosePen.add(lpTip);
  const lpBand = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.04, 0.04, 0.08, 12)), brassMat);
  lpBand.rotation.z = Math.PI / 2;
  lpBand.position.x = 0.18;
  loosePen.add(lpBand);
  loosePen.position.set(0.05, 0.21, 0.15);
  loosePen.rotation.y = 0.65;
  notebookGroup.add(loosePen);

  notebookGroup.position.set(5.95, deskTopY + 0.03, 0.75);
  notebookGroup.rotation.y = -0.18;
  group.add(notebookGroup);

  // 6. Mug de café sur sous-verre en liège (côté gauche)
  const mugGroup = new THREE.Group();
  mugGroup.name = 'coffee-mug';
  const coaster = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.56, 0.58, 0.045, 24)), corkMat);
  coaster.position.y = 0.022;
  coaster.receiveShadow = true;
  mugGroup.add(coaster);

  const mugBody = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.40, 0.37, 0.76, 24)), ceramicMugMat);
  mugBody.position.y = 0.42;
  mugBody.castShadow = true;
  mugBody.receiveShadow = true;
  mugGroup.add(mugBody);

  const coffee = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.35, 0.35, 0.03, 20)), coffeeMat);
  coffee.position.y = 0.77;
  mugGroup.add(coffee);

  const handle = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(0.18, 0.045, 10, 20, Math.PI * 1.15)), ceramicMugMat);
  handle.position.set(-0.38, 0.44, 0);
  handle.rotation.z = Math.PI / 2;
  handle.castShadow = true;
  mugGroup.add(handle);

  mugGroup.position.set(-5.85, deskTopY + 0.03, 1.15);
  group.add(mugGroup);

  // 7. Lampe de bureau de banquier en laiton & verre vert émeraude (arrière-gauche-centre)
  const lampGroup = new THREE.Group();
  lampGroup.name = 'desk-lamp';
  const lampBase = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.55, 0.66, 0.16, 24)), brassMat);
  lampBase.position.y = 0.08;
  lampBase.castShadow = true;
  lampBase.receiveShadow = true;
  lampGroup.add(lampBase);

  const lampStem = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.055, 0.068, 1.95, 14)), brassMat);
  lampStem.position.set(0, 1.05, -0.05);
  lampStem.rotation.x = 0.14;
  lampStem.castShadow = true;
  lampGroup.add(lampStem);

  const shade = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.42, 0.42, 1.15, 20, 1, false, 0, Math.PI)),
    lampShadeMat,
  );
  shade.rotation.z = Math.PI / 2;
  shade.rotation.x = -Math.PI / 2 + 0.25;
  shade.position.set(0, 2.02, 0.22);
  shade.castShadow = true;
  lampGroup.add(shade);

  const lampLight = new THREE.PointLight(0xffe1a8, 1.35, 9.5);
  lampLight.position.set(0, 1.78, 0.35);
  lampGroup.add(lampLight);

  lampGroup.position.set(-2.95, deskTopY, -5.65);
  lampGroup.rotation.y = 0.28;
  group.add(lampGroup);

  // 8. Pile de 2 livres d'échecs anciens (arrière-droit)
  const booksGroup = new THREE.Group();
  booksGroup.name = 'book-stack';
  const book1 = new THREE.Mesh(trackGeom(new RoundedBoxGeometry(2.15, 0.32, 1.48, 2, 0.02)), bookRedMat);
  book1.position.y = 0.16;
  book1.castShadow = true;
  book1.receiveShadow = true;
  booksGroup.add(book1);

  const book2 = new THREE.Mesh(trackGeom(new RoundedBoxGeometry(1.92, 0.28, 1.35, 2, 0.02)), bookGreenMat);
  book2.position.set(0.05, 0.46, -0.03);
  book2.rotation.y = 0.16;
  book2.castShadow = true;
  book2.receiveShadow = true;
  booksGroup.add(book2);

  booksGroup.position.set(2.85, deskTopY, -5.70);
  booksGroup.rotation.y = -0.14;
  group.add(booksGroup);

  return {
    group,
    surfaceHeight: 0,
    dispose: () => {
      for (const g of ownedGeoms) g.dispose();
      for (const m of ownedMats) disposeMaterial(m);
    },
  };
}
