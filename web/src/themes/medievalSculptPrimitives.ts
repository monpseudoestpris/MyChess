import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Hauteur du plateau supérieur du socle hexagonal médiéval standard. */
export const MEDIEVAL_HEX_BASE_TOP_Y = 0.14;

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
 * Socle hexagonal médiéval biseauté (fidèle aux socles de figurines de la citadelle).
 * Ancré à y = 0, plateau supérieur à y = MEDIEVAL_HEX_BASE_TOP_Y (ou 0.19 avec double degré).
 */
export function buildMedievalHexBaseGeometry(radius = 0.35, doubleStep = false): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const tier1 = new THREE.CylinderGeometry(radius * 0.94, radius, 0.075, 6);
  tier1.translate(0, 0.0375, 0);
  parts.push(tier1);

  const tier2 = new THREE.CylinderGeometry(radius * 0.82, radius * 0.89, 0.065, 6);
  tier2.translate(0, 0.075 + 0.0325, 0);
  parts.push(tier2);

  if (doubleStep) {
    const tier3 = new THREE.CylinderGeometry(radius * 0.72, radius * 0.78, 0.05, 6);
    tier3.translate(0, 0.14 + 0.025, 0);
    parts.push(tier3);
  }

  return mergeParts(parts, () => new THREE.CylinderGeometry(radius * 0.85, radius, MEDIEVAL_HEX_BASE_TOP_Y, 6));
}

/**
 * Casque médiéval à large bord (chapel de fer / kettle helmet) des fantassins.
 * Origine à la base de la calotte (y = 0).
 */
export function buildKettleHelmetGeometry(): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.0, 0.092),
    new THREE.Vector2(0.052, 0.084),
    new THREE.Vector2(0.084, 0.055),
    new THREE.Vector2(0.095, 0.015),
    new THREE.Vector2(0.142, -0.018),
    new THREE.Vector2(0.146, -0.026),
    new THREE.Vector2(0.132, -0.028),
    new THREE.Vector2(0.086, 0.002),
  ];
  const geom = new THREE.LatheGeometry(pts, 24);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Écu médiéval (heater shield) légèrement bombé, centré à l'origine, face vers +Z.
 */
export function buildHeaterShieldGeometry(width = 0.21, height = 0.29): THREE.BufferGeometry {
  const hw = width / 2;
  const hh = height / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, hh);
  shape.lineTo(hw, hh);
  shape.lineTo(hw, hh * 0.15);
  shape.quadraticCurveTo(hw * 0.88, -hh * 0.58, 0, -hh);
  shape.quadraticCurveTo(-hw * 0.88, -hh * 0.58, -hw, hh * 0.15);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.009,
    bevelSize: 0.007,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geom.translate(0, 0, -0.011);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Mitre épiscopale gothique pointue (double pointe avant/arrière) pour le Fou.
 * Origine à la base du bandeau (y = 0).
 */
export function buildBishopMitreGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const band = new THREE.CylinderGeometry(0.092, 0.095, 0.045, 20);
  band.translate(0, 0.022, 0);
  parts.push(band);

  for (const dir of [-1, 1] as const) {
    const peak = new THREE.ConeGeometry(0.082, 0.185, 16);
    peak.scale(1.0, 1.0, 0.58);
    peak.rotateX(dir * 0.16);
    peak.translate(0, 0.125, dir * 0.022);
    parts.push(peak);
  }

  return mergeParts(parts, () => new THREE.ConeGeometry(0.09, 0.2, 16));
}

/**
 * Couronne médiévale gothique à fleurons pointus (Roi & Reine).
 * Centrée dans XZ à y = 0.
 */
export function buildMedievalCrownGeometry(radius = 0.09, points = 6, crossTop = false): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const circlet = new THREE.CylinderGeometry(radius * 1.04, radius, 0.055, 20);
  circlet.translate(0, 0.0275, 0);
  parts.push(circlet);

  for (let i = 0; i < points; i++) {
    const theta = (i / points) * Math.PI * 2;
    const spike = new THREE.ConeGeometry(0.024, 0.072, 6);
    spike.translate(Math.cos(theta) * radius, 0.082, Math.sin(theta) * radius);
    parts.push(spike);
  }

  if (crossTop) {
    const vBar = new THREE.BoxGeometry(0.022, 0.10, 0.022);
    vBar.translate(0, 0.135, 0);
    parts.push(vBar);
    const hBar = new THREE.BoxGeometry(0.072, 0.022, 0.022);
    hBar.translate(0, 0.148, 0);
    parts.push(hBar);
  }

  return mergeParts(parts, () => new THREE.CylinderGeometry(radius, radius, 0.08, 16));
}

/**
 * Étendard royal médiéval (oriflamme drapée flottante) porté par la Reine.
 * Origine en haut du mât (attache à x = 0, y = 0), descend et flotte vers +Z / +X.
 */
export function buildMedievalBannerGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0.18, -0.08);
  shape.quadraticCurveTo(0.16, -0.24, 0.12, -0.44);
  shape.lineTo(0.06, -0.36);
  shape.lineTo(0.01, -0.48);
  shape.lineTo(0, -0.02);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.016,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geom.translate(0, 0, -0.008);
  // Légère ondulation organique du tissu
  const pos = geom.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    pos.setZ(i, z + Math.sin(x * 22 + y * 9) * 0.016);
  }
  geom.computeVertexNormals();
  return geom;
}
