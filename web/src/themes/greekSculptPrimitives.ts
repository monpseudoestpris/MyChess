import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface LoftSample {
  x: number;
  y: number;
  z: number;
  rx: number;
  rz: number;
}

/** Hauteur du plateau supérieur du socle classique commun à toutes les pièces grecques. */
export const GREEK_PEDESTAL_TOP_Y = 0.22;

/**
 * Socle circulaire mouluré à 3 niveaux (base torique large, gorge, tore médian, plateau supérieur),
 * fidèle aux socles sculptés en pierre du jeu grec de référence.
 */
export function buildGreekPedestalGeometry(): THREE.BufferGeometry {
  const control: Array<[number, number]> = [
    [0.0, 0.0],
    [0.355, 0.0],
    [0.37, 0.025],
    [0.365, 0.06],
    [0.34, 0.085],
    [0.325, 0.095],
    [0.34, 0.115],
    [0.335, 0.145],
    [0.305, 0.165],
    [0.295, 0.175],
    [0.305, 0.195],
    [0.285, 0.215],
    [0.255, GREEK_PEDESTAL_TOP_Y],
    [0.0, GREEK_PEDESTAL_TOP_Y],
  ];

  const pts = control.map(([r, y]) => new THREE.Vector2(r, y));
  const geom = new THREE.LatheGeometry(pts, 48);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Construit un volume organique fermé par balayage (loft) de sections elliptiques le long d'une épine 3D.
 * Utilise un repère stable sans torsion brutale (compatible avec les axes verticaux) et génère normales + UVs.
 */
export function buildLoftedGeometry(
  samples: readonly LoftSample[],
  radialSegments = 16,
  closeCaps = true,
): THREE.BufferGeometry {
  if (samples.length < 2) {
    return new THREE.SphereGeometry(0.02, 8, 8);
  }

  const rings = samples.length;
  const cols = radialSegments + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const prevNormal = new THREE.Vector3(1, 0, 0);
  const tangent = new THREE.Vector3();
  const binormal = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const altUp = new THREE.Vector3(0, 0, 1);

  for (let i = 0; i < rings; i++) {
    const curr = samples[i]!;
    const prev = samples[Math.max(0, i - 1)]!;
    const next = samples[Math.min(rings - 1, i + 1)]!;

    tangent.set(next.x - prev.x, next.y - prev.y, next.z - prev.z);
    if (tangent.lengthSq() < 1e-8) {
      tangent.set(0, 1, 0);
    } else {
      tangent.normalize();
    }

    if (i === 0) {
      const ref = Math.abs(tangent.dot(up)) > 0.92 ? altUp : up;
      binormal.crossVectors(tangent, ref).normalize();
      normal.crossVectors(binormal, tangent).normalize();
    } else {
      normal.copy(prevNormal).addScaledVector(tangent, -prevNormal.dot(tangent));
      if (normal.lengthSq() < 1e-6) {
        const ref = Math.abs(tangent.dot(up)) > 0.92 ? altUp : up;
        normal.crossVectors(ref, tangent).normalize();
      } else {
        normal.normalize();
      }
      binormal.crossVectors(tangent, normal).normalize();
    }
    prevNormal.copy(normal);

    // Aligne la section elliptique : rx sur l'axe latéral (X local), rz sur l'axe profondeur.
    const v = i / (rings - 1);
    for (let j = 0; j < cols; j++) {
      const u = j / radialSegments;
      const theta = u * Math.PI * 2;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);

      const px = curr.x + normal.x * (cos * curr.rx) + binormal.x * (sin * curr.rz);
      const py = curr.y + normal.y * (cos * curr.rx) + binormal.y * (sin * curr.rz);
      const pz = curr.z + normal.z * (cos * curr.rx) + binormal.z * (sin * curr.rz);

      positions.push(px, py, pz);
      uvs.push(u, v);
    }
  }

  for (let i = 0; i < rings - 1; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + j + 1;
      const d = i * cols + j + 1;
      indices.push(a, d, b, b, d, c);
    }
  }

  if (closeCaps) {
    const first = samples[0]!;
    const startCenterIdx = positions.length / 3;
    positions.push(first.x, first.y, first.z);
    uvs.push(0.5, 0);
    for (let j = 0; j < radialSegments; j++) {
      indices.push(startCenterIdx, j, j + 1);
    }

    const last = samples[rings - 1]!;
    const endCenterIdx = positions.length / 3;
    const lastRingOffset = (rings - 1) * cols;
    positions.push(last.x, last.y, last.z);
    uvs.push(0.5, 1);
    for (let j = 0; j < radialSegments; j++) {
      indices.push(endCenterIdx, lastRingOffset + j + 1, lastRingOffset + j);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Fût de colonne dorique/ionique cannelée (20 cannelures concaves) avec léger galbe (entasis).
 * Origine à y = 0, s'étend jusqu'à y = height.
 */
export function buildFlutedColumnGeometry(
  radiusBottom = 0.165,
  radiusTop = 0.138,
  height = 0.72,
  flutes = 20,
  heightSegments = 20,
): THREE.BufferGeometry {
  const radialSegments = flutes * 4;
  const cols = radialSegments + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= heightSegments; iy++) {
    const v = iy / heightSegments;
    const y = v * height;
    // Entasis classique : léger renflement organique au tiers inférieur.
    const entasis = Math.sin(v * Math.PI) * 0.008;
    const baseR = THREE.MathUtils.lerp(radiusBottom, radiusTop, v) + entasis;
    // Atténuation douce des cannelures aux extrémités pour une jonction nette avec les moulures.
    const fluteEnvelope = Math.sin(Math.min(1, v * 12) * (Math.PI / 2)) *
      Math.sin(Math.min(1, (1 - v) * 12) * (Math.PI / 2));
    const fluteDepth = baseR * 0.105 * fluteEnvelope;

    for (let ix = 0; ix < cols; ix++) {
      const u = ix / radialSegments;
      const theta = u * Math.PI * 2;
      // Cannelures concaves séparées par des arêtes vives (arrises).
      const concave = Math.abs(Math.sin(theta * flutes * 0.5));
      const r = baseR - fluteDepth * concave;
      positions.push(Math.cos(theta) * r, y, Math.sin(theta) * r);
      uvs.push(u * 2, v * 2);
    }
  }

  for (let iy = 0; iy < heightSegments; iy++) {
    for (let ix = 0; ix < radialSegments; ix++) {
      const a = iy * cols + ix;
      const b = (iy + 1) * cols + ix;
      const c = (iy + 1) * cols + ix + 1;
      const d = iy * cols + ix + 1;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Jupe ou péplos drapé grec à plis verticaux sculptés (utilisé pour la Dame, le Roi et les guerriers).
 * Origine à y = 0 (bas du drapé), s'étend jusqu'à y = height (taille).
 */
export function buildPleatedRobeGeometry(
  radiusBottom: number,
  radiusTop: number,
  height: number,
  pleats = 14,
  pleatDepth = 0.016,
  ellipseZ = 0.88,
): THREE.BufferGeometry {
  const radialSegments = pleats * 4;
  const heightSegments = 14;
  const cols = radialSegments + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= heightSegments; iy++) {
    const v = iy / heightSegments;
    const y = v * height;
    const baseR = THREE.MathUtils.lerp(radiusBottom, radiusTop, Math.pow(v, 0.85));
    const depth = pleatDepth * (1 - v * 0.55);

    for (let ix = 0; ix < cols; ix++) {
      const u = ix / radialSegments;
      const theta = u * Math.PI * 2;
      const fold = Math.sin(theta * pleats) * depth + Math.sin(theta * (pleats * 0.5) + 0.7) * (depth * 0.35);
      const r = baseR + fold;
      positions.push(Math.cos(theta) * r, y, Math.sin(theta) * r * ellipseZ);
      uvs.push(u, v);
    }
  }

  for (let iy = 0; iy < heightSegments; iy++) {
    for (let ix = 0; ix < radialSegments; ix++) {
      const a = iy * cols + ix;
      const b = (iy + 1) * cols + ix;
      const c = (iy + 1) * cols + ix + 1;
      const d = iy * cols + ix + 1;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Bouclier grec rond (aspis / hoplon) bombé avec rebord périphérique saillant.
 * Centré à l'origine, face bombée orientée vers +Z.
 */
export function buildGreekShieldGeometry(radius = 0.175, domeDepth = 0.045): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, domeDepth),
    new THREE.Vector2(radius * 0.35, domeDepth * 0.92),
    new THREE.Vector2(radius * 0.68, domeDepth * 0.68),
    new THREE.Vector2(radius * 0.86, domeDepth * 0.25),
    new THREE.Vector2(radius * 0.92, domeDepth * 0.32),
    new THREE.Vector2(radius, domeDepth * 0.22),
    new THREE.Vector2(radius, 0.0),
    new THREE.Vector2(radius * 0.86, 0.0),
    new THREE.Vector2(radius * 0.82, domeDepth * 0.14),
    new THREE.Vector2(0.0, domeDepth * 0.48),
  ];
  const geom = new THREE.LatheGeometry(pts, 32);
  geom.rotateX(Math.PI / 2);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Cimier en crin de cheval (lophos) de casque corinthien.
 * Orienté dans le plan YZ (front vers -Z, panache vers +Z).
 */
export function buildCorinthianCrestGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0.0, -0.055);
  shape.quadraticCurveTo(0.095, -0.02, 0.115, 0.055);
  shape.quadraticCurveTo(0.11, 0.135, 0.03, 0.15);
  shape.quadraticCurveTo(-0.07, 0.145, -0.105, 0.055);
  shape.quadraticCurveTo(-0.055, 0.075, 0.015, 0.068);
  shape.quadraticCurveTo(0.055, 0.055, 0.05, 0.005);
  shape.quadraticCurveTo(0.04, -0.035, 0.0, -0.055);

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.009,
    bevelSize: 0.007,
    bevelSegments: 3,
    curveSegments: 16,
  });
  geom.translate(0, 0, -0.011);
  // L'extrusion est dans XY (avant vers -X) -> rotation pour orienter l'avant vers -Z.
  geom.rotateY(-Math.PI / 2);
  geom.computeVertexNormals();
  return geom;
}

function createFeatherBlade(length: number, width: number, thickness: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(length * 0.35, width * 0.58, length * 0.78, width * 0.36);
  shape.quadraticCurveTo(length * 0.96, width * 0.16, length, 0);
  shape.quadraticCurveTo(length * 0.95, -width * 0.18, length * 0.75, -width * 0.34);
  shape.quadraticCurveTo(length * 0.35, -width * 0.48, 0, 0);

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.45,
    bevelSize: width * 0.12,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geom.translate(0, 0, -thickness / 2);
  return geom;
}

/**
 * Aile sculptée de Pégase composée d'une arche de couverture et de 9 rémiges en éventail.
 * Origine à l'épaule du cheval ; l'aile se déploie vers l'arrière (+Z), le haut (+Y) et l'extérieur (side * X).
 */
export function buildPegasusWingGeometry(side: -1 | 1): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 1. Arche supérieure (couverture d'épaule).
  const arch = buildLoftedGeometry(
    [
      { x: 0, y: 0, z: 0, rx: 0.028, rz: 0.036 },
      { x: side * 0.055, y: 0.095, z: 0.055, rx: 0.025, rz: 0.032 },
      { x: side * 0.105, y: 0.18, z: 0.135, rx: 0.02, rz: 0.025 },
      { x: side * 0.135, y: 0.23, z: 0.23, rx: 0.014, rz: 0.018 },
    ],
    10,
    true,
  );
  parts.push(arch);

  // 2. Éventail de 9 plumes primaires & secondaires déployées.
  const featherSpecs: Array<{
    ox: number; oy: number; oz: number;
    len: number; w: number;
    yaw: number; pitch: number; roll: number;
  }> = [
    { ox: 0.125, oy: 0.215, oz: 0.21, len: 0.33, w: 0.048, yaw: 0.22, pitch: 0.68, roll: 0.16 },
    { ox: 0.115, oy: 0.195, oz: 0.19, len: 0.34, w: 0.05, yaw: 0.26, pitch: 0.48, roll: 0.15 },
    { ox: 0.105, oy: 0.17, oz: 0.17, len: 0.33, w: 0.05, yaw: 0.3, pitch: 0.29, roll: 0.14 },
    { ox: 0.092, oy: 0.145, oz: 0.145, len: 0.31, w: 0.048, yaw: 0.33, pitch: 0.12, roll: 0.12 },
    { ox: 0.08, oy: 0.12, oz: 0.12, len: 0.28, w: 0.046, yaw: 0.36, pitch: -0.04, roll: 0.1 },
    { ox: 0.068, oy: 0.095, oz: 0.095, len: 0.25, w: 0.044, yaw: 0.38, pitch: -0.19, roll: 0.08 },
    { ox: 0.056, oy: 0.072, oz: 0.072, len: 0.22, w: 0.042, yaw: 0.4, pitch: -0.34, roll: 0.06 },
    { ox: 0.044, oy: 0.05, oz: 0.05, len: 0.185, w: 0.04, yaw: 0.42, pitch: -0.49, roll: 0.05 },
    { ox: 0.032, oy: 0.03, oz: 0.032, len: 0.15, w: 0.038, yaw: 0.44, pitch: -0.64, roll: 0.04 },
  ];

  for (const f of featherSpecs) {
    const blade = createFeatherBlade(f.len, f.w, 0.012);
    // La plume pointe initialement vers +X -> on la tourne vers +Z puis on applique son éventail.
    blade.rotateY(-Math.PI / 2);
    blade.rotateX(-f.pitch);
    blade.rotateY(side * f.yaw);
    blade.rotateZ(side * f.roll);
    blade.translate(side * f.ox, f.oy, f.oz);
    parts.push(blade);
  }

  // Normalise les attributs (non-indexé) pour mergeGeometries.
  const normalized = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(normalized, false);
  for (const g of parts) g.dispose();
  for (const g of normalized) {
    if (!parts.includes(g)) g.dispose();
  }
  if (!merged) {
    return new THREE.BoxGeometry(0.1, 0.2, 0.2);
  }
  merged.computeVertexNormals();
  return merged;
}
