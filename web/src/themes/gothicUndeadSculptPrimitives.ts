import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildLoftedGeometry } from './greekSculptPrimitives';

/** Hauteur de l'anneau métallique de base (or pour les Blancs, bronze sombre pour les Noirs). */
export const GOTHIC_BASE_RING_TOP_Y = 0.115;

/** Hauteur du collet sculpté au-dessus de l'anneau métallique. */
export const GOTHIC_PLINTH_TOP_Y = 0.205;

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
 * Anneau de socle métallique biseauté (doré pour le Royaume d'Ivoire, bronze sombre pour les Morts-Vivants).
 * Ancré à y = 0, sommet à y = GOTHIC_BASE_RING_TOP_Y.
 */
export function buildMetallicBaseRingGeometry(): THREE.BufferGeometry {
  return new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.355, 0.0),
      new THREE.Vector2(0.372, 0.022),
      new THREE.Vector2(0.368, 0.072),
      new THREE.Vector2(0.352, 0.098),
      new THREE.Vector2(0.332, GOTHIC_BASE_RING_TOP_Y),
      new THREE.Vector2(0.0, GOTHIC_BASE_RING_TOP_Y),
    ],
    36,
  );
}

/**
 * Collet de socle baroque mouluré (camp Blanc), posé sur l'anneau doré.
 */
export function buildRoyalPlinthCollarGeometry(): THREE.BufferGeometry {
  return new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, GOTHIC_BASE_RING_TOP_Y - 0.005),
      new THREE.Vector2(0.334, GOTHIC_BASE_RING_TOP_Y - 0.005),
      new THREE.Vector2(0.342, GOTHIC_BASE_RING_TOP_Y + 0.026),
      new THREE.Vector2(0.312, GOTHIC_BASE_RING_TOP_Y + 0.056),
      new THREE.Vector2(0.285, GOTHIC_PLINTH_TOP_Y),
      new THREE.Vector2(0.0, GOTHIC_PLINTH_TOP_Y),
    ],
    32,
  );
}

/**
 * Collet de socle nécropole nervuré (camp Noir), posé sur l'anneau bronze sombre.
 */
export function buildUndeadPlinthCollarGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, GOTHIC_BASE_RING_TOP_Y - 0.005),
        new THREE.Vector2(0.330, GOTHIC_BASE_RING_TOP_Y - 0.005),
        new THREE.Vector2(0.336, GOTHIC_BASE_RING_TOP_Y + 0.025),
        new THREE.Vector2(0.305, GOTHIC_BASE_RING_TOP_Y + 0.058),
        new THREE.Vector2(0.278, GOTHIC_PLINTH_TOP_Y),
        new THREE.Vector2(0.0, GOTHIC_PLINTH_TOP_Y),
      ],
      28,
    ),
  );
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const stud = new THREE.BoxGeometry(0.032, 0.055, 0.038);
    stud.rotateY(-a);
    stud.translate(Math.cos(a) * 0.302, GOTHIC_BASE_RING_TOP_Y + 0.04, Math.sin(a) * 0.302);
    parts.push(stud);
  }
  return mergeParts(parts, () => new THREE.CylinderGeometry(0.28, 0.33, 0.09, 24));
}

/**
 * Corps de Pion Blanc baroque : fût galbé orné de 8 nervures d'acanthe sculptées et collerette fine.
 * Base locale à y = 0, sommet du col à y = 0.56.
 */
export function buildRoyalPawnBodyGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.265, 0.0),
        new THREE.Vector2(0.278, 0.055),
        new THREE.Vector2(0.245, 0.14),
        new THREE.Vector2(0.215, 0.25),
        new THREE.Vector2(0.165, 0.37),
        new THREE.Vector2(0.118, 0.45),
        new THREE.Vector2(0.148, 0.485),
        new THREE.Vector2(0.105, 0.52),
        new THREE.Vector2(0.095, 0.56),
        new THREE.Vector2(0.0, 0.56),
      ],
      32,
    ),
  );

  // 8 volutes/nervures baroques sculptées en relief autour du corps
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rib = new THREE.CylinderGeometry(0.022, 0.034, 0.33, 8);
    rib.rotateZ(0.24);
    rib.rotateY(-a);
    rib.translate(Math.cos(a) * 0.205, 0.21, Math.sin(a) * 0.205);
    parts.push(rib);
  }

  return mergeParts(parts, () => new THREE.CylinderGeometry(0.12, 0.26, 0.56, 20));
}

/**
 * Corps de Pion Noir mort-vivant : silhouette renflée scarifiée de côtes/griffures osseuses diagonales.
 * Base locale à y = 0, sommet du col à y = 0.56.
 */
export function buildUndeadPawnBodyGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.262, 0.0),
        new THREE.Vector2(0.272, 0.06),
        new THREE.Vector2(0.258, 0.17),
        new THREE.Vector2(0.236, 0.29),
        new THREE.Vector2(0.188, 0.39),
        new THREE.Vector2(0.126, 0.465),
        new THREE.Vector2(0.152, 0.495),
        new THREE.Vector2(0.112, 0.53),
        new THREE.Vector2(0.098, 0.56),
        new THREE.Vector2(0.0, 0.56),
      ],
      28,
    ),
  );

  // Côtes / griffures osseuses diagonales en relief sur le flanc du pion
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    for (let k = 0; k < 3; k++) {
      const rib = new THREE.BoxGeometry(0.024, 0.105, 0.032);
      rib.rotateX(0.55);
      rib.rotateY(-a + k * 0.12);
      rib.translate(
        Math.cos(a) * (0.238 - k * 0.018),
        0.13 + k * 0.095,
        Math.sin(a) * (0.238 - k * 0.018),
      );
      parts.push(rib);
    }
  }

  return mergeParts(parts, () => new THREE.CylinderGeometry(0.12, 0.26, 0.56, 20));
}

/**
 * Tour médiévale royale (camp Blanc) : fût cylindrique ouvragé, bagues moulurées et 6 créneaux nets.
 * Base locale à y = 0, sommet à y = 0.94.
 */
export function buildRoyalCastleTowerGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.245, 0.0),
        new THREE.Vector2(0.228, 0.08),
        new THREE.Vector2(0.205, 0.24),
        new THREE.Vector2(0.214, 0.27),
        new THREE.Vector2(0.194, 0.30),
        new THREE.Vector2(0.184, 0.64),
        new THREE.Vector2(0.228, 0.72),
        new THREE.Vector2(0.236, 0.80),
        new THREE.Vector2(0.190, 0.80),
        new THREE.Vector2(0.190, 0.74),
        new THREE.Vector2(0.0, 0.74),
      ],
      32,
    ),
  );

  // 8 contreforts / pilastres sculptés sur le fût
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const pilaster = new THREE.BoxGeometry(0.034, 0.56, 0.036);
    pilaster.rotateY(-a);
    pilaster.translate(Math.cos(a) * 0.196, 0.36, Math.sin(a) * 0.196);
    parts.push(pilaster);
  }

  // 6 créneaux nets
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const merlon = new THREE.BoxGeometry(0.115, 0.14, 0.072);
    merlon.rotateY(-a + Math.PI / 2);
    merlon.translate(Math.cos(a) * 0.202, 0.87, Math.sin(a) * 0.202);
    parts.push(merlon);
  }

  return mergeParts(parts, () => new THREE.CylinderGeometry(0.22, 0.24, 0.94, 24));
}

/**
 * Tour en ruine nécropole (camp Noir) : donjon massif texturé de reliefs osseux & créneaux usés.
 * Base locale à y = 0, sommet à y = 0.94.
 */
export function buildRuinedUndeadTowerGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.255, 0.0),
        new THREE.Vector2(0.240, 0.12),
        new THREE.Vector2(0.220, 0.38),
        new THREE.Vector2(0.206, 0.64),
        new THREE.Vector2(0.242, 0.72),
        new THREE.Vector2(0.248, 0.80),
        new THREE.Vector2(0.192, 0.80),
        new THREE.Vector2(0.192, 0.74),
        new THREE.Vector2(0.0, 0.74),
      ],
      28,
    ),
  );

  // Contreforts irréguliers & médaillons sculptés sur la maçonnerie
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const buttress = new THREE.BoxGeometry(0.044, 0.58 + (i % 2) * 0.06, 0.048);
    buttress.rotateY(-a);
    buttress.translate(Math.cos(a) * 0.215, 0.34, Math.sin(a) * 0.215);
    parts.push(buttress);
  }

  // 6 créneaux légèrement ébréchés / asymétriques
  const heights = [0.145, 0.125, 0.14, 0.115, 0.145, 0.13];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const h = heights[i]!;
    const merlon = new THREE.BoxGeometry(0.112, h, 0.076);
    merlon.rotateY(-a + Math.PI / 2);
    merlon.translate(Math.cos(a) * 0.210, 0.80 + h * 0.5, Math.sin(a) * 0.210);
    parts.push(merlon);
  }

  return mergeParts(parts, () => new THREE.CylinderGeometry(0.22, 0.25, 0.94, 20));
}

/**
 * Couronne royale fleurdelisée (Dame & Roi Blancs).
 * Base locale à y = 0, hauteur totale ≈ height.
 */
export function buildRoyalFleurCrownGeometry(
  radius = 0.125,
  height = 0.26,
  points = 6,
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const bandH = height * 0.26;
  parts.push(new THREE.CylinderGeometry(radius * 1.04, radius * 0.96, bandH, 24));

  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2;
    const isCardinal = i % 2 === 0;
    const spireH = isCardinal ? height * 0.78 : height * 0.58;
    const spire = new THREE.ConeGeometry(radius * 0.22, spireH, 6);
    spire.rotateZ(-0.14);
    spire.rotateY(-a);
    spire.translate(
      Math.cos(a) * (radius * 1.06),
      bandH * 0.4 + spireH * 0.5,
      Math.sin(a) * (radius * 1.06),
    );
    parts.push(spire);

    // Perle / fleuron au sommet de chaque pointe
    const finial = new THREE.SphereGeometry(isCardinal ? 0.024 : 0.017, 8, 8);
    finial.translate(
      Math.cos(a) * (radius * 1.15),
      bandH * 0.4 + spireH + 0.01,
      Math.sin(a) * (radius * 1.15),
    );
    parts.push(finial);
  }

  return mergeParts(parts, () => new THREE.CylinderGeometry(radius * 1.1, radius, height, 18));
}

/**
 * Couronne d'épines / pointes déchiquetées de Liche (Dame & Roi Noirs).
 * Base locale à y = 0, hauteur totale ≈ height.
 */
export function buildLichJaggedCrownGeometry(
  radius = 0.128,
  height = 0.29,
  points = 7,
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const bandH = height * 0.22;
  parts.push(new THREE.CylinderGeometry(radius * 1.05, radius * 0.96, bandH, 18));

  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2;
    // Pointes plus hautes à l'avant (-Z) et sur les côtés, style couronne de Roi Liche
    const frontFactor = 0.5 + 0.5 * Math.max(0, -Math.sin(a));
    const spireH = height * (0.58 + 0.34 * frontFactor + (i % 2 === 0 ? 0.10 : -0.05));
    const spire = new THREE.ConeGeometry(radius * 0.20, spireH, 4);
    spire.rotateZ(-0.20);
    spire.rotateY(-a);
    spire.translate(
      Math.cos(a) * (radius * 1.08),
      bandH * 0.35 + spireH * 0.5,
      Math.sin(a) * (radius * 1.08),
    );
    parts.push(spire);
  }

  return mergeParts(parts, () => new THREE.CylinderGeometry(radius * 1.1, radius, height, 16));
}

/**
 * Mitre épiscopale gothique haute (Fous Blanc & Noir).
 * Base locale à y = 0, hauteur totale = height.
 */
export function buildGothicMitreGeometry(width = 0.135, height = 0.32): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Bandeau inférieur
  parts.push(new THREE.CylinderGeometry(width * 0.92, width * 0.96, height * 0.16, 18));

  // Dôme ogival avant et arrière légèrement pincé
  const dome = buildLoftedGeometry(
    [
      { x: 0, y: height * 0.12, z: 0, rx: width * 0.94, rz: width * 0.88 },
      { x: 0, y: height * 0.42, z: 0, rx: width * 0.98, rz: width * 0.78 },
      { x: 0, y: height * 0.72, z: 0, rx: width * 0.62, rz: width * 0.48 },
      { x: 0, y: height * 0.96, z: 0, rx: width * 0.16, rz: width * 0.14 },
      { x: 0, y: height, z: 0, rx: 0.015, rz: 0.015 },
    ],
    18,
    true,
  );
  parts.push(dome);

  // Orfroi / arête centrale verticale à l'avant (-Z)
  const ridge = new THREE.BoxGeometry(0.024, height * 0.78, 0.036);
  ridge.translate(0, height * 0.52, -width * 0.64);
  parts.push(ridge);

  return mergeParts(parts, () => new THREE.ConeGeometry(width, height, 16));
}

/**
 * Buste de destrier cuirassé royal (Cavalier Blanc), orienté vers -Z.
 * Base locale à y = 0, sommet à y ≈ 0.96.
 */
export function buildRoyalHorseBustGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Encolure galbée et tête fière vers -Z
  const neckAndHead = buildLoftedGeometry(
    [
      { x: 0, y: 0.0, z: 0.02, rx: 0.21, rz: 0.22 },
      { x: 0, y: 0.20, z: 0.01, rx: 0.17, rz: 0.19 },
      { x: 0, y: 0.42, z: 0.03, rx: 0.135, rz: 0.165 },
      { x: 0, y: 0.62, z: 0.02, rx: 0.115, rz: 0.15 },
      { x: 0, y: 0.76, z: -0.04, rx: 0.095, rz: 0.145 },
      { x: 0, y: 0.85, z: -0.02, rx: 0.072, rz: 0.09 },
    ],
    16,
    true,
  );
  parts.push(neckAndHead);

  // Museau noble incliné vers l'avant-bas (-Z)
  const snout = buildLoftedGeometry(
    [
      { x: 0, y: 0.74, z: -0.07, rx: 0.088, rz: 0.085 },
      { x: 0, y: 0.68, z: -0.17, rx: 0.068, rz: 0.065 },
      { x: 0, y: 0.60, z: -0.25, rx: 0.052, rz: 0.052 },
    ],
    12,
    true,
  );
  parts.push(snout);

  // Oreilles dressées
  for (const sx of [-1, 1]) {
    const ear = new THREE.ConeGeometry(0.028, 0.11, 6);
    ear.rotateX(-0.18);
    ear.rotateZ(sx * -0.18);
    ear.translate(sx * 0.056, 0.90, -0.01);
    parts.push(ear);
  }

  // Crinière sculptée en mèches étagées le long de l'arrière (+Z)
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const lock = new THREE.BoxGeometry(0.09 - t * 0.02, 0.13, 0.08);
    lock.rotateX(0.32);
    lock.translate(0, 0.18 + t * 0.62, 0.155 - t * 0.04);
    parts.push(lock);
  }

  // Plastron ouvragé sur le poitrail (-Z)
  const chestPlate = new THREE.CylinderGeometry(0.14, 0.18, 0.24, 14, 1, false, -Math.PI * 0.45, Math.PI * 0.9);
  chestPlate.rotateY(Math.PI);
  chestPlate.translate(0, 0.16, -0.04);
  parts.push(chestPlate);

  return mergeParts(parts, () => new THREE.CylinderGeometry(0.12, 0.21, 0.92, 16));
}

/**
 * Buste de destrier squelettique / revenant couronné (Cavalier Noir), orienté vers -Z.
 * Silhouette haute, décharnée et couronnée d'épines fidèle au cavalier vert mort-vivant.
 * Base locale à y = 0, sommet à y ≈ 0.98.
 */
export function buildUndeadSteedBustGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Fût vertical décharné & encolure osseuse
  const column = buildLoftedGeometry(
    [
      { x: 0, y: 0.0, z: 0.01, rx: 0.19, rz: 0.20 },
      { x: 0, y: 0.24, z: 0.01, rx: 0.14, rz: 0.155 },
      { x: 0, y: 0.50, z: 0.0, rx: 0.115, rz: 0.135 },
      { x: 0, y: 0.72, z: -0.02, rx: 0.10, rz: 0.12 },
      { x: 0, y: 0.84, z: -0.01, rx: 0.085, rz: 0.095 },
    ],
    14,
    true,
  );
  parts.push(column);

  // Crâne décharné pointant vers -Z
  const skull = buildLoftedGeometry(
    [
      { x: 0, y: 0.72, z: -0.05, rx: 0.082, rz: 0.085 },
      { x: 0, y: 0.64, z: -0.15, rx: 0.062, rz: 0.064 },
      { x: 0, y: 0.55, z: -0.22, rx: 0.044, rz: 0.048 },
    ],
    10,
    true,
  );
  parts.push(skull);

  // Épines / crinière osseuse dorsale (+Z)
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const spine = new THREE.ConeGeometry(0.028, 0.14, 5);
    spine.rotateX(0.95);
    spine.translate(0, 0.18 + t * 0.58, 0.145 - t * 0.02);
    parts.push(spine);
  }

  // Couronne d'épines / cornes au sommet (signature du cavalier vert photo 1)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const horn = new THREE.ConeGeometry(0.024, 0.16 + (i % 2) * 0.04, 5);
    horn.rotateZ(-0.25);
    horn.rotateY(-a);
    horn.translate(Math.cos(a) * 0.085, 0.90, Math.sin(a) * 0.085);
    parts.push(horn);
  }

  return mergeParts(parts, () => new THREE.CylinderGeometry(0.11, 0.19, 0.96, 16));
}
