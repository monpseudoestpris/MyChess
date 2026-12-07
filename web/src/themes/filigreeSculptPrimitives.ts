import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type RadiusProfileFn = (t: number) => number;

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
 * Noyau interne lisse (tourné en révolution) légèrement en retrait par rapport au filigrane,
 * destiné à recevoir la patine oxydée sombre pour faire ressortir les nervures métalliques.
 */
export function buildFiligreeCoreGeometry(
  profileFn: RadiusProfileFn,
  yMin: number,
  yMax: number,
  inset = 0.022,
  steps = 24,
  radialSegs = 32,
): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [new THREE.Vector2(0, yMin)];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = THREE.MathUtils.lerp(yMin, yMax, t);
    const r = Math.max(0.015, profileFn(t) - inset);
    pts.push(new THREE.Vector2(r, y));
  }
  pts.push(new THREE.Vector2(0, yMax));
  const geom = new THREE.LatheGeometry(pts, radialSegs);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Treillis filigrane hélicoïdal croisé (nervures en losanges / ogives gothiques)
 * épousant exactement la courbe de profil `profileFn(t)` entre `yMin` et `yMax`.
 */
export function buildHelicalLatticeGeometry(
  profileFn: RadiusProfileFn,
  yMin: number,
  yMax: number,
  strands = 6,
  turns = 0.48,
  tubeRadius = 0.016,
  steps = 18,
  addRings = true,
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  for (const dir of [-1, 1] as const) {
    for (let s = 0; s < strands; s++) {
      const baseAngle = (s * Math.PI * 2) / strands;
      const curvePts: THREE.Vector3[] = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const y = THREE.MathUtils.lerp(yMin, yMax, t);
        const r = profileFn(t);
        const theta = baseAngle + dir * turns * Math.PI * 2 * t;
        curvePts.push(new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r));
      }
      const curve = new THREE.CatmullRomCurve3(curvePts);
      parts.push(new THREE.TubeGeometry(curve, steps * 2, tubeRadius, 7, false));
    }
  }

  if (addRings) {
    const bottomRing = new THREE.TorusGeometry(profileFn(0), tubeRadius * 1.25, 8, 36);
    bottomRing.rotateX(Math.PI / 2);
    bottomRing.translate(0, yMin + tubeRadius * 0.9, 0);
    parts.push(bottomRing);

    const topRing = new THREE.TorusGeometry(profileFn(1), tubeRadius * 1.1, 8, 32);
    topRing.rotateX(Math.PI / 2);
    topRing.translate(0, yMax, 0);
    parts.push(topRing);
  }

  return mergeParts(parts);
}

/**
 * Nervures verticales gothiques (lancettes) suivant le profil `profileFn(t)`.
 */
export function buildVerticalRibsGeometry(
  profileFn: RadiusProfileFn,
  yMin: number,
  yMax: number,
  ribs = 6,
  tubeRadius = 0.015,
  steps = 16,
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < ribs; i++) {
    const theta = (i * Math.PI * 2) / ribs;
    const pts: THREE.Vector3[] = [];
    for (let j = 0; j <= steps; j++) {
      const t = j / steps;
      const y = THREE.MathUtils.lerp(yMin, yMax, t);
      const r = profileFn(t);
      pts.push(new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r));
    }
    parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), steps, tubeRadius, 7, false));
  }
  return mergeParts(parts);
}

/**
 * Couronne gothique / elfique en calice ajouré : arceaux ogivaux évasés terminés par des pointes acérées.
 * Origine à y = 0, s'élève jusqu'à y ≈ height + tipHeight.
 */
export function buildGothicCrownGeometry(
  baseR: number,
  topR: number,
  height: number,
  points = 6,
  tubeRadius = 0.015,
  tipHeight = 0.07,
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Anneau inférieur de sertissage
  const baseRing = new THREE.TorusGeometry(baseR, tubeRadius * 1.15, 8, 32);
  baseRing.rotateX(Math.PI / 2);
  parts.push(baseRing);

  const stepAngle = (Math.PI * 2) / points;
  for (let i = 0; i < points; i++) {
    const a0 = i * stepAngle;
    const aMid = a0 + stepAngle * 0.5;
    const a1 = (i + 1) * stepAngle;

    // Arceau ogival reliant la base aux pointes adjacentes
    const leftArch = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(aMid) * baseR, 0, Math.sin(aMid) * baseR),
      new THREE.Vector3(Math.cos(a0 + stepAngle * 0.25) * ((baseR + topR) * 0.54), height * 0.52, Math.sin(a0 + stepAngle * 0.25) * ((baseR + topR) * 0.54)),
      new THREE.Vector3(Math.cos(a0) * topR, height, Math.sin(a0) * topR),
    ]);
    parts.push(new THREE.TubeGeometry(leftArch, 12, tubeRadius, 7, false));

    const rightArch = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(aMid) * baseR, 0, Math.sin(aMid) * baseR),
      new THREE.Vector3(Math.cos(a1 - stepAngle * 0.25) * ((baseR + topR) * 0.54), height * 0.52, Math.sin(a1 - stepAngle * 0.25) * ((baseR + topR) * 0.54)),
      new THREE.Vector3(Math.cos(a1) * topR, height, Math.sin(a1) * topR),
    ]);
    parts.push(new THREE.TubeGeometry(rightArch, 12, tubeRadius, 7, false));

    // Nervure centrale montante vers la pointe
    const spine = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a0) * baseR, 0, Math.sin(a0) * baseR),
      new THREE.Vector3(Math.cos(a0) * (topR * 0.94), height * 0.58, Math.sin(a0) * (topR * 0.94)),
      new THREE.Vector3(Math.cos(a0) * topR, height, Math.sin(a0) * topR),
    ]);
    parts.push(new THREE.TubeGeometry(spine, 10, tubeRadius * 0.92, 6, false));

    // Pointe acérée (fleuron)
    const tip = new THREE.ConeGeometry(tubeRadius * 1.45, tipHeight, 6);
    tip.translate(0, tipHeight * 0.45, 0);
    // Légère inclinaison vers l'extérieur
    const dirX = Math.cos(a0);
    const dirZ = Math.sin(a0);
    tip.rotateZ(-dirX * 0.16);
    tip.rotateX(dirZ * 0.16);
    tip.translate(dirX * topR, height, dirZ * topR);
    parts.push(tip);
  }

  return mergeParts(parts);
}

/**
 * Bandes métalliques spiralées massives enroulées autour de la base du Roi (fidèle au Roi de référence).
 */
export function buildSpiralBaseBandsGeometry(
  baseR = 0.285,
  topR = 0.16,
  height = 0.34,
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  for (let band = 0; band < 3; band++) {
    const startAngle = (band * Math.PI * 2) / 3;
    const pts: THREE.Vector3[] = [];
    const steps = 22;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = t * height;
      const r = THREE.MathUtils.lerp(baseR, topR, Math.pow(t, 0.85)) + Math.sin(t * Math.PI) * 0.025;
      const theta = startAngle + t * Math.PI * 1.65;
      pts.push(new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    parts.push(new THREE.TubeGeometry(curve, 28, 0.028, 8, false));
  }

  // Socle plat forgé en anneau épais
  const baseRing = new THREE.TorusGeometry(baseR, 0.024, 8, 40);
  baseRing.rotateX(Math.PI / 2);
  baseRing.translate(0, 0.022, 0);
  parts.push(baseRing);

  return mergeParts(parts);
}

/**
 * Capuche / heaume elfique effilé vers l'arrière pour le Pion filigrane.
 * Avant orienté vers -Z, pointe effilée vers +Z/+Y.
 */
export function buildElvishHoodGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  // Profil dans XY (avant vers -X, pointe vers +X/+Y) -> pivoté ensuite vers -Z
  shape.moveTo(-0.07, -0.05);
  shape.quadraticCurveTo(-0.145, 0.05, -0.115, 0.19);
  shape.quadraticCurveTo(-0.04, 0.30, 0.145, 0.335);
  shape.quadraticCurveTo(0.085, 0.22, 0.115, 0.10);
  shape.quadraticCurveTo(0.125, 0.0, 0.055, -0.055);
  shape.quadraticCurveTo(0.01, -0.02, -0.07, -0.05);

  const hood = new THREE.ExtrudeGeometry(shape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.048,
    bevelSize: 0.036,
    bevelSegments: 5,
    curveSegments: 20,
  });
  hood.translate(0, 0, -0.07);
  hood.rotateY(-Math.PI / 2);
  hood.computeVertexNormals();
  return hood;
}

/**
 * Construit le Cavalier Filigrane Elfique : noyau interne oxydé + lames de crinière courbes & chanfrein forgé.
 * Orienté museau vers -Z, base à y = 0.
 */
export function buildFiligreeKnightParts(): { core: THREE.BufferGeometry; ribs: THREE.BufferGeometry } {
  // 1. Silhouette extrudée élancée du destrier (profil XY -> pivoté vers -Z)
  const s = new THREE.Shape();
  s.moveTo(-0.16, 0.0);
  s.lineTo(0.18, 0.0);
  s.quadraticCurveTo(0.20, 0.24, 0.24, 0.44);
  s.quadraticCurveTo(0.28, 0.64, 0.14, 0.80);
  s.lineTo(0.04, 0.94); // oreille arrière
  s.lineTo(-0.02, 0.84);
  s.lineTo(-0.08, 0.95); // oreille avant
  s.lineTo(-0.14, 0.80);
  s.quadraticCurveTo(-0.22, 0.72, -0.27, 0.56); // chanfrein
  s.quadraticCurveTo(-0.29, 0.50, -0.22, 0.47); // museau
  s.quadraticCurveTo(-0.14, 0.49, -0.09, 0.56); // gorge
  s.quadraticCurveTo(-0.16, 0.34, -0.16, 0.0);

  const core = new THREE.ExtrudeGeometry(s, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.032,
    bevelSegments: 5,
    curveSegments: 20,
  });
  core.translate(0, 0, -0.07);
  core.rotateY(-Math.PI / 2);
  core.computeVertexNormals();

  // 2. Nervures métalliques : crinière en 5 lames courbes parallèles + arceaux de bride sur les flancs
  const ribParts: THREE.BufferGeometry[] = [];

  // Anneau de base forgé
  const baseRing = new THREE.TorusGeometry(0.19, 0.02, 8, 32);
  baseRing.rotateX(Math.PI / 2);
  baseRing.translate(0, 0.02, 0.01);
  ribParts.push(baseRing);

  // Lames courbes de crinière & encolure sur les deux flancs
  for (const side of [-1, 1] as const) {
    for (let k = 0; k < 4; k++) {
      const zShift = k * 0.052;
      const xOff = side * (0.095 + (3 - k) * 0.008);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(xOff * 0.85, 0.04 + k * 0.06, -0.04 + zShift),
        new THREE.Vector3(xOff * 1.08, 0.30 + k * 0.04, 0.04 + zShift),
        new THREE.Vector3(xOff * 1.02, 0.58 + k * 0.02, 0.08 + zShift * 0.85),
        new THREE.Vector3(xOff * 0.65, 0.82 - k * 0.03, -0.02 + zShift * 0.55),
      ]);
      ribParts.push(new THREE.TubeGeometry(curve, 18, 0.015, 7, false));
    }

    // Filigrane de chanfrein / joue encadrant l'œil
    const cheek = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.075, 0.82, -0.10),
      new THREE.Vector3(side * 0.115, 0.68, -0.14),
      new THREE.Vector3(side * 0.08, 0.52, -0.24),
      new THREE.Vector3(side * 0.095, 0.55, -0.10),
    ]);
    ribParts.push(new THREE.TubeGeometry(cheek, 16, 0.014, 7, false));
  }

  // Arête dorsale de crinière centrale
  const dorsal = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.86, 0.04),
    new THREE.Vector3(0, 0.68, 0.22),
    new THREE.Vector3(0, 0.44, 0.26),
    new THREE.Vector3(0, 0.18, 0.21),
  ]);
  ribParts.push(new THREE.TubeGeometry(dorsal, 18, 0.02, 8, false));

  return { core, ribs: mergeParts(ribParts) };
}
