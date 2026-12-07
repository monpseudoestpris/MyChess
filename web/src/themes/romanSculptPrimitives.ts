import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildLoftedGeometry } from './greekSculptPrimitives';

/** Hauteur du plateau supérieur du socle romain impérial commun aux 6 pièces. */
export const ROMAN_PEDESTAL_TOP_Y = 0.21;

function mergeParts(parts: THREE.BufferGeometry[], fallback: () => THREE.BufferGeometry): THREE.BufferGeometry {
  const normalized = parts.map((g) => {
    const nonIdx = g.index ? g.toNonIndexed() : g;
    if (!nonIdx.attributes.normal) nonIdx.computeVertexNormals();
    // Supprime les UVs si une des géométries n'en a pas pour garantir la compatibilité mergeGeometries.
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
 * Socle circulaire impérial romain à degrés et doucine (profil net proche des socles dorés/terre cuite).
 * Ancré à y = 0, plateau supérieur à y = ROMAN_PEDESTAL_TOP_Y.
 */
export function buildRomanPedestalGeometry(): THREE.BufferGeometry {
  const control: Array<[number, number]> = [
    [0.0, 0.0],
    [0.36, 0.0],
    [0.37, 0.022],
    [0.365, 0.055],
    [0.335, 0.072],
    [0.335, 0.095],
    [0.315, 0.118],
    [0.325, 0.138],
    [0.30, 0.162],
    [0.275, 0.185],
    [0.282, 0.202],
    [0.258, ROMAN_PEDESTAL_TOP_Y],
    [0.0, ROMAN_PEDESTAL_TOP_Y],
  ];
  const pts = control.map(([r, y]) => new THREE.Vector2(r, y));
  const geom = new THREE.LatheGeometry(pts, 44);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Bouclier rectangulaire courbé de légionnaire romain (scutum) avec umbo central bombé.
 * Centré à l'origine, face convexe orientée vers +Z.
 */
export function buildRomanScutumGeometry(width = 0.24, height = 0.38, thickness = 0.026): THREE.BufferGeometry {
  const segX = 12;
  const segY = 8;
  const radius = width * 0.92;
  const halfAngle = (width / radius) * 0.5;
  const parts: THREE.BufferGeometry[] = [];

  // Coque cylindrique courbée construite par 2 faces + bords
  const shell = new THREE.BoxGeometry(width, height, thickness, segX, segY, 1);
  const pos = shell.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = x / (width * 0.5); // -1 .. 1
    const angle = t * halfAngle;
    const r = radius + z;
    const nx = Math.sin(angle) * r;
    const nz = Math.cos(angle) * r - radius;
    // Léger arrondi des coins du scutum
    const cornerPull = 1 - 0.05 * t * t * ((y / (height * 0.5)) ** 2);
    pos.setXYZ(i, nx * cornerPull, y * cornerPull, nz);
  }
  shell.computeVertexNormals();
  parts.push(shell);

  // Umbo central hémisphérique
  const umbo = new THREE.SphereGeometry(0.052, 16, 12);
  umbo.scale(1.0, 1.0, 0.55);
  umbo.translate(0, 0, thickness * 0.52);
  parts.push(umbo);

  // Arête verticale centrale (spina)
  const spina = new THREE.BoxGeometry(0.026, height * 0.78, 0.02);
  spina.translate(0, 0, thickness * 0.42);
  parts.push(spina);

  return mergeParts(parts, () => new THREE.BoxGeometry(width, height, thickness));
}

/**
 * Aigle impérial romain (Aquila) aux ailes déployées sur traverse horizontale.
 * Origine à la base de la traverse ; hauteur totale ~0.18.
 */
export function buildRomanAquilaGeometry(scale = 1): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Traverse horizontale
  const bar = new THREE.CylinderGeometry(0.011 * scale, 0.011 * scale, 0.14 * scale, 10);
  bar.rotateZ(Math.PI / 2);
  parts.push(bar);

  // Corps & tête de l'aigle
  const body = new THREE.SphereGeometry(0.032 * scale, 12, 10);
  body.scale(0.85, 1.35, 0.85);
  body.translate(0, 0.048 * scale, 0);
  parts.push(body);

  const head = new THREE.SphereGeometry(0.02 * scale, 10, 10);
  head.translate(0, 0.095 * scale, -0.008 * scale);
  parts.push(head);

  const beak = new THREE.ConeGeometry(0.009 * scale, 0.024 * scale, 8);
  beak.rotateX(-Math.PI / 2);
  beak.translate(0, 0.094 * scale, -0.028 * scale);
  parts.push(beak);

  // Deux ailes déployées en V
  for (const side of [-1, 1] as const) {
    const wing = buildLoftedGeometry(
      [
        { x: side * 0.02 * scale, y: 0.05 * scale, z: 0, rx: 0.016 * scale, rz: 0.01 * scale },
        { x: side * 0.068 * scale, y: 0.09 * scale, z: 0.005 * scale, rx: 0.024 * scale, rz: 0.009 * scale },
        { x: side * 0.115 * scale, y: 0.125 * scale, z: 0.012 * scale, rx: 0.018 * scale, rz: 0.007 * scale },
        { x: side * 0.14 * scale, y: 0.14 * scale, z: 0.016 * scale, rx: 0.008 * scale, rz: 0.005 * scale },
      ],
      8,
      true,
    );
    parts.push(wing);
  }

  return mergeParts(parts, () => new THREE.SphereGeometry(0.04 * scale, 10, 10));
}

/**
 * Couronne de laurier impériale romaine (anneau de feuilles sculptées).
 * Centrée dans le plan XZ à y = 0.
 */
export function buildRomanLaurelCrownGeometry(radius = 0.088): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const baseBand = new THREE.TorusGeometry(radius, 0.011, 8, 24);
  baseBand.rotateX(Math.PI / 2);
  parts.push(baseBand);

  const leafCount = 14;
  for (let i = 0; i < leafCount; i++) {
    const theta = (i / leafCount) * Math.PI * 2;
    const leaf = new THREE.SphereGeometry(0.022, 8, 6);
    leaf.scale(0.55, 1.45, 0.35);
    leaf.rotateZ(0.45);
    leaf.rotateY(-theta + Math.PI / 2);
    leaf.translate(Math.cos(theta) * (radius + 0.008), 0.014, Math.sin(theta) * (radius + 0.008));
    parts.push(leaf);
  }

  return mergeParts(parts, () => new THREE.TorusGeometry(radius, 0.015, 8, 20));
}

/**
 * Cape impériale (paludamentum) drapée des épaules jusqu'au socle derrière la figurine.
 * Origine au niveau des épaules (y = 0) et descend vers y = -dropHeight, côté +Z (dos).
 */
export function buildRomanPaludamentumGeometry(
  shoulderWidth = 0.18,
  hemWidth = 0.25,
  dropHeight = 0.62,
): THREE.BufferGeometry {
  const segX = 14;
  const segY = 12;
  const geom = new THREE.BoxGeometry(1, dropHeight, 0.024, segX, segY, 1);
  const pos = geom.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i); // -0.5 .. 0.5
    const yRaw = pos.getY(i); // -dropHeight/2 .. dropHeight/2
    const zRaw = pos.getZ(i);
    const v = Math.min(1, Math.max(0, 0.5 - yRaw / dropHeight)); // 0 aux épaules, 1 en bas
    const widthAtY = THREE.MathUtils.lerp(shoulderWidth, hemWidth, Math.pow(v, 0.8));
    const x = nx * widthAtY * 2;
    // Courbure enveloppant le dos (+Z) + plis verticaux dynamiques
    const curveBack = 0.075 + v * 0.085 - nx * nx * 0.18;
    const fold = Math.sin(nx * Math.PI * 5) * 0.014 * (0.35 + v * 0.85);
    const y = -v * dropHeight;
    pos.setXYZ(i, x, y, curveBack + fold + zRaw);
  }

  geom.computeVertexNormals();
  return geom;
}
