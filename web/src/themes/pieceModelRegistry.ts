export type PieceModelKind = 'procedural' | 'ibra-json' | 'cis-ajay-gltf' | 'morph-gem';

export interface PieceModelDefinition {
  id: string;
  name: string;
  description: string;
  source: string;
  kind: PieceModelKind;
  /** true lorsque le modèle fournit ses propres shaders/matériaux (ex. gemmes Morph Chess). */
  usesOwnMaterials: boolean;
}

export const DEFAULT_PIECE_MODEL_ID = 'procedural-staunton';

const MODELS: readonly PieceModelDefinition[] = [
  {
    id: 'procedural-staunton',
    name: 'Staunton procédural',
    description: 'Pièces Staunton générées par profils de révolution',
    source: 'MyChess',
    kind: 'procedural',
    usesOwnMaterials: false,
  },
  {
    id: 'ibra-classic',
    name: 'Classic (3D maillé)',
    description: 'Jeu Staunton maillé issu de Chessboard-three.js',
    source: 'ibra-kdbra/Chessboard-three.js',
    kind: 'ibra-json',
    usesOwnMaterials: false,
  },
  {
    id: 'ibra-iconic',
    name: 'Iconic (moderne)',
    description: 'Silhouettes contemporaines sculptées sous Blender',
    source: 'ibra-kdbra/Chessboard-three.js',
    kind: 'ibra-json',
    usesOwnMaterials: false,
  },
  {
    id: 'ibra-minions',
    name: 'Minions',
    description: 'Jeu figuratif et ludique issu de Chessboard-three.js',
    source: 'ibra-kdbra/Chessboard-three.js',
    kind: 'ibra-json',
    usesOwnMaterials: false,
  },
  {
    id: 'cis-ajay-gltf',
    name: 'Sketchfab GLTF',
    description: 'Collection de 6 pièces GLTF/GLB normalisées',
    source: 'CIS-Ajay/chess_threeJs',
    kind: 'cis-ajay-gltf',
    usesOwnMaterials: false,
  },
  {
    id: 'morph-ruby',
    name: 'Morph Ruby (gemme)',
    description: 'Gemmes facettées Rubis & Saphir avec réfraction interne',
    source: 'AmethystineAlpaca/morph-chess',
    kind: 'morph-gem',
    usesOwnMaterials: true,
  },
  {
    id: 'morph-night-oath',
    name: 'Morph Night Oath (gemme & or)',
    description: 'Gemmes Rubis & Saphir serties d’or champagne',
    source: 'AmethystineAlpaca/morph-chess',
    kind: 'morph-gem',
    usesOwnMaterials: true,
  },
];

const MODEL_MAP = new Map<string, PieceModelDefinition>(MODELS.map((m) => [m.id, m]));

export function listPieceModels(): PieceModelDefinition[] {
  return [...MODELS];
}

export function getPieceModel(id?: string): PieceModelDefinition {
  return (id ? MODEL_MAP.get(id) : undefined) ?? (MODELS[0] as PieceModelDefinition);
}
