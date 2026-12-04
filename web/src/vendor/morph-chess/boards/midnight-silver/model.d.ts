import type * as THREE from 'three';

export const SURFACE_HEIGHT: number;

export function createBoardModel(renderer: THREE.WebGLRenderer, onLoad?: () => void): {
  group: THREE.Group;
  surfaceHeight: number;
};
