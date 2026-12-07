import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { SurfaceMaterialSpec } from '@rcg/shared';
import type { CustomBoard3DInstance } from './morphChessProvider';
import { createMaterial, disposeMaterial } from './proceduralTextures3d';
import { buildFlutedColumnGeometry, buildPleatedRobeGeometry } from './greekSculptPrimitives';
import { buildRomanPaludamentumGeometry } from './romanSculptPrimitives';

function makeBoardMaterial(spec: SurfaceMaterialSpec, seed: number, repeat = 1): THREE.Material {
  if (typeof document !== 'undefined') {
    return createMaterial(spec, seed, repeat);
  }
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.base),
    roughness: spec.roughness,
    metalness: spec.metalness,
  });
}

function buildPedimentGeometry(width: number, height: number, depth: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(0, height);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  geom.translate(0, 0, -depth / 2);
  geom.computeVertexNormals();
  return geom;
}

function buildLightningBoltGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0.05, 0.24);
  shape.lineTo(-0.08, 0.03);
  shape.lineTo(0.01, 0.03);
  shape.lineTo(-0.07, -0.24);
  shape.lineTo(0.10, -0.01);
  shape.lineTo(0.01, -0.01);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  geom.translate(0, 0, -0.02);
  geom.computeVertexNormals();
  return geom;
}

function buildEmblemWingGeometry(side: -1 | 1): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.05);
  shape.quadraticCurveTo(side * 0.16, -0.09, side * 0.44, 0.04);
  shape.quadraticCurveTo(side * 0.56, 0.10, side * 0.62, 0.18);
  shape.quadraticCurveTo(side * 0.44, 0.14, side * 0.26, 0.08);
  shape.quadraticCurveTo(side * 0.12, 0.04, 0, 0.03);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  geom.translate(0, 0, -0.016);
  geom.computeVertexNormals();
  return geom;
}

interface TempleConfig {
  name: string;
  columns: number;
  width: number;
  depth: number;
  columnHeight: number;
  pedimentHeight: number;
}

/**
 * Construit une façade de temple classique (stylobate, colonnes doriques cannelées,
 * chapiteaux, architrave, frise et fronton triangulaire sculpté).
 */
function buildClassicalTempleFacade(
  cfg: TempleConfig,
  marbleMat: THREE.Material,
  sharedGeoms: THREE.BufferGeometry[],
): THREE.Group {
  const temple = new THREE.Group();
  temple.name = cfg.name;

  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    sharedGeoms.push(g);
    return g;
  };

  // Stylobate à 2 degrés
  const step1 = new THREE.Mesh(track(new RoundedBoxGeometry(cfg.width + 0.18, 0.10, cfg.depth + 0.16, 2, 0.018)), marbleMat);
  step1.position.y = 0.05;
  step1.castShadow = true;
  step1.receiveShadow = true;
  temple.add(step1);

  const step2 = new THREE.Mesh(track(new RoundedBoxGeometry(cfg.width, 0.10, cfg.depth, 2, 0.015)), marbleMat);
  step2.position.y = 0.15;
  step2.castShadow = true;
  step2.receiveShadow = true;
  temple.add(step2);

  // Colonnes doriques cannelées
  const colShaftGeo = track(buildFlutedColumnGeometry(0.155, 0.132, cfg.columnHeight, 16, 12));
  const colBaseGeo = track(new THREE.CylinderGeometry(0.185, 0.20, 0.07, 20));
  const colAbacusGeo = track(new RoundedBoxGeometry(0.36, 0.075, 0.36, 2, 0.012));

  const span = cfg.width - 0.56;
  const baseY = 0.20;
  for (let i = 0; i < cfg.columns; i++) {
    const t = cfg.columns === 1 ? 0.5 : i / (cfg.columns - 1);
    const cx = -span / 2 + t * span;

    const base = new THREE.Mesh(colBaseGeo, marbleMat);
    base.position.set(cx, baseY + 0.035, 0);
    base.castShadow = true;
    base.receiveShadow = true;
    temple.add(base);

    const shaft = new THREE.Mesh(colShaftGeo, marbleMat);
    shaft.position.set(cx, baseY + 0.07, 0);
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    temple.add(shaft);

    const abacus = new THREE.Mesh(colAbacusGeo, marbleMat);
    abacus.position.set(cx, baseY + 0.07 + cfg.columnHeight + 0.035, 0);
    abacus.castShadow = true;
    abacus.receiveShadow = true;
    temple.add(abacus);
  }

  // Architrave + corniche
  const entablatureY = baseY + 0.07 + cfg.columnHeight + 0.07;
  const architrave = new THREE.Mesh(
    track(new RoundedBoxGeometry(cfg.width + 0.06, 0.20, cfg.depth * 0.92, 2, 0.016)),
    marbleMat,
  );
  architrave.position.y = entablatureY + 0.10;
  architrave.castShadow = true;
  architrave.receiveShadow = true;
  temple.add(architrave);

  const cornice = new THREE.Mesh(
    track(new RoundedBoxGeometry(cfg.width + 0.22, 0.09, cfg.depth + 0.12, 2, 0.016)),
    marbleMat,
  );
  cornice.position.y = entablatureY + 0.245;
  cornice.castShadow = true;
  cornice.receiveShadow = true;
  temple.add(cornice);

  // Fronton triangulaire (tympan + rampants)
  const pediment = new THREE.Mesh(
    track(buildPedimentGeometry(cfg.width + 0.16, cfg.pedimentHeight, cfg.depth * 0.88)),
    marbleMat,
  );
  pediment.position.y = entablatureY + 0.28;
  pediment.castShadow = true;
  pediment.receiveShadow = true;
  temple.add(pediment);

  // Corniches inclinées du fronton
  const halfW = (cfg.width + 0.24) / 2;
  const slopeLen = Math.hypot(halfW, cfg.pedimentHeight + 0.04);
  const slopeAngle = Math.atan2(cfg.pedimentHeight + 0.04, halfW);
  const rakingGeo = track(new RoundedBoxGeometry(slopeLen + 0.08, 0.075, cfg.depth + 0.14, 2, 0.015));
  for (const side of [-1, 1] as const) {
    const raking = new THREE.Mesh(rakingGeo, marbleMat);
    raking.position.set(
      side * (halfW / 2),
      entablatureY + 0.28 + (cfg.pedimentHeight + 0.04) / 2 + 0.02,
      0,
    );
    raking.rotation.z = -side * slopeAngle;
    raking.castShadow = true;
    raking.receiveShadow = true;
    temple.add(raking);
  }

  return temple;
}

/**
 * Construit une statue classique debout (Empereur / Héros antique) pour les angles du diorama.
 */
function buildClassicalStatue(
  name: string,
  mat: THREE.Material,
  sharedGeoms: THREE.BufferGeometry[],
  raisedRightArm: boolean,
): THREE.Group {
  const statue = new THREE.Group();
  statue.name = name;
  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    sharedGeoms.push(g);
    return g;
  };

  const add = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    const m = new THREE.Mesh(track(g), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.scale.set(sx, sy, sz);
    m.castShadow = true;
    m.receiveShadow = true;
    statue.add(m);
  };

  // Jambes & tunique plissée
  add(new THREE.CylinderGeometry(0.072, 0.062, 0.52, 12), -0.095, 0.26, 0.01);
  add(new THREE.CylinderGeometry(0.072, 0.062, 0.52, 12), 0.095, 0.26, -0.02);
  add(buildPleatedRobeGeometry(0.22, 0.17, 0.42, 12, 0.018, 0.86), 0, 0.36, 0);

  // Cuirasse & cape drapée
  add(new THREE.CylinderGeometry(0.185, 0.155, 0.44, 16), 0, 0.94, 0, 0, 0, 0, 1.08, 1, 0.84);
  add(buildRomanPaludamentumGeometry(0.22, 0.30, 0.95), 0, 1.12, 0.02);

  // Cou & tête sculptée
  add(new THREE.CylinderGeometry(0.062, 0.072, 0.10, 12), 0, 1.21, 0);
  add(new THREE.SphereGeometry(0.125, 16, 14), 0, 1.34, 0, 0, 0, 0, 0.96, 1.08, 1.0);

  // Bras gauche & bras droit (levé en salut impérial si demandé)
  add(new THREE.CylinderGeometry(0.052, 0.044, 0.38, 10), -0.22, 0.95, -0.04, 0.35, 0, 0.22);
  if (raisedRightArm) {
    add(new THREE.CylinderGeometry(0.052, 0.044, 0.42, 10), 0.23, 1.18, -0.08, -0.45, 0, -0.35);
  } else {
    add(new THREE.CylinderGeometry(0.052, 0.044, 0.38, 10), 0.22, 0.95, -0.04, 0.25, 0, -0.22);
  }

  return statue;
}

/**
 * Instancie le plateau 3D sculptural « Acropole Romaine » inspiré d'un diorama antique :
 * - Table en chêne chaud sous le plateau
 * - 64 dalles biseautées Or brossé & Terre cuite romaine (surface à y = 0)
 * - Périmètre de ruines en marbre blanc, portique 4 colonnes à gauche, grand temple 6 colonnes à l'arrière-droit
 * - Mur central arrière orné de la foudre ailée d'or en relief
 * - Statue dorée sur colonne dorée à l'arrière-gauche & statue terre cuite sur podium à droite
 */
export function createAcropolisBoard3D(): CustomBoard3DInstance {
  const group = new THREE.Group();
  group.name = 'acropolis-roman-diorama';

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

  // Matériaux coordonnés
  const goldTileMat = trackMat(makeBoardMaterial(
    { kind: 'metal', base: '#dfb544', accent: '#b48820', roughness: 0.28, metalness: 0.78 },
    101,
    1,
  ));
  const terracottaTileMat = trackMat(makeBoardMaterial(
    { kind: 'slate', base: '#9e4229', accent: '#6e2816', roughness: 0.62, metalness: 0.06 },
    102,
    1,
  ));
  const mortarMat = trackMat(makeBoardMaterial(
    { kind: 'metal', base: '#7c5b1e', accent: '#4d360d', roughness: 0.45, metalness: 0.55 },
    103,
    2,
  ));
  const whiteMarbleMat = trackMat(makeBoardMaterial(
    { kind: 'marble', base: '#efece5', accent: '#d8d3c8', roughness: 0.76, metalness: 0.02 },
    104,
    2,
  ));
  const statueGoldMat = trackMat(makeBoardMaterial(
    { kind: 'metal', base: '#e8bd4a', accent: '#a87d1a', roughness: 0.22, metalness: 0.90 },
    105,
    1,
  ));
  const statueTerracottaMat = trackMat(makeBoardMaterial(
    { kind: 'slate', base: '#9a3b24', accent: '#5d1e10', roughness: 0.54, metalness: 0.12 },
    106,
    1,
  ));
  const woodTableMat = trackMat(makeBoardMaterial(
    { kind: 'wood', base: '#7e4c24', accent: '#4f2c12', roughness: 0.58, metalness: 0.02 },
    107,
    4,
  ));

  // 1. Table en bois chaud sous le diorama
  const tableMesh = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(24, 0.38, 18)), woodTableMat);
  tableMesh.name = 'wooden-table';
  tableMesh.position.y = -0.53;
  tableMesh.receiveShadow = true;
  group.add(tableMesh);

  // 2. Dalle de base en marbre blanc de l'Acropole (sous le plateau, top à y = -0.045 pour éviter tout Z-fighting)
  const plinthMesh = new THREE.Mesh(trackGeom(new RoundedBoxGeometry(10.8, 0.30, 10.6, 3, 0.05)), whiteMarbleMat);
  plinthMesh.name = 'acropolis-marble-plinth';
  plinthMesh.position.y = -0.195;
  plinthMesh.castShadow = true;
  plinthMesh.receiveShadow = true;
  group.add(plinthMesh);

  // 3. Lit doré creux (top à y = -0.025) & 64 dalles biseautées Or / Terre cuite (surface exacte à y = 0)
  const bedMesh = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(8.14, 0.06, 8.14)), mortarMat);
  bedMesh.position.y = -0.055;
  bedMesh.receiveShadow = true;
  group.add(bedMesh);

  const tileGeo = trackGeom(new RoundedBoxGeometry(0.955, 0.09, 0.955, 2, 0.018));
  const tilesGroup = new THREE.Group();
  tilesGroup.name = 'board-tiles';
  for (let f = 0; f < 8; f++) {
    for (let r = 0; r < 8; r++) {
      const isLight = (f + r) % 2 === 1;
      const tile = new THREE.Mesh(tileGeo, isLight ? goldTileMat : terracottaTileMat);
      tile.position.set(f - 3.5, -0.045, 3.5 - r);
      tile.receiveShadow = true;
      tilesGroup.add(tile);
    }
  }
  group.add(tilesGroup);

  // 4. Murets en ruines de marbre blanc sur tout le périmètre
  const ruinsGroup = new THREE.Group();
  ruinsGroup.name = 'acropolis-ruin-walls';
  const ruinBlocks: Array<[number, number, number, number, number, number, number?]> = [
    // Bord avant (+Z, volontairement bas pour ne jamais obstruer la caméra blanche)
    [1.65, 0.42, 0.52, -3.55, 0.21, 4.58, 0.03],
    [1.45, 0.32, 0.48, -1.85, 0.16, 4.62, -0.02],
    [1.55, 0.48, 0.54, -0.25, 0.24, 4.56, 0.02],
    [1.50, 0.36, 0.50, 1.45, 0.18, 4.60, -0.03],
    [1.85, 0.46, 0.54, 3.35, 0.23, 4.58, 0.02],
    // Angle avant-gauche (-X, +Z) : massif ruiné
    [1.15, 0.78, 1.15, -4.68, 0.39, 4.18, 0.05],
    [0.85, 0.54, 0.95, -4.72, 0.27, 2.95, -0.04],
    // Angle arrière-gauche (-X, -Z) : mur d'enceinte plus haut
    [0.72, 1.28, 1.85, -4.72, 0.64, -3.55, 0.02],
    [1.65, 1.38, 0.62, -3.65, 0.69, -4.68, -0.02],
    [0.95, 0.92, 0.58, -2.35, 0.46, -4.68, 0.03],
    // Bord droit avant (+X, +Z) : muret en ruines bas
    [0.58, 0.52, 1.65, 4.68, 0.26, 3.65, -0.03],
    [0.54, 0.38, 1.45, 4.70, 0.19, 1.95, 0.02],
    [0.64, 0.68, 0.95, 4.68, 0.34, 0.55, -0.02],
  ];
  for (const [w, h, d, x, y, z, ry = 0] of ruinBlocks) {
    const block = new THREE.Mesh(trackGeom(new RoundedBoxGeometry(w, h, d, 2, 0.06)), whiteMarbleMat);
    block.position.set(x, y, z);
    block.rotation.y = ry;
    block.castShadow = true;
    block.receiveShadow = true;
    ruinsGroup.add(block);
  }
  ruinsGroup.position.y = -0.045;
  group.add(ruinsGroup);

  // 5. Portique classique 4 colonnes sur le côté gauche (-X)
  const leftPortico = buildClassicalTempleFacade(
    { name: 'left-portico-4col', columns: 4, width: 3.35, depth: 0.74, columnHeight: 1.36, pedimentHeight: 0.56 },
    whiteMarbleMat,
    ownedGeoms,
  );
  leftPortico.position.set(-4.72, -0.045, 0.15);
  leftPortico.rotation.y = Math.PI / 2;
  group.add(leftPortico);

  // 6. Grand Temple 6 colonnes (style Parthénon) à l'arrière-droit (-Z, +X)
  const backTemple = buildClassicalTempleFacade(
    { name: 'back-temple-6col', columns: 6, width: 3.85, depth: 0.86, columnHeight: 1.48, pedimentHeight: 0.64 },
    whiteMarbleMat,
    ownedGeoms,
  );
  backTemple.position.set(2.65, -0.045, -4.72);
  group.add(backTemple);

  // 7. Mur central arrière avec emblème de Foudre Ailée Dorée en relief
  const emblemWallGroup = new THREE.Group();
  emblemWallGroup.name = 'center-emblem-wall';
  emblemWallGroup.position.y = -0.045;
  const mainWall = new THREE.Mesh(trackGeom(new RoundedBoxGeometry(2.35, 1.36, 0.46, 2, 0.05)), whiteMarbleMat);
  mainWall.position.set(-0.65, 0.68, -4.68);
  mainWall.castShadow = true;
  mainWall.receiveShadow = true;
  emblemWallGroup.add(mainWall);

  const wallCrown = new THREE.Mesh(trackGeom(new RoundedBoxGeometry(1.55, 0.30, 0.42, 2, 0.05)), whiteMarbleMat);
  wallCrown.position.set(-0.45, 1.44, -4.68);
  wallCrown.castShadow = true;
  wallCrown.receiveShadow = true;
  emblemWallGroup.add(wallCrown);

  const bolt = new THREE.Mesh(trackGeom(buildLightningBoltGeometry()), statueGoldMat);
  bolt.position.set(-0.65, 0.86, -4.42);
  bolt.castShadow = true;
  emblemWallGroup.add(bolt);

  for (const side of [-1, 1] as const) {
    const wing = new THREE.Mesh(trackGeom(buildEmblemWingGeometry(side)), statueGoldMat);
    wing.position.set(-0.65 + side * 0.06, 0.84, -4.43);
    wing.castShadow = true;
    emblemWallGroup.add(wing);
  }
  group.add(emblemWallGroup);

  // 8. Statue dorée sur colonne dorée à l'arrière-gauche (-X, -Z)
  const goldStatueGroup = new THREE.Group();
  goldStatueGroup.name = 'back-left-gold-statue';
  const goldPedBase = new THREE.Mesh(trackGeom(new RoundedBoxGeometry(0.76, 0.16, 0.76, 2, 0.02)), statueGoldMat);
  goldPedBase.position.y = 0.08;
  goldPedBase.castShadow = true;
  goldPedBase.receiveShadow = true;
  goldStatueGroup.add(goldPedBase);

  const goldPedCol = new THREE.Mesh(trackGeom(buildFlutedColumnGeometry(0.24, 0.21, 1.25, 16, 12)), statueGoldMat);
  goldPedCol.position.y = 0.16;
  goldPedCol.castShadow = true;
  goldPedCol.receiveShadow = true;
  goldStatueGroup.add(goldPedCol);

  const goldPedTop = new THREE.Mesh(trackGeom(new RoundedBoxGeometry(0.74, 0.14, 0.74, 2, 0.02)), statueGoldMat);
  goldPedTop.position.y = 1.48;
  goldPedTop.castShadow = true;
  goldPedTop.receiveShadow = true;
  goldStatueGroup.add(goldPedTop);

  const goldHero = buildClassicalStatue('gold-hero-statue', statueGoldMat, ownedGeoms, false);
  goldHero.position.y = 1.55;
  goldHero.rotation.y = 0.25;
  goldStatueGroup.add(goldHero);

  goldStatueGroup.position.set(-4.35, -0.34, -5.55);
  group.add(goldStatueGroup);

  // 9. Podium terre cuite & statue commandant terre cuite sur le côté droit (+X)
  const terraStatueGroup = new THREE.Group();
  terraStatueGroup.name = 'right-terracotta-statue';
  const podium = new THREE.Mesh(trackGeom(new RoundedBoxGeometry(1.18, 0.36, 1.85, 2, 0.03)), statueTerracottaMat);
  podium.position.y = 0.18;
  podium.castShadow = true;
  podium.receiveShadow = true;
  terraStatueGroup.add(podium);

  const terraCommander = buildClassicalStatue('terracotta-commander-statue', statueTerracottaMat, ownedGeoms, true);
  terraCommander.position.set(0, 0.36, -0.25);
  terraCommander.rotation.y = -Math.PI / 2 + 0.18;
  terraStatueGroup.add(terraCommander);

  terraStatueGroup.position.set(4.92, -0.045, -1.65);
  group.add(terraStatueGroup);

  return {
    group,
    surfaceHeight: 0,
    dispose: () => {
      for (const g of ownedGeoms) g.dispose();
      for (const m of ownedMats) disposeMaterial(m);
    },
  };
}
