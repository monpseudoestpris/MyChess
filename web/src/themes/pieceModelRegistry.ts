export type PieceModelKind = 'procedural' | 'ibra-json' | 'cis-ajay-gltf' | 'morph-gem';

export interface PieceModelDefinition {
  id: string;
  name: string;
  description: string;
  source: string;
  kind: PieceModelKind;
  /** true lorsque le modèle utilise ses propres shaders gemmes (teintés selon le style choisi). */
  usesOwnMaterials: boolean;
  /** Jeu de couleurs appliqué par défaut lors de la sélection de ce modèle 3D. */
  defaultPieceStyleId: string;
}

export const DEFAULT_PIECE_MODEL_ID = 'procedural-staunton';

const MODELS: readonly PieceModelDefinition[] = [
  {
    id: 'procedural-staunton',
    name: 'Staunton procédural',
    description: 'Pièces Staunton générées par profils de révolution',
    source: 'SquareOne',
    kind: 'procedural',
    usesOwnMaterials: false,
    defaultPieceStyleId: 'classic-ivory',
  },
  {
    id: 'procedural-greek',
    name: 'Grec classique (sculpté)',
    description: 'Colonne cannelée, Pégase ailé, hoplites, déesse & Poséidon au trident',
    source: 'SquareOne',
    kind: 'procedural',
    usesOwnMaterials: false,
    defaultPieceStyleId: 'greek-basalt',
  },
  {
    id: 'procedural-roman',
    name: 'Romain Impérial (sculpté)',
    description: 'Légionnaire au scutum, colonne corinthienne, Pégase ailé, Aquilifer, Augusta & Empereur',
    source: 'SquareOne',
    kind: 'procedural',
    usesOwnMaterials: false,
    defaultPieceStyleId: 'roman-gold-terracotta',
  },
  {
    id: 'procedural-medieval',
    name: 'Médiéval Citadelle (sculpté)',
    description: 'Fantassin au chapel de fer, donjon crénelé, chevalier monté, évêque, reine à l’étendard & roi en armure',
    source: 'SquareOne',
    kind: 'procedural',
    usesOwnMaterials: false,
    defaultPieceStyleId: 'medieval-bronze-iron',
  },
  {
    id: 'procedural-lotr',
    name: 'Terre du Milieu (sculpté)',
    description: '12 sculptures asymétriques : Communauté (Hobbit, Nain, Elfe, Magicien, Reine Elfe, Roi) vs Mordor (Uruk, Tour Sombre, Nazgûl, Sorcier, Araignée, Sauron)',
    source: 'SquareOne',
    kind: 'procedural',
    usesOwnMaterials: false,
    defaultPieceStyleId: 'lotr-ivory-obsidian',
  },
  {
    id: 'procedural-gothic-undead',
    name: 'Royaume & Morts-Vivants (sculpté)',
    description: '12 sculptures asymétriques : Royaume d’Ivoire cerclé d’or (bustes royaux, destrier cuirassé, tour crénelée) vs Légion Mort-Vivante vert mousse (crânes couronnés, tour en ruine)',
    source: 'SquareOne',
    kind: 'procedural',
    usesOwnMaterials: false,
    defaultPieceStyleId: 'ivory-gold-undead-moss',
  },
  {
    id: 'procedural-bloodbowl',
    name: 'Blood Bowl (Orques & Ogres)',
    description: 'Linemen au ballon clouté, Blockers Orques Noirs, Sanglier, Chaman, Ogre & Big Boss',
    source: 'SquareOne',
    kind: 'procedural',
    usesOwnMaterials: false,
    defaultPieceStyleId: 'bloodbowl-waaagh',
  },
  {
    id: 'procedural-filigree',
    name: 'Filigrane Elfique (Forgé)',
    description: 'Pièces gothiques-elfiques ajourées à treillis métalliques, ogives & couronnes',
    source: 'SquareOne',
    kind: 'procedural',
    usesOwnMaterials: false,
    defaultPieceStyleId: 'elvish-metal',
  },
  {
    id: 'ibra-classic',
    name: 'Classic (3D maillé)',
    description: 'Jeu Staunton maillé issu de Chessboard-three.js',
    source: 'ibra-kdbra/Chessboard-three.js',
    kind: 'ibra-json',
    usesOwnMaterials: false,
    defaultPieceStyleId: 'wood-boxwood',
  },
  {
    id: 'ibra-iconic',
    name: 'Iconic (moderne)',
    description: 'Silhouettes contemporaines sculptées sous Blender',
    source: 'ibra-kdbra/Chessboard-three.js',
    kind: 'ibra-json',
    usesOwnMaterials: false,
    defaultPieceStyleId: 'silver-cobalt',
  },
  {
    id: 'ibra-minions',
    name: 'Minions',
    description: 'Jeu figuratif et ludique issu de Chessboard-three.js',
    source: 'ibra-kdbra/Chessboard-three.js',
    kind: 'ibra-json',
    usesOwnMaterials: false,
    defaultPieceStyleId: 'minions-pop',
  },
  {
    id: 'cis-ajay-gltf',
    name: 'Sketchfab GLTF',
    description: 'Collection de 6 pièces GLTF/GLB normalisées',
    source: 'CIS-Ajay/chess_threeJs',
    kind: 'cis-ajay-gltf',
    usesOwnMaterials: false,
    defaultPieceStyleId: 'gold-obsidian',
  },
  {
    id: 'morph-ruby',
    name: 'Morph Ruby (gemme)',
    description: 'Gemmes facettées Rubis & Saphir avec réfraction interne',
    source: 'AmethystineAlpaca/morph-chess',
    kind: 'morph-gem',
    usesOwnMaterials: true,
    defaultPieceStyleId: 'ruby-sapphire',
  },
  {
    id: 'morph-night-oath',
    name: 'Morph Night Oath (gemme & or)',
    description: 'Gemmes facettées serties d’or champagne',
    source: 'AmethystineAlpaca/morph-chess',
    kind: 'morph-gem',
    usesOwnMaterials: true,
    defaultPieceStyleId: 'emerald-amethyst',
  },
];

const MODEL_MAP = new Map<string, PieceModelDefinition>(MODELS.map((m) => [m.id, m]));

export function listPieceModels(): PieceModelDefinition[] {
  return [...MODELS];
}

export function getPieceModel(id?: string): PieceModelDefinition {
  return (id ? MODEL_MAP.get(id) : undefined) ?? (MODELS[0] as PieceModelDefinition);
}
