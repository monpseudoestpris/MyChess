import * as THREE from 'three';
import type { SurfaceMaterialSpec } from '@rcg/shared';

/** Petit PRNG déterministe pour des textures reproductibles. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

interface PaintedMaps {
  albedo: HTMLCanvasElement;
  bump: HTMLCanvasElement;
  roughness: HTMLCanvasElement;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d') as CanvasRenderingContext2D];
}

/** Génère des cartes PBR coordonnées (couleur, relief, rugosité) en 512×512. */
function paintPbrMaps(spec: SurfaceMaterialSpec, seed: number): PaintedMaps {
  const size = 512;
  const [albedo, ga] = makeCanvas(size);
  const [bump, gb] = makeCanvas(size);
  const [roughness, gr] = makeCanvas(size);
  const rand = rng(seed);

  const accent = spec.accent ?? spec.base;
  const baseRough = Math.round(Math.min(1, Math.max(0.08, spec.roughness)) * 255);

  ga.fillStyle = spec.base;
  ga.fillRect(0, 0, size, size);

  gb.fillStyle = 'rgb(128,128,128)';
  gb.fillRect(0, 0, size, size);

  gr.fillStyle = `rgb(${baseRough},${baseRough},${baseRough})`;
  gr.fillRect(0, 0, size, size);

  switch (spec.kind) {
    case 'wood': {
      // Nuances de fond subtiles (cernes larges)
      for (let i = 0; i < 18; i++) {
        const y = rand() * size;
        const h = 14 + rand() * 38;
        ga.globalAlpha = 0.05 + rand() * 0.09;
        ga.fillStyle = i % 2 === 0 ? accent : '#ffffff';
        ga.fillRect(0, y, size, h);
      }
      // Fibres de bois + micro-pores en relief & rugosité
      for (let i = 0; i < 150; i++) {
        const y = rand() * size;
        const c1 = y + (rand() - 0.5) * 26;
        const c2 = y + (rand() - 0.5) * 26;
        const yEnd = y + (rand() - 0.5) * 14;
        const lw = 0.7 + rand() * 3.2;

        ga.strokeStyle = rand() > 0.2 ? accent : '#000000';
        ga.globalAlpha = 0.08 + rand() * 0.22;
        ga.lineWidth = lw;
        ga.beginPath();
        ga.moveTo(0, y);
        ga.bezierCurveTo(size * 0.33, c1, size * 0.66, c2, size, yEnd);
        ga.stroke();

        // Creux de fibre sur la bumpMap et légère hausse de rugosité dans les pores
        gb.strokeStyle = rand() > 0.35 ? '#484848' : '#b8b8b8';
        gb.globalAlpha = 0.16 + rand() * 0.25;
        gb.lineWidth = Math.max(0.8, lw * 0.8);
        gb.beginPath();
        gb.moveTo(0, y);
        gb.bezierCurveTo(size * 0.33, c1, size * 0.66, c2, size, yEnd);
        gb.stroke();

        gr.strokeStyle = '#d8d8d8';
        gr.globalAlpha = 0.12 + rand() * 0.16;
        gr.lineWidth = lw;
        gr.beginPath();
        gr.moveTo(0, y);
        gr.bezierCurveTo(size * 0.33, c1, size * 0.66, c2, size, yEnd);
        gr.stroke();
      }
      // 1 à 2 cernes concentriques doux (nœud subtil)
      const knots = 1 + Math.floor(rand() * 2);
      for (let k = 0; k < knots; k++) {
        const kx = size * (0.15 + rand() * 0.7);
        const ky = size * (0.15 + rand() * 0.7);
        for (let r = 8; r < 52; r += 7) {
          ga.strokeStyle = accent;
          ga.globalAlpha = 0.06;
          ga.lineWidth = 1.5;
          ga.beginPath();
          ga.ellipse(kx, ky, r * 2.2, r * 0.55, 0, 0, Math.PI * 2);
          ga.stroke();
        }
      }
      break;
    }
    case 'marble': {
      // Nuages minéraux diffus
      for (let i = 0; i < 24; i++) {
        const x = rand() * size;
        const y = rand() * size;
        const rad = 45 + rand() * 110;
        const grad = ga.createRadialGradient(x, y, 4, x, y, rad);
        grad.addColorStop(0, accent);
        grad.addColorStop(1, 'transparent');
        ga.globalAlpha = 0.06 + rand() * 0.09;
        ga.fillStyle = grad;
        ga.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
      // Veines principales + ramifications fines
      for (let i = 0; i < 16; i++) {
        let x = rand() * size;
        let y = 0;
        const pts: Array<[number, number]> = [[x, y]];
        while (y < size + 20) {
          x += (rand() - 0.5) * 64;
          y += 14 + rand() * 26;
          pts.push([x, y]);
        }
        const lw = 0.7 + rand() * 2.6;
        const drawPath = (ctx: CanvasRenderingContext2D) => {
          ctx.beginPath();
          ctx.moveTo(pts[0]![0], pts[0]![1]);
          for (let j = 1; j < pts.length; j++) ctx.lineTo(pts[j]![0], pts[j]![1]);
          ctx.stroke();
        };
        ga.strokeStyle = i % 4 === 0 ? '#ffffff' : accent;
        ga.globalAlpha = 0.14 + rand() * 0.28;
        ga.lineWidth = lw;
        drawPath(ga);

        gb.strokeStyle = '#707070';
        gb.globalAlpha = 0.2;
        gb.lineWidth = lw * 0.9;
        drawPath(gb);

        gr.strokeStyle = '#c8c8c8';
        gr.globalAlpha = 0.18;
        gr.lineWidth = lw * 1.1;
        drawPath(gr);
      }
      break;
    }
    case 'slate': {
      // Strates minérales + grain pierreux en relief
      for (let i = 0; i < 40; i++) {
        const y = rand() * size;
        const h = 4 + rand() * 18;
        ga.globalAlpha = 0.05 + rand() * 0.08;
        ga.fillStyle = rand() > 0.5 ? accent : '#000000';
        ga.fillRect(0, y, size, h);
        gb.globalAlpha = 0.12;
        gb.fillStyle = rand() > 0.5 ? '#a0a0a0' : '#606060';
        gb.fillRect(0, y, size, h);
      }
      for (let i = 0; i < 3600; i++) {
        const x = rand() * size;
        const y = rand() * size;
        const w = 1 + rand() * 3;
        const h = 1 + rand() * 3;
        const bright = rand() > 0.5;
        ga.globalAlpha = 0.05 + rand() * 0.11;
        ga.fillStyle = bright ? '#ffffff' : accent;
        ga.fillRect(x, y, w, h);

        gb.globalAlpha = 0.18;
        gb.fillStyle = bright ? '#d8d8d8' : '#404040';
        gb.fillRect(x, y, w, h);

        gr.globalAlpha = 0.14;
        gr.fillStyle = bright ? '#e0e0e0' : '#808080';
        gr.fillRect(x, y, w, h);
      }
      break;
    }
    case 'metal': {
      // Brossage métallique fin + micro-stries anisotropes
      for (let i = 0; i < 240; i++) {
        const y = rand() * size;
        const y2 = y + (rand() - 0.5) * 4;
        const bright = rand() > 0.45;
        ga.strokeStyle = bright ? '#ffffff' : accent;
        ga.globalAlpha = 0.04 + rand() * 0.11;
        ga.lineWidth = 0.6 + rand() * 1.1;
        ga.beginPath();
        ga.moveTo(0, y);
        ga.lineTo(size, y2);
        ga.stroke();

        gb.strokeStyle = bright ? '#bcbcbc' : '#585858';
        gb.globalAlpha = 0.16;
        gb.lineWidth = 0.8;
        gb.beginPath();
        gb.moveTo(0, y);
        gb.lineTo(size, y2);
        gb.stroke();

        gr.strokeStyle = bright ? '#787878' : '#b4b4b4';
        gr.globalAlpha = 0.14;
        gr.lineWidth = 1;
        gr.beginPath();
        gr.moveTo(0, y);
        gr.lineTo(size, y2);
        gr.stroke();
      }
      break;
    }
    default: {
      // Même pour 'plain', un micro-grain satiné discret évite l'aspect plastique brut
      for (let i = 0; i < 900; i++) {
        const x = rand() * size;
        const y = rand() * size;
        gb.globalAlpha = 0.08;
        gb.fillStyle = rand() > 0.5 ? '#b4b4b4' : '#5c5c5c';
        gb.fillRect(x, y, 2, 2);
      }
    }
  }

  ga.globalAlpha = 1;
  gb.globalAlpha = 1;
  gr.globalAlpha = 1;
  return { albedo, bump, roughness };
}

function toTexture(canvas: HTMLCanvasElement, isColor: boolean, repeat = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 4;
  return tex;
}

const BUMP_SCALE: Record<SurfaceMaterialSpec['kind'], number> = {
  wood: 0.022,
  marble: 0.01,
  slate: 0.032,
  metal: 0.014,
  plain: 0.006,
};

/**
 * Crée un matériau PBR complet (albedo + bumpMap + roughnessMap + clearcoat) depuis une spec.
 * `seed` varie la texture entre cases/pièces ; `repeat` ajuste l'échelle du motif.
 */
export function createMaterial(spec: SurfaceMaterialSpec, seed = 1, repeat = 1): THREE.MeshPhysicalMaterial {
  const clearcoat = { wood: 0.55, marble: 0.85, slate: 0.15, metal: 0.28, plain: 0.08 }[spec.kind];
  const mat = new THREE.MeshPhysicalMaterial({
    color: spec.kind === 'plain' ? spec.base : '#ffffff',
    roughness: spec.kind === 'plain' ? spec.roughness : 1,
    metalness: spec.metalness,
    clearcoat,
    clearcoatRoughness: spec.kind === 'marble' ? 0.08 : 0.2,
    bumpScale: BUMP_SCALE[spec.kind],
  });
  const maps = paintPbrMaps(spec, seed);
  if (spec.kind !== 'plain') {
    mat.map = toTexture(maps.albedo, true, repeat);
    mat.roughnessMap = toTexture(maps.roughness, false, repeat);
  }
  mat.bumpMap = toTexture(maps.bump, false, repeat);
  return mat;
}

export function disposeMaterial(m: THREE.Material): void {
  const std = m as THREE.MeshPhysicalMaterial;
  std.map?.dispose();
  std.bumpMap?.dispose();
  std.roughnessMap?.dispose();
  m.dispose();
}
