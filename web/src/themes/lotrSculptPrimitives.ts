import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildLoftedGeometry } from './greekSculptPrimitives';

/** Hauteur du plateau supérieur du socle Terre du Milieu. */
export const LOTR_BASE_TOP_Y = 0.22;

function mergeParts(parts: THREE.BufferGeometry[], fallback: () => THREE.BufferGeometry): THREE.BufferGeometry {
  const normalized = parts.map((g) => {
    const nonIdx = g.index ? g.toNonIndexed() : g;
    if (!nonIdx.attributes.normal) nonIdx.computeVertexNormals();
    return nonIdx;
  });
  const allHaveUv = normalized.every((g) => Boolean(g.attributes.uv));
  if (!allHaveUv) {
    for (const g of normalized) {
      if (g.attributes.uv) g.deleteAttribute('uv');
    }
  }
  const merged = mergeGeometries(normalized, false);
  for (const g of parts) g.dispose();
  for (const g of normalized) {
    if (!parts.includes(g)) g.dispose();
  }
  if (!merged) return fallback();
  merged.computeVertexNormals();
  return merged;
}

/**
 * Socle blanc de Minas Tirith (base ronde moulurée + petit parapet crénelé en arc à l'arrière).
 * Ancré à y = 0, plateau à y = LOTR_BASE_TOP_Y.
 */
export function buildGondorBattlementBaseGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const base = new THREE.LatheGeometry([
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.355, 0.0),
    new THREE.Vector2(0.365, 0.03),
    new THREE.Vector2(0.335, 0.06),
    new THREE.Vector2(0.325, 0.16),
    new THREE.Vector2(0.335, 0.195),
    new THREE.Vector2(0.305, LOTR_BASE_TOP_Y),
    new THREE.Vector2(0.0, LOTR_BASE_TOP_Y),
  ], 36);
  parts.push(base);

  // Petit arc de créneaux à l'arrière du socle (signature Minas Tirith de la photo)
  for (let i = 0; i < 5; i++) {
    const theta = Math.PI * 0.2 + (i / 4) * Math.PI * 0.6; // arc arrière (+Z)
    const merlon = new THREE.BoxGeometry(0.075, 0.095, 0.065);
    merlon.rotateY(-theta + Math.PI / 2);
    merlon.translate(Math.cos(theta) * 0.285, LOTR_BASE_TOP_Y + 0.042, Math.sin(theta) * 0.285);
    parts.push(merlon);
  }

  return mergeParts(parts, () => new THREE.CylinderGeometry(0.32, 0.36, LOTR_BASE_TOP_Y, 24));
}

/**
 * Socle sombre de Barad-dûr (degrés sombres & arêtes gothiques).
 * Ancré à y = 0, plateau à y = LOTR_BASE_TOP_Y.
 */
export function buildMordorObsidianBaseGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const base = new THREE.LatheGeometry([
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.36, 0.0),
    new THREE.Vector2(0.37, 0.035),
    new THREE.Vector2(0.33, 0.065),
    new THREE.Vector2(0.34, 0.10),
    new THREE.Vector2(0.31, 0.145),
    new THREE.Vector2(0.32, 0.185),
    new THREE.Vector2(0.28, LOTR_BASE_TOP_Y),
    new THREE.Vector2(0.0, LOTR_BASE_TOP_Y),
  ], 32);
  parts.push(base);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rib = new THREE.BoxGeometry(0.035, 0.13, 0.045);
    rib.rotateY(-a);
    rib.translate(Math.cos(a) * 0.315, 0.115, Math.sin(a) * 0.315);
    parts.push(rib);
  }

  return mergeParts(parts, () => new THREE.CylinderGeometry(0.30, 0.36, LOTR_BASE_TOP_Y, 24));
}

/**
 * Chapeau pointu de Magicien (Gandalf) à large bord ondulé et pointe recourbée.
 */
export function buildWizardHatGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const brim = new THREE.CylinderGeometry(0.18, 0.21, 0.024, 24);
  brim.scale(1.0, 1.0, 1.05);
  parts.push(brim);

  const spire = buildLoftedGeometry([
    { x: 0, y: 0.01, z: 0, rx: 0.095, rz: 0.095 },
    { x: 0, y: 0.12, z: 0.01, rx: 0.068, rz: 0.070 },
    { x: 0.01, y: 0.22, z: 0.035, rx: 0.035, rz: 0.038 },
    { x: 0.02, y: 0.29, z: 0.085, rx: 0.010, rz: 0.012 },
  ], 14, true);
  parts.push(spire);

  return mergeParts(parts, () => new THREE.ConeGeometry(0.12, 0.28, 16));
}

/**
 * Double hache de bataille naine (Gimli) : manche + deux lames courbes symétriques.
 */
export function buildDoubleBattleAxeGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const handle = new THREE.CylinderGeometry(0.015, 0.015, 0.66, 10);
  parts.push(handle);

  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, -0.04);
  bladeShape.quadraticCurveTo(0.08, -0.09, 0.13, -0.14);
  bladeShape.quadraticCurveTo(0.16, 0, 0.13, 0.14);
  bladeShape.quadraticCurveTo(0.08, 0.09, 0, 0.04);
  bladeShape.closePath();

  for (const side of [-1, 1] as const) {
    const blade = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.005,
      bevelSegments: 2,
    });
    blade.translate(0, 0, -0.009);
    if (side === -1) blade.rotateY(Math.PI);
    blade.translate(0, 0.22, 0);
    parts.push(blade);
  }

  return mergeParts(parts, () => new THREE.CylinderGeometry(0.015, 0.015, 0.66, 8));
}

/**
 * Arc recourbé elfique (Legolas) dans le plan XY, centré à l'origine.
 */
export function buildElvenBowGeometry(): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector3(-0.24, 0.04, 0),
    new THREE.Vector3(-0.14, 0.08, 0),
    new THREE.Vector3(0, 0.02, 0),
    new THREE.Vector3(0.14, 0.08, 0),
    new THREE.Vector3(0.24, 0.04, 0),
  ];
  const curve = new THREE.CatmullRomCurve3(pts);
  const geom = new THREE.TubeGeometry(curve, 20, 0.012, 8, false);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Couronne ailée du Gondor (Aragorn).
 */
export function buildGondorWingedCrownGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const band = new THREE.CylinderGeometry(0.094, 0.092, 0.055, 20);
  band.translate(0, 0.025, 0);
  parts.push(band);

  const spire = new THREE.ConeGeometry(0.068, 0.12, 10);
  spire.translate(0, 0.10, 0);
  parts.push(spire);

  for (const side of [-1, 1] as const) {
    const wing = new THREE.BoxGeometry(0.022, 0.11, 0.065);
    wing.rotateZ(-side * 0.35);
    wing.translate(side * 0.095, 0.08, 0.01);
    parts.push(wing);
  }

  return mergeParts(parts, () => new THREE.ConeGeometry(0.08, 0.14, 12));
}

/**
 * Grand heaume à 7 hautes pointes du Seigneur des Ténèbres (Sauron).
 */
export function buildSauronSpikedHelmGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const helm = new THREE.CylinderGeometry(0.082, 0.098, 0.16, 14);
  helm.translate(0, 0.08, 0);
  parts.push(helm);

  // 7 hautes pointes acérées formant la couronne iconique
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const isFront = i === 0 || i === 1 || i === 6;
    const h = isFront ? 0.25 : 0.20;
    const spike = new THREE.ConeGeometry(0.022, h, 5);
    spike.translate(Math.cos(a) * 0.072, 0.15 + h * 0.45, Math.sin(a) * 0.072);
    parts.push(spike);
  }

  return mergeParts(parts, () => new THREE.ConeGeometry(0.09, 0.3, 8));
}

/**
 * Tour Sombre gothique à deux hautes cornes acérées (Orthanc / Barad-dûr, Tour Noire).
 * Origine à y = 0, hauteur totale ~ 1.02.
 */
export function buildDarkSpireTowerGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Corps principal fuselé à arêtes gothiques
  const core = new THREE.CylinderGeometry(0.145, 0.255, 0.72, 8);
  core.translate(0, 0.36, 0);
  parts.push(core);

  // Contreforts acérés tout autour
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const fin = new THREE.ConeGeometry(0.055, 0.76, 4);
    fin.rotateY(a);
    fin.translate(Math.cos(a) * 0.19, 0.38, Math.sin(a) * 0.19);
    parts.push(fin);
  }

  // Deux grandes cornes / pinacles acérés au sommet encadrant l'espace central
  for (const side of [-1, 1] as const) {
    const horn = buildLoftedGeometry([
      { x: side * 0.115, y: 0.68, z: 0, rx: 0.048, rz: 0.055 },
      { x: side * 0.135, y: 0.84, z: 0, rx: 0.036, rz: 0.042 },
      { x: side * 0.115, y: 0.98, z: 0, rx: 0.020, rz: 0.024 },
      { x: side * 0.095, y: 1.06, z: 0, rx: 0.006, rz: 0.008 },
    ], 8, true);
    parts.push(horn);
  }

  return mergeParts(parts, () => new THREE.CylinderGeometry(0.14, 0.25, 0.9, 8));
}
