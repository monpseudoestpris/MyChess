import * as THREE from 'three';
import type { SurfaceMaterialSpec } from '@rcg/shared';

/** Petit PRNG déterministe pour des textures reproductibles. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 2 ** 32; };
}

function paint(spec: SurfaceMaterialSpec, seed: number): HTMLCanvasElement {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const rand = rng(seed);
  g.fillStyle = spec.base;
  g.fillRect(0, 0, size, size);
  const accent = spec.accent ?? spec.base;
  g.strokeStyle = accent;
  switch (spec.kind) {
    case 'wood':
      for (let i = 0; i < 70; i++) {
        g.globalAlpha = 0.08 + rand() * 0.18;
        g.lineWidth = 0.5 + rand() * 2.5;
        const y = rand() * size;
        g.beginPath();
        g.moveTo(0, y);
        g.bezierCurveTo(size * 0.3, y + (rand() - 0.5) * 14, size * 0.7, y + (rand() - 0.5) * 14, size, y + (rand() - 0.5) * 8);
        g.stroke();
      }
      break;
    case 'marble':
      for (let i = 0; i < 9; i++) {
        g.globalAlpha = 0.1 + rand() * 0.25;
        g.lineWidth = 0.4 + rand() * 1.6;
        g.beginPath();
        let x = rand() * size, y = 0;
        g.moveTo(x, y);
        while (y < size) { x += (rand() - 0.5) * 40; y += 12 + rand() * 18; g.lineTo(x, y); }
        g.stroke();
      }
      break;
    case 'slate':
      for (let i = 0; i < 1400; i++) {
        g.globalAlpha = 0.05 + rand() * 0.1;
        g.fillStyle = rand() > 0.5 ? accent : '#ffffff';
        g.fillRect(rand() * size, rand() * size, 1 + rand() * 2, 1 + rand() * 2);
      }
      break;
    case 'metal':
      for (let i = 0; i < 80; i++) {
        g.globalAlpha = 0.05 + rand() * 0.12;
        g.lineWidth = 0.5;
        const y = rand() * size;
        g.beginPath(); g.moveTo(0, y); g.lineTo(size, y + (rand() - 0.5) * 3); g.stroke();
      }
      break;
    default:
  }
  g.globalAlpha = 1;
  return c;
}

/** Crée un matériau PBR (vernis selon la matière) depuis une spec. `seed` varie la texture entre cases. */
export function createMaterial(spec: SurfaceMaterialSpec, seed = 1): THREE.MeshPhysicalMaterial {
  const clearcoat = { wood: 0.55, marble: 0.85, slate: 0.12, metal: 0.25, plain: 0 }[spec.kind];
  const mat = new THREE.MeshPhysicalMaterial({
    color: spec.kind === 'plain' ? spec.base : '#ffffff',
    roughness: spec.roughness,
    metalness: spec.metalness,
    clearcoat,
    clearcoatRoughness: spec.kind === 'marble' ? 0.08 : 0.22,
  });
  if (spec.kind !== 'plain') {
    const tex = new THREE.CanvasTexture(paint(spec, seed));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    mat.map = tex;
  }
  return mat;
}

export function disposeMaterial(m: THREE.Material): void {
  const std = m as THREE.MeshStandardMaterial;
  std.map?.dispose();
  m.dispose();
}
