import type * as THREE from 'three';

export type MorphPieceType = 'pawn' | 'rook' | 'knight' | 'bishop' | 'queen' | 'king';

export interface MorphPieceSet {
  readonly id: string;
  readonly name: string;
  readonly dimensions: Record<MorphPieceType, { base: number; height: number }>;
  readonly availablePieces: readonly MorphPieceType[];
  create(type: MorphPieceType, renderer: THREE.WebGLRenderer, options?: { bakedVeins?: boolean }): THREE.Group;
}

export const rubySet: MorphPieceSet;
