import * as THREE from 'three';
import type { PieceColor, PieceType } from '@rcg/shared';
import type { PieceSetProvider } from './stauntonGeometry3d';
import { rubySet, type MorphPieceSet, type MorphPieceType } from '../vendor/morph-chess/pieces/ruby/index.js';
import { nightOathSet } from '../vendor/morph-chess/pieces/night-oath/index.js';
import { createBoardModel as createDuskMirror, SURFACE_HEIGHT as DUSK_SURFACE_H } from '../vendor/morph-chess/boards/dusk-mirror/model.js';
import { createBoardModel as createMidnightSilver, SURFACE_HEIGHT as MIDNIGHT_SURFACE_H } from '../vendor/morph-chess/boards/midnight-silver/model.js';

const TYPE_MAP: Record<PieceType, MorphPieceType> = {
  p: 'pawn',
  r: 'rook',
  n: 'knight',
  b: 'bishop',
  q: 'queen',
  k: 'king',
};

const RUBY_PALETTE = {
  absorption: [0.35, 12, 9] as const,
  light: [1, 0.025, 0.055] as const,
  isIdentity: true,
};

const SAPPHIRE_PALETTE = {
  absorption: [4.5, 2.6, 1.15] as const,
  light: [0.12, 0.24, 0.65] as const,
  isIdentity: false,
};

const sharedEye = new THREE.Vector3();

function updateGemUniforms(
  this: THREE.Mesh,
  _renderer: THREE.WebGLRenderer,
  _scene: THREE.Scene,
  camera: THREE.Camera,
): void {
  const mat = this.material as THREE.ShaderMaterial;
  const uniforms = mat.uniforms;
  if (!uniforms?.localEye) return;
  camera.getWorldPosition(sharedEye);
  (uniforms.localEye.value as THREE.Vector3).copy(this.worldToLocal(sharedEye));
  if (uniforms.bounceLimit) {
    uniforms.bounceLimit.value = 4;
  }
  const color = (this.userData.gemColor as PieceColor | undefined) ?? 'w';
  if (uniforms.sideTone) {
    uniforms.sideTone.value = color === 'b' ? 1 : 0;
  }
  if (uniforms.gemFilter) {
    const pal = color === 'b' ? SAPPHIRE_PALETTE : RUBY_PALETTE;
    if (pal.isIdentity) {
      (uniforms.gemFilter.value as THREE.Vector3).set(1, 1, 1);
    } else {
      const baseline = (mat.userData.opticalAbsorption as [number, number, number] | undefined) ?? [0.35, 12, 9];
      const density = (mat.userData.paletteDensity as number | undefined) ?? 1;
      (uniforms.gemFilter.value as THREE.Vector3).set(
        (pal.absorption[0] * density) / baseline[0],
        (pal.absorption[1] * density) / baseline[1],
        (pal.absorption[2] * density) / baseline[2],
      );
    }
  }
  if (uniforms.veinTint) {
    const pal = color === 'b' ? SAPPHIRE_PALETTE : RUBY_PALETTE;
    (uniforms.veinTint.value as THREE.Vector3).set(pal.light[0], pal.light[1], pal.light[2]);
  }
  mat.uniformsNeedUpdate = true;
}

/**
 * Fournisseur de pièces 3D pour les gemmes sculptées de Morph Chess (`ruby` et `night-oath`).
 * Blancs = Rubis profond, Noirs = Saphir profond, partageant les shaders compilés par prototype.
 */
export class MorphPieceSetProvider implements PieceSetProvider {
  readonly id: string;
  readonly name: string;
  readonly usesOwnMaterials = true;
  private readonly pieceSet: MorphPieceSet;
  private prototypes = new Map<PieceType, THREE.Group>();

  constructor(variant: 'ruby' | 'night-oath') {
    this.id = variant === 'ruby' ? 'morph-ruby' : 'morph-night-oath';
    this.name = variant === 'ruby' ? 'Morph Ruby (gemme)' : 'Morph Night Oath (gemme & or)';
    this.pieceSet = variant === 'ruby' ? rubySet : nightOathSet;
  }

  async preload(renderer: THREE.WebGLRenderer): Promise<void> {
    if (this.prototypes.size === 6) return;
    const types: PieceType[] = ['p', 'r', 'n', 'b', 'q', 'k'];
    for (const t of types) {
      if (this.prototypes.has(t)) continue;
      const model = this.pieceSet.create(TYPE_MAP[t], renderer);
      // Dans morph-chess, le cavalier regarde vers -x ; on le tourne vers -z pour correspondre à ChessScene3D.
      if (t === 'n') {
        const wrapper = new THREE.Group();
        model.rotation.y = -Math.PI / 2;
        wrapper.add(model);
        this.prototypes.set(t, wrapper);
      } else {
        this.prototypes.set(t, model);
      }
    }
  }

  createPiece(type: PieceType, _material: THREE.Material, color: PieceColor = 'w'): THREE.Object3D {
    const proto = this.prototypes.get(type);
    if (!proto) return new THREE.Group();
    const clone = proto.clone(true);
    clone.traverse((node) => {
      if ((node as THREE.Mesh).isMesh) {
        const mesh = node as THREE.Mesh;
        const mat = mesh.material as THREE.ShaderMaterial | THREE.Material;
        if ('uniforms' in mat && mat.uniforms?.localEye) {
          mesh.userData.gemColor = color;
          mesh.onBeforeRender = updateGemUniforms;
        }
        // Les gemmes translucides n'émettent pas d'ombre opaque dure sur le cristal.
        mesh.castShadow = !('uniforms' in mat && mat.uniforms?.localEye);
        mesh.receiveShadow = true;
      }
    });
    return clone;
  }

  dispose(): void {
    const disposedGeoms = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    for (const proto of this.prototypes.values()) {
      proto.traverse((node) => {
        if ((node as THREE.Mesh).isMesh) {
          const mesh = node as THREE.Mesh;
          if (mesh.geometry && !disposedGeoms.has(mesh.geometry)) {
            mesh.geometry.dispose();
            disposedGeoms.add(mesh.geometry);
          }
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of mats) {
            if (m && !disposedMats.has(m)) {
              m.dispose();
              disposedMats.add(m);
            }
          }
        }
      });
    }
    this.prototypes.clear();
  }
}

export interface CustomBoard3DInstance {
  group: THREE.Group;
  surfaceHeight: number;
  update?: (elapsedSeconds: number) => void;
  dispose: () => void;
}

/** Instancie un plateau 3D sculptural Morph Chess (`dusk-mirror` ou `midnight-silver`). */
export function createMorphBoard3D(
  id: 'dusk-mirror' | 'midnight-silver',
  renderer: THREE.WebGLRenderer,
): CustomBoard3DInstance {
  const disposeGroup = (group: THREE.Group) => {
    const geoms = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    group.traverse((node) => {
      if ((node as THREE.Mesh).isMesh) {
        const mesh = node as THREE.Mesh;
        if (mesh.geometry && !geoms.has(mesh.geometry)) {
          mesh.geometry.dispose();
          geoms.add(mesh.geometry);
        }
        const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of list) {
          if (m && !mats.has(m)) {
            m.dispose();
            mats.add(m);
          }
        }
      }
    });
  };

  if (id === 'dusk-mirror') {
    const model = createDuskMirror(renderer);
    return {
      group: model.group,
      surfaceHeight: DUSK_SURFACE_H,
      update: (elapsed) => model.update(elapsed),
      dispose: () => disposeGroup(model.group),
    };
  }

  const model = createMidnightSilver(renderer);
  return {
    group: model.group,
    surfaceHeight: model.surfaceHeight ?? MIDNIGHT_SURFACE_H,
    dispose: () => disposeGroup(model.group),
  };
}
