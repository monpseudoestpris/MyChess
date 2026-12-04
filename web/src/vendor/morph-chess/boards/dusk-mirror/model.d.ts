import type * as THREE from 'three';

export const SURFACE_HEIGHT: number;

export function createBoardModel(renderer: THREE.WebGLRenderer): {
  group: THREE.Group;
  update: (time: number) => void;
};
