import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { PieceType } from '@rcg/shared';
import type { PieceSetProvider } from './stauntonGeometry3d';

const PIECE_TYPES: readonly PieceType[] = ['p', 'r', 'n', 'b', 'q', 'k'];

const IBRA_CODE: Record<PieceType, string> = {
  p: 'P', r: 'R', n: 'N', b: 'B', q: 'Q', k: 'K',
};

/** Hauteurs cibles (en unités de case 1×1) pour normaliser des modèles d'origines hétérogènes. */
const TARGET_HEIGHT: Record<PieceType, number> = {
  p: 0.72, r: 0.88, n: 0.96, b: 1.04, q: 1.18, k: 1.32,
};

const MAX_FOOTPRINT = 0.84;

function ensureCylindricalUvs(geom: THREE.BufferGeometry): void {
  if (geom.attributes.uv) return;
  const pos = geom.attributes.position;
  if (!pos) return;
  geom.computeBoundingBox();
  const box = geom.boundingBox ?? new THREE.Box3();
  const height = Math.max(box.max.y - box.min.y, 0.001);
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    uvs[i * 2] = Math.atan2(z, x) / (Math.PI * 2) + 0.5;
    uvs[i * 2 + 1] = (y - box.min.y) / height;
  }
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

function centerAndGroundGeometry(geom: THREE.BufferGeometry): THREE.Box3 {
  geom.computeBoundingBox();
  const box = geom.boundingBox ?? new THREE.Box3();
  const center = box.getCenter(new THREE.Vector3());
  geom.translate(-center.x, -box.min.y, -center.z);
  ensureCylindricalUvs(geom);
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  return geom.boundingBox ?? new THREE.Box3();
}

/**
 * Fournisseur pour les jeux 3D JSON (BufferGeometry) issus de ibra-kdbra/Chessboard-three.js :
 * `classic`, `iconic` et `minions`.
 */
export class IbraJsonPieceProvider implements PieceSetProvider {
  readonly id: string;
  readonly name: string;
  readonly usesOwnMaterials = false;
  private geoms = new Map<PieceType, THREE.BufferGeometry>();
  private loading: Promise<void> | null = null;

  constructor(private readonly setKey: 'classic' | 'iconic' | 'minions', name: string) {
    this.id = `ibra-${setKey}`;
    this.name = name;
  }

  async preload(): Promise<void> {
    if (this.geoms.size === PIECE_TYPES.length) return;
    if (this.loading) return this.loading;
    this.loading = this.loadAll();
    try {
      await this.loading;
    } finally {
      this.loading = null;
    }
  }

  private async loadAll(): Promise<void> {
    const loader = new THREE.BufferGeometryLoader();
    const raw = new Map<PieceType, { geom: THREE.BufferGeometry; box: THREE.Box3 }>();
    await Promise.all(
      PIECE_TYPES.map(async (type) => {
        const url = `/models/ibra/${this.setKey}/${IBRA_CODE[type]}.json`;
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Échec chargement modèle ${url} (${res.status})`);
        const json = await res.json();
        const geom = loader.parse(json);
        const box = centerAndGroundGeometry(geom);
        raw.set(type, { geom, box });
      }),
    );

    // Échelle uniforme par set : Roi à ~1.30 unité de hauteur, bornée par la 2e pièce la plus large
    // pour préserver les proportions natives (ex. Dame large du set iconic).
    const kingEntry = raw.get('k');
    const kingSize = kingEntry ? kingEntry.box.getSize(new THREE.Vector3()) : new THREE.Vector3(1, 3, 1);
    const footprints = [...raw.values()]
      .map(({ box }) => {
        const s = box.getSize(new THREE.Vector3());
        return Math.max(s.x, s.z);
      })
      .sort((a, b) => b - a);
    const constraining = footprints[1] ?? footprints[0] ?? 1;
    const scale = Math.min(1.30 / Math.max(kingSize.y, 0.01), MAX_FOOTPRINT / Math.max(constraining, 0.01));

    for (const [type, { geom }] of raw) {
      geom.scale(scale, scale, scale);
      // Dans ibra-kdbra, les cavaliers regardent par défaut vers +x/+z ; on oriente les blancs vers -z.
      if (type === 'n') geom.rotateY(Math.PI / 2);
      geom.computeBoundingBox();
      geom.computeBoundingSphere();
      this.geoms.set(type, geom);
    }
  }

  createPiece(type: PieceType, material: THREE.Material): THREE.Object3D {
    const geom = this.geoms.get(type);
    const group = new THREE.Group();
    if (!geom) return group;
    const mesh = new THREE.Mesh(geom, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return group;
  }

  dispose(): void {
    for (const g of this.geoms.values()) g.dispose();
    this.geoms.clear();
  }
}

const CIS_AJAY_PATHS: Record<PieceType, string> = {
  k: '/models/cis-ajay/w_king/scene.gltf',
  q: '/models/cis-ajay/b_queen/scene.gltf',
  r: '/models/cis-ajay/b_rook/scene.gltf',
  b: '/models/cis-ajay/b_bishop/scene.gltf',
  n: '/models/cis-ajay/ww_knight.glb',
  p: '/models/cis-ajay/chess_pawn.glb',
};

/**
 * Fournisseur pour les 6 modèles GLTF/GLB issus de CIS-Ajay/chess_threeJs.
 * Chaque modèle provenant d'un auteur Sketchfab différent, on normalise automatiquement
 * sa boîte englobante (centrage X/Z, base y=0, hauteur cible) au chargement.
 */
export class CisAjayGltfPieceProvider implements PieceSetProvider {
  readonly id = 'cis-ajay-gltf';
  readonly name = 'Sketchfab GLTF';
  readonly usesOwnMaterials = false;
  private prototypes = new Map<PieceType, THREE.Group>();
  private loading: Promise<void> | null = null;

  async preload(): Promise<void> {
    if (this.prototypes.size === PIECE_TYPES.length) return;
    if (this.loading) return this.loading;
    this.loading = this.loadAll();
    try {
      await this.loading;
    } finally {
      this.loading = null;
    }
  }

  private async loadAll(): Promise<void> {
    const loader = new GLTFLoader();
    await Promise.all(
      PIECE_TYPES.map(async (type) => {
        const url = CIS_AJAY_PATHS[type];
        const gltf = await loader.loadAsync(url);
        const root = gltf.scene;
        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(root);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const targetH = TARGET_HEIGHT[type];
        const footprint = Math.max(size.x, size.z, 0.001);
        const scale = Math.min(targetH / Math.max(size.y, 0.001), MAX_FOOTPRINT / footprint);

        const wrapper = new THREE.Group();
        root.traverse((node) => {
          if ((node as THREE.Mesh).isMesh) {
            const mesh = node as THREE.Mesh;
            if (mesh.geometry) ensureCylindricalUvs(mesh.geometry);
          }
        });
        root.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
        root.scale.setScalar(scale);
        if (type === 'n') {
          const pivot = new THREE.Group();
          pivot.rotation.y = Math.PI / 2;
          pivot.add(root);
          wrapper.add(pivot);
        } else {
          wrapper.add(root);
        }
        this.prototypes.set(type, wrapper);
      }),
    );
  }

  createPiece(type: PieceType, material: THREE.Material): THREE.Object3D {
    const proto = this.prototypes.get(type);
    if (!proto) return new THREE.Group();
    const clone = proto.clone(true);
    clone.traverse((node) => {
      if ((node as THREE.Mesh).isMesh) {
        const mesh = node as THREE.Mesh;
        mesh.material = material;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });
    return clone;
  }

  dispose(): void {
    for (const proto of this.prototypes.values()) {
      proto.traverse((node) => {
        if ((node as THREE.Mesh).isMesh) {
          const mesh = node as THREE.Mesh;
          mesh.geometry?.dispose();
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of mats) m?.dispose();
        }
      });
    }
    this.prototypes.clear();
  }
}
