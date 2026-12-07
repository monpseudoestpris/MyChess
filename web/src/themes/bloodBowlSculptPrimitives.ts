import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildLoftedGeometry, type LoftSample } from './greekSculptPrimitives';

/** Hauteur du plateau supérieur du socle Blood Bowl standard. */
export const BB_BASE_TOP_Y = 0.16;

/** Hauteur du socle rehaussé du Big Boss (Roi). */
export const BB_BOSS_BASE_TOP_Y = 0.21;

function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = parts.map((g) => {
    const nonIdx = g.index ? g.toNonIndexed() : g;
    if (!nonIdx.attributes.normal) nonIdx.computeVertexNormals();
    if (!nonIdx.attributes.uv) {
      const count = nonIdx.attributes.position!.count;
      nonIdx.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    return nonIdx;
  });
  const merged = mergeGeometries(normalized, false);
  for (const g of parts) g.dispose();
  for (const g of normalized) {
    if (!parts.includes(g)) g.dispose();
  }
  if (!merged) return new THREE.BoxGeometry(0.1, 0.1, 0.1);
  merged.computeVertexNormals();
  return merged;
}

/**
 * Socle de figurine Blood Bowl / wargame : bord biseauté robuste avec collerette rivetée.
 */
export function buildBloodBowlBaseGeometry(elevated = false): THREE.BufferGeometry {
  const topY = elevated ? BB_BOSS_BASE_TOP_Y : BB_BASE_TOP_Y;
  const parts: THREE.BufferGeometry[] = [];

  const profile: Array<[number, number]> = elevated
    ? [
        [0.0, 0.0],
        [0.375, 0.0],
        [0.365, 0.035],
        [0.33, 0.095],
        [0.34, 0.11],
        [0.315, 0.16],
        [0.295, topY],
        [0.0, topY],
      ]
    : [
        [0.0, 0.0],
        [0.365, 0.0],
        [0.355, 0.03],
        [0.315, 0.115],
        [0.322, 0.132],
        [0.295, topY],
        [0.0, topY],
      ];

  parts.push(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 40));

  // 8 rivets en fer autour du biseau du socle
  const rivetY = elevated ? 0.08 : 0.075;
  const rivetR = elevated ? 0.345 : 0.335;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8;
    const rivet = new THREE.SphereGeometry(0.022, 8, 6);
    rivet.translate(Math.cos(a) * rivetR, rivetY, Math.sin(a) * rivetR);
    parts.push(rivet);
  }

  return mergeParts(parts);
}

/**
 * Épaulière blindée Blood Bowl hérissée de pointes en fer.
 * Centrée à l'origine, dôme vers +Y et extérieur vers `side * X`.
 */
export function buildSpikedPauldronGeometry(
  side: -1 | 1,
  radius = 0.095,
  spikeLength = 0.075,
  spikeCount = 3,
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Coque blindée bombée (demi-sphère épaisse évasée)
  const dome = new THREE.SphereGeometry(radius, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62);
  dome.scale(1.12, 0.92, 1.18);
  dome.rotateZ(-side * 0.38);
  parts.push(dome);

  // Bordure renforcée
  const rim = new THREE.TorusGeometry(radius * 1.04, radius * 0.16, 8, 20);
  rim.rotateX(Math.PI / 2);
  rim.rotateZ(-side * 0.38);
  rim.translate(side * radius * 0.1, -radius * 0.12, 0);
  parts.push(rim);

  // Pointes de fer sur le dessus/flanc
  for (let i = 0; i < spikeCount; i++) {
    const t = spikeCount === 1 ? 0 : (i / (spikeCount - 1)) * 2 - 1;
    const spike = new THREE.ConeGeometry(radius * 0.22, spikeLength, 7);
    const angleZ = -side * (0.42 + Math.abs(t) * 0.18);
    const angleX = t * 0.55;
    spike.translate(0, spikeLength * 0.45, 0);
    spike.rotateX(angleX);
    spike.rotateZ(angleZ);
    spike.translate(side * radius * 0.35, radius * 0.58, t * radius * 0.52);
    parts.push(spike);
  }

  return mergeParts(parts);
}

/**
 * Ballon de Blood Bowl ovale hérissé de pointes métalliques.
 * Axe long sur Z.
 */
export function buildSpikedBallGeometry(length = 0.16, radius = 0.056): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const ball = new THREE.SphereGeometry(radius, 16, 12);
  ball.scale(1.0, 1.0, length / (radius * 2));
  parts.push(ball);

  // Bande métallique équatoriale + 6 pointes
  const band = new THREE.TorusGeometry(radius * 0.98, 0.008, 6, 16);
  parts.push(band);

  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6;
    const spike = new THREE.ConeGeometry(0.011, 0.032, 6);
    spike.translate(0, 0.016, 0);
    spike.rotateZ(a - Math.PI / 2);
    spike.translate(Math.cos(a) * radius * 0.92, Math.sin(a) * radius * 0.92, 0);
    parts.push(spike);
  }

  return mergeParts(parts);
}

/**
 * Corne ou défense recourbée organique (casque orque, défense de sanglier ou corne d'ogre).
 * Démarre à l'origine, s'étend vers `side * X` puis se recourbe vers +Y et -Z.
 */
export function buildCurvedHornGeometry(
  side: -1 | 1,
  length = 0.13,
  baseRadius = 0.024,
  forwardCurl = 0.035,
): THREE.BufferGeometry {
  const samples: LoftSample[] = [
    { x: 0, y: 0, z: 0, rx: baseRadius, rz: baseRadius },
    { x: side * length * 0.45, y: length * 0.18, z: -forwardCurl * 0.25, rx: baseRadius * 0.78, rz: baseRadius * 0.78 },
    { x: side * length * 0.78, y: length * 0.55, z: -forwardCurl * 0.7, rx: baseRadius * 0.5, rz: baseRadius * 0.5 },
    { x: side * length * 0.84, y: length * 0.95, z: -forwardCurl * 1.1, rx: baseRadius * 0.14, rz: baseRadius * 0.14 },
  ];
  return buildLoftedGeometry(samples, 10, true);
}

/**
 * Plaque ventrale d'Ogre / Orque Noir (gutplate) bombée avec rebord clouté et pointe centrale.
 * Face avant orientée vers -Z.
 */
export function buildOgreGutplateGeometry(radius = 0.135): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const plate = new THREE.SphereGeometry(radius, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.48);
  plate.rotateX(-Math.PI / 2);
  plate.scale(1.12, 0.92, 0.45);
  parts.push(plate);

  const rim = new THREE.TorusGeometry(radius * 0.98, 0.015, 8, 22);
  rim.scale(1.12, 0.92, 1);
  parts.push(rim);

  const boss = new THREE.ConeGeometry(radius * 0.22, 0.055, 8);
  boss.rotateX(-Math.PI / 2);
  boss.translate(0, 0, -radius * 0.46);
  parts.push(boss);

  return mergeParts(parts);
}

/**
 * Coupe / Trophée Blood Bowl (calice à deux anses surmonté d'un ballon miniature).
 */
export function buildTrophyCupGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const cup = new THREE.LatheGeometry([
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.042, 0.0),
    new THREE.Vector2(0.036, 0.022),
    new THREE.Vector2(0.018, 0.045),
    new THREE.Vector2(0.022, 0.075),
    new THREE.Vector2(0.055, 0.115),
    new THREE.Vector2(0.068, 0.175),
    new THREE.Vector2(0.056, 0.175),
    new THREE.Vector2(0.042, 0.12),
    new THREE.Vector2(0.0, 0.11),
  ], 20);
  parts.push(cup);

  for (const side of [-1, 1] as const) {
    const handle = new THREE.TorusGeometry(0.032, 0.008, 6, 14, Math.PI * 1.2);
    handle.rotateZ(side === -1 ? Math.PI * 0.4 : -Math.PI * 0.6);
    handle.translate(side * 0.058, 0.145, 0);
    parts.push(handle);
  }

  const miniBall = new THREE.SphereGeometry(0.032, 12, 10);
  miniBall.scale(0.8, 1.25, 0.8);
  miniBall.translate(0, 0.195, 0);
  parts.push(miniBall);

  return mergeParts(parts);
}

/**
 * Étendard dorsal de Big Boss Orque (mât en fer + traverse cornue + plaque trophée crénelée).
 */
export function buildBossBannerGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const pole = new THREE.CylinderGeometry(0.015, 0.017, 0.44, 10);
  pole.translate(0, 0.22, 0);
  parts.push(pole);

  const crossbar = new THREE.CylinderGeometry(0.014, 0.014, 0.34, 10);
  crossbar.rotateZ(Math.PI / 2);
  crossbar.translate(0, 0.36, 0);
  parts.push(crossbar);

  // Cornes aux extrémités de la traverse
  for (const side of [-1, 1] as const) {
    const horn = buildCurvedHornGeometry(side, 0.10, 0.018, 0.02);
    horn.translate(side * 0.16, 0.36, 0);
    parts.push(horn);
  }

  // Crâne-glyphe central au sommet du mât
  const skull = new THREE.SphereGeometry(0.044, 12, 10);
  skull.scale(0.95, 1.1, 0.85);
  skull.translate(0, 0.455, 0);
  parts.push(skull);

  // Plaque-bannière crénelée suspendue
  const shape = new THREE.Shape();
  shape.moveTo(-0.11, 0.35);
  shape.lineTo(0.11, 0.35);
  shape.lineTo(0.095, 0.16);
  shape.lineTo(0.045, 0.21);
  shape.lineTo(0.0, 0.13);
  shape.lineTo(-0.045, 0.21);
  shape.lineTo(-0.095, 0.16);
  shape.closePath();

  const banner = new THREE.ExtrudeGeometry(shape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 2,
  });
  banner.translate(0, 0, -0.009);
  parts.push(banner);

  return mergeParts(parts);
}
