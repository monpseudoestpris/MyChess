import * as THREE from 'three';
import type { PieceType } from '@rcg/shared';

/**
 * Source unique de la géométrie des pièces : profils de révolution (rayon, hauteur)
 * réutilisés par le rendu 3D (LatheGeometry) et par les silhouettes 2D vectorielles.
 * Unités : 1 = côté d'une case, base à y = 0.
 */
export type RevolvePiece = Exclude<PieceType, 'n'>;

function plinth(s: THREE.Shape): void {
  s.moveTo(0, 0);
  s.lineTo(0.35, 0);
  s.quadraticCurveTo(0.38, 0, 0.38, 0.035);
  s.lineTo(0.38, 0.06);
  s.quadraticCurveTo(0.38, 0.095, 0.33, 0.105);
  s.lineTo(0.31, 0.115);
}

function collar(s: THREE.Shape, y: number, r: number): void {
  s.quadraticCurveTo(r + 0.1, y, r + 0.11, y + 0.04);
  s.quadraticCurveTo(r + 0.11, y + 0.08, r + 0.02, y + 0.09);
}

const BUILDERS: Record<RevolvePiece | 'n-base', (s: THREE.Shape) => void> = {
  p(s) {
    plinth(s);
    s.bezierCurveTo(0.24, 0.16, 0.13, 0.26, 0.105, 0.42);
    collar(s, 0.43, 0.1);
    s.lineTo(0.09, 0.55);
    s.lineTo(0, 0.55);
  },
  r(s) {
    plinth(s);
    s.bezierCurveTo(0.25, 0.16, 0.2, 0.28, 0.19, 0.5);
    s.lineTo(0.19, 0.52);
    s.quadraticCurveTo(0.27, 0.53, 0.29, 0.6);
    s.lineTo(0.29, 0.74);
    s.quadraticCurveTo(0.29, 0.77, 0.26, 0.77);
    s.lineTo(0.24, 0.77);
    s.lineTo(0.24, 0.7);
    s.lineTo(0, 0.7);
  },
  b(s) {
    plinth(s);
    s.bezierCurveTo(0.24, 0.16, 0.13, 0.27, 0.105, 0.46);
    collar(s, 0.47, 0.1);
    s.lineTo(0.1, 0.59);
    s.bezierCurveTo(0.2, 0.62, 0.25, 0.76, 0.15, 0.9);
    s.quadraticCurveTo(0.1, 0.97, 0, 1.0);
  },
  q(s) {
    plinth(s);
    s.bezierCurveTo(0.25, 0.16, 0.13, 0.28, 0.115, 0.52);
    collar(s, 0.53, 0.11);
    s.lineTo(0.11, 0.66);
    s.bezierCurveTo(0.2, 0.72, 0.31, 0.84, 0.31, 1.0);
    s.lineTo(0.31, 1.02);
    s.quadraticCurveTo(0.31, 1.03, 0.28, 1.03);
    s.lineTo(0.23, 1.03);
    s.quadraticCurveTo(0.16, 0.99, 0, 0.98);
  },
  k(s) {
    plinth(s);
    s.bezierCurveTo(0.25, 0.16, 0.13, 0.28, 0.115, 0.52);
    collar(s, 0.53, 0.11);
    s.lineTo(0.11, 0.66);
    s.bezierCurveTo(0.19, 0.72, 0.29, 0.84, 0.29, 0.98);
    s.lineTo(0.29, 1.0);
    s.quadraticCurveTo(0.29, 1.02, 0.25, 1.02);
    s.lineTo(0.2, 1.02);
    s.lineTo(0, 1.0);
  },
  'n-base'(s) {
    plinth(s);
    s.bezierCurveTo(0.28, 0.14, 0.24, 0.2, 0.23, 0.24);
    s.lineTo(0, 0.24);
  },
};

export type ProfileKey = RevolvePiece | 'n-base';

/** Points (rayon, hauteur) du profil, du bas vers le haut, pour LatheGeometry. */
export function profilePoints(key: ProfileKey, divisions = 14): THREE.Vector2[] {
  const s = new THREE.Shape();
  BUILDERS[key](s);
  return s.getPoints(divisions);
}

/** Rayon du profil de révolution à la hauteur y (interpolation linéaire entre points). */
export function radiusAt(key: ProfileKey, y: number): number {
  const pts = profilePoints(key, 24);
  let best = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1] as THREE.Vector2;
    const b = pts[i] as THREE.Vector2;
    if ((y >= a.y && y <= b.y) || (y >= b.y && y <= a.y)) {
      const t = b.y === a.y ? 0 : (y - a.y) / (b.y - a.y);
      best = Math.max(best, a.x + (b.x - a.x) * t);
    }
  }
  return best;
}

/** Silhouette de tête de cheval (profil, museau vers -x), base à y = 0. */
export function knightHeadShape(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0.22, 0);
  s.bezierCurveTo(0.25, 0.2, 0.28, 0.45, 0.17, 0.63); // dos / crinière
  s.lineTo(0.15, 0.84); // oreille arrière
  s.lineTo(0.07, 0.7); // oreille avant
  s.bezierCurveTo(0.0, 0.69, -0.08, 0.67, -0.12, 0.6); // front
  s.bezierCurveTo(-0.2, 0.52, -0.3, 0.42, -0.36, 0.34); // chanfrein
  s.lineTo(-0.38, 0.26); // museau
  s.bezierCurveTo(-0.38, 0.2, -0.32, 0.18, -0.28, 0.2);
  s.bezierCurveTo(-0.2, 0.22, -0.14, 0.2, -0.1, 0.28); // bouche
  s.bezierCurveTo(-0.04, 0.3, -0.02, 0.2, -0.1, 0.12); // ganache
  s.bezierCurveTo(-0.2, 0.05, -0.24, 0.02, -0.22, 0); // poitrail
  s.lineTo(0.22, 0);
  return s;
}

// ---------------------------------------------------------------------------
// Silhouettes 2D (viewBox 0..1) dérivées des mêmes profils
// ---------------------------------------------------------------------------
export interface Sprite2dParts {
  paths: string[];
  circles: Array<{ cx: number; cy: number; r: number }>;
  lines: Array<{ x1: number; y1: number; x2: number; y2: number; w: number }>;
}

const SX = 0.95;
const SY = 0.68;
const Y0 = 0.95;
const fx = (r: number) => 0.5 + r * SX;
const fy = (h: number) => Y0 - h * SY;
const n2 = (v: number) => v.toFixed(3);

function revolvePath(key: ProfileKey): string {
  const pts = profilePoints(key, 8);
  const right = pts.map((p) => `${n2(fx(p.x))} ${n2(fy(p.y))}`);
  const left = [...pts].reverse().map((p) => `${n2(fx(-p.x))} ${n2(fy(p.y))}`);
  return `M${right.join(' L')} L${left.join(' L')} Z`;
}

function rect(x: number, y: number, w: number, h: number): string {
  return `M${n2(x)} ${n2(y)} h${n2(w)} v${n2(h)} h${n2(-w)} Z`;
}

export function sprite2dParts(type: PieceType): Sprite2dParts {
  const out: Sprite2dParts = { paths: [], circles: [], lines: [] };
  if (type === 'n') {
    out.paths.push(revolvePath('n-base'));
    const head = knightHeadShape().getPoints(10);
    const d = head.map((p) => `${n2(0.54 + p.x * 0.9)} ${n2(fy(p.y + 0.2))}`);
    out.paths.push(`M${d.join(' L')} Z`);
    out.circles.push({ cx: 0.54 - 0.12 * 0.9, cy: fy(0.2 + 0.5), r: 0.018 });
    return out;
  }
  out.paths.push(revolvePath(type));
  if (type === 'p') out.circles.push({ cx: 0.5, cy: fy(0.65), r: 0.15 * SX });
  if (type === 'r') {
    const top = 0.77, w = 0.075, h = 0.1 * SY;
    for (const dx of [-0.2, -0.065, 0.065, 0.2]) out.paths.push(rect(0.5 + dx - w / 2, fy(top) - h, w, h + 0.004));
  }
  if (type === 'b') {
    out.circles.push({ cx: 0.5, cy: fy(1.04), r: 0.045 });
    out.lines.push({ x1: 0.47, y1: fy(0.78), x2: 0.58, y2: fy(0.95), w: 0.022 });
  }
  if (type === 'q') {
    for (let i = 0; i < 5; i++) {
      const dx = (i - 2) * 0.1;
      out.circles.push({ cx: 0.5 + dx, cy: fy(1.1) + Math.abs(i - 2) * 0.012, r: 0.03 });
    }
    out.paths.push(rect(0.5 - 0.235, fy(1.03) - 0.02, 0.47, 0.025));
  }
  if (type === 'k') {
    out.paths.push(rect(0.5 - 0.0375, fy(1.32), 0.075, 0.3 * SY));
    out.paths.push(rect(0.5 - 0.105, fy(1.24), 0.21, 0.07 * SY));
  }
  return out;
}
