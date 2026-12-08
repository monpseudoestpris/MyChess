import type { PieceStyleDefinition } from '@rcg/shared';

const classicIvory: PieceStyleDefinition = {
  id: 'classic-ivory',
  name: 'Classique Ivoire',
  description: 'Staunton traditionnel ivoire & ébène avec relief doux.',
  palette2d: {
    whiteGradient: ['#ffffff', '#f2e8d2', '#ae9d78'],
    blackGradient: ['#6a635b', '#2a2521', '#060504'],
    whiteStroke: '#3b2f1f',
    blackStroke: '#000000',
    whiteAccent: '#3b2f1f',
    blackAccent: '#d8cfbd',
    strokeWidth: 0.014,
    shadow: true,
  },
  scene3d: {
    whitePieceMaterial: { kind: 'metal', base: '#e4ddd0', accent: '#b8af9e', roughness: 0.24, metalness: 0.82 },
    blackPieceMaterial: { kind: 'wood', base: '#3a2416', accent: '#241409', roughness: 0.4, metalness: 0 },
  },
};

const neoFlat: PieceStyleDefinition = {
  id: 'neo-flat',
  name: 'Moderne Plat',
  description: 'Aplats nets haute lisibilité pour les parties rapides.',
  palette2d: {
    whiteGradient: ['#fafafa', '#f4f4f2', '#e8e8e4'],
    blackGradient: ['#363a40', '#2b2f35', '#21252a'],
    whiteStroke: '#1e2227',
    blackStroke: '#0b0d10',
    whiteAccent: '#1e2227',
    blackAccent: '#e2e6eb',
    strokeWidth: 0.02,
    shadow: false,
  },
  scene3d: {
    whitePieceMaterial: { kind: 'plain', base: '#f5f5f2', roughness: 0.55, metalness: 0 },
    blackPieceMaterial: { kind: 'plain', base: '#252930', roughness: 0.55, metalness: 0 },
  },
};

const woodBoxwood: PieceStyleDefinition = {
  id: 'wood-boxwood',
  name: 'Buis & Palissandre',
  description: 'Bois tourné chaleureux, tons miel et acajou.',
  palette2d: {
    whiteGradient: ['#fae6be', '#e5c185', '#b08342'],
    blackGradient: ['#8a4a33', '#522416', '#260d06'],
    whiteStroke: '#4c2f14',
    blackStroke: '#1a0803',
    whiteAccent: '#5a3616',
    blackAccent: '#e6c59c',
    strokeWidth: 0.015,
    shadow: true,
  },
  scene3d: {
    whitePieceMaterial: { kind: 'wood', base: '#e7c58a', accent: '#c29452', roughness: 0.42, metalness: 0 },
    blackPieceMaterial: { kind: 'wood', base: '#592718', accent: '#361309', roughness: 0.38, metalness: 0 },
  },
};

const goldObsidian: PieceStyleDefinition = {
  id: 'gold-obsidian',
  name: 'Or & Obsidienne',
  description: 'Laiton doré brillant contre obsidienne sombre.',
  palette2d: {
    whiteGradient: ['#fff4c4', '#e3bd5a', '#96711d'],
    blackGradient: ['#4f4c48', '#1d1c1b', '#070707'],
    whiteStroke: '#4d370a',
    blackStroke: '#000000',
    whiteAccent: '#4d370a',
    blackAccent: '#e6c66a',
    strokeWidth: 0.015,
    shadow: true,
  },
  scene3d: {
    whitePieceMaterial: { kind: 'metal', base: '#eccf78', accent: '#b89132', roughness: 0.2, metalness: 0.9 },
    blackPieceMaterial: { kind: 'marble', base: '#18181a', accent: '#09090b', roughness: 0.18, metalness: 0.3 },
  },
};

const silverCobalt: PieceStyleDefinition = {
  id: 'silver-cobalt',
  name: 'Argent & Cobalt',
  description: 'Chrome argenté et bleu nuit métallique.',
  palette2d: {
    whiteGradient: ['#ffffff', '#dce4ee', '#90a0b5'],
    blackGradient: ['#4f6d92', '#223855', '#0d192b'],
    whiteStroke: '#233245',
    blackStroke: '#070f1a',
    whiteAccent: '#233245',
    blackAccent: '#cddbf0',
    strokeWidth: 0.014,
    shadow: true,
  },
  scene3d: {
    whitePieceMaterial: { kind: 'metal', base: '#e3ebf5', accent: '#a8b9cc', roughness: 0.2, metalness: 0.88 },
    blackPieceMaterial: { kind: 'metal', base: '#254266', accent: '#12243b', roughness: 0.26, metalness: 0.72 },
  },
};

const marbleJade: PieceStyleDefinition = {
  id: 'marble-jade',
  name: 'Marbre & Jade',
  description: 'Marbre blanc satiné et pierre de jade sombre.',
  palette2d: {
    whiteGradient: ['#f7f9f7', '#dfe6e0', '#a9b8ad'],
    blackGradient: ['#4d7a64', '#224435', '#0d2018'],
    whiteStroke: '#233b2e',
    blackStroke: '#08140f',
    whiteAccent: '#233b2e',
    blackAccent: '#cde5d6',
    strokeWidth: 0.014,
    shadow: true,
  },
  scene3d: {
    whitePieceMaterial: { kind: 'marble', base: '#e8eee9', accent: '#c4cfc7', roughness: 0.22, metalness: 0.05 },
    blackPieceMaterial: { kind: 'marble', base: '#254b3a', accent: '#12291f', roughness: 0.2, metalness: 0.08 },
  },
};

const outlineInk: PieceStyleDefinition = {
  id: 'outline-ink',
  name: 'Gravure & Encre',
  description: 'Style diagramme de livre d’échecs, contrastes nets.',
  palette2d: {
    whiteGradient: ['#ffffff', '#ffffff', '#f5f2ea'],
    blackGradient: ['#1a1a1a', '#111111', '#080808'],
    whiteStroke: '#111111',
    blackStroke: '#111111',
    whiteAccent: '#111111',
    blackAccent: '#f5f5f5',
    strokeWidth: 0.024,
    shadow: false,
  },
  scene3d: {
    whitePieceMaterial: { kind: 'plain', base: '#faf9f5', roughness: 0.75, metalness: 0 },
    blackPieceMaterial: { kind: 'plain', base: '#121212', roughness: 0.75, metalness: 0 },
  },
};

const rubySapphire: PieceStyleDefinition = {
  id: 'ruby-sapphire',
  name: 'Rubis & Saphir',
  description: 'Rouge rubis profond contre bleu saphir royal.',
  palette2d: {
    whiteGradient: ['#ff8fa3', '#c81d4e', '#6b0724'],
    blackGradient: ['#7aa7ff', '#244799', '#0c1c47'],
    whiteStroke: '#4a0619',
    blackStroke: '#07112b',
    whiteAccent: '#ffd1dc',
    blackAccent: '#bfd6ff',
    strokeWidth: 0.015,
    shadow: true,
  },
  scene3d: {
    whitePieceMaterial: { kind: 'marble', base: '#b81d44', accent: '#750c28', roughness: 0.16, metalness: 0.18 },
    blackPieceMaterial: { kind: 'marble', base: '#21408c', accent: '#0f2050', roughness: 0.16, metalness: 0.22 },
  },
};

const emeraldAmethyst: PieceStyleDefinition = {
  id: 'emerald-amethyst',
  name: 'Émeraude & Améthyste',
  description: 'Vert émeraude lumineux contre violet améthyste.',
  palette2d: {
    whiteGradient: ['#8ef0be', '#1c8c5c', '#09422a'],
    blackGradient: ['#c89cff', '#662ea3', '#2a0f4a'],
    whiteStroke: '#072e1d',
    blackStroke: '#1a0730',
    whiteAccent: '#d6ffea',
    blackAccent: '#e6d4ff',
    strokeWidth: 0.015,
    shadow: true,
  },
  scene3d: {
    whitePieceMaterial: { kind: 'marble', base: '#1d8a5b', accent: '#0d4f32', roughness: 0.16, metalness: 0.16 },
    blackPieceMaterial: { kind: 'marble', base: '#623099', accent: '#321457', roughness: 0.16, metalness: 0.2 },
  },
};

const amberOnyx: PieceStyleDefinition = {
  id: 'amber-onyx',
  name: 'Ambre & Onyx',
  description: 'Ambre miel translucide contre onyx fumé.',
  palette2d: {
    whiteGradient: ['#ffe49e', '#d98a1c', '#7c4306'],
    blackGradient: ['#6e6a70', '#2b282e', '#0d0c0f'],
    whiteStroke: '#522c04',
    blackStroke: '#050507',
    whiteAccent: '#fff0c7',
    blackAccent: '#d2ced6',
    strokeWidth: 0.015,
    shadow: true,
  },
  scene3d: {
    whitePieceMaterial: { kind: 'marble', base: '#d98c24', accent: '#96540b', roughness: 0.18, metalness: 0.2 },
    blackPieceMaterial: { kind: 'slate', base: '#26242b', accent: '#121016', roughness: 0.24, metalness: 0.25 },
  },
};

const minionsPop: PieceStyleDefinition = {
  id: 'minions-pop',
  name: 'Or Solaire & Denim',
  description: 'Jaune solaire vif et bleu denim ludique (idéal pour Minions).',
  palette2d: {
    whiteGradient: ['#fff49c', '#f2c729', '#b5880b'],
    blackGradient: ['#6ca2e8', '#2c5c9e', '#132e57'],
    whiteStroke: '#5e4404',
    blackStroke: '#0b1c36',
    whiteAccent: '#5e4404',
    blackAccent: '#d6e8ff',
    strokeWidth: 0.016,
    shadow: true,
  },
  scene3d: {
    whitePieceMaterial: { kind: 'plain', base: '#f0c428', accent: '#d19f0e', roughness: 0.34, metalness: 0.08 },
    blackPieceMaterial: { kind: 'slate', base: '#2c5da0', accent: '#1a3b6b', roughness: 0.42, metalness: 0.1 },
  },
};

const greekBasalt: PieceStyleDefinition = {
  id: 'greek-basalt',
  name: 'Marbre & Basalte Grec',
  description: 'Marbre pentélique mat et pierre de basalte sculptée (style antique).',
  palette2d: {
    whiteGradient: ['#f5f1e8', '#ded7c8', '#a89f8d'],
    blackGradient: ['#686560', '#3f3d3a', '#1e1d1b'],
    whiteStroke: '#3b3730',
    blackStroke: '#0e0d0c',
    whiteAccent: '#3b3730',
    blackAccent: '#cbc5b8',
    strokeWidth: 0.015,
    shadow: true,
  },
  scene3d: {
    whitePieceMaterial: { kind: 'marble', base: '#e5dfd3', accent: '#c3baaa', roughness: 0.52, metalness: 0.04 },
    blackPieceMaterial: { kind: 'slate', base: '#4a4845', accent: '#2c2a28', roughness: 0.72, metalness: 0.06 },
  },
};

const bloodBowlWaaagh: PieceStyleDefinition = {
  id: 'bloodbowl-waaagh',
  name: 'Os d’Ogre & Vert Orque',
  description: 'Os patiné & bronze contre vert de guerre peau-verte (style Blood Bowl).',
  palette2d: {
    whiteGradient: ['#f4ebd4', '#d8c59e', '#9c8356'],
    blackGradient: ['#587a4e', '#2f4b2c', '#142413'],
    whiteStroke: '#4a3a1e',
    blackStroke: '#0b140a',
    whiteAccent: '#4a3a1e',
    blackAccent: '#c9d9b8',
    strokeWidth: 0.016,
    shadow: true,
  },
  scene3d: {
    whitePieceMaterial: { kind: 'marble', base: '#dfd0b0', accent: '#b39a6e', roughness: 0.46, metalness: 0.14 },
    blackPieceMaterial: { kind: 'slate', base: '#2f4d2c', accent: '#182916', roughness: 0.56, metalness: 0.18 },
  },
};

const elvishMetal: PieceStyleDefinition = {
  id: 'elvish-metal',
  name: 'Argent & Bronze Forgé',
  description: 'Acier argenté patiné contre bronze cuivré antique (style filigrane elfique).',
  palette2d: {
    whiteGradient: ['#f4f7fa', '#c8cfd6', '#7b838c'],
    blackGradient: ['#d49a62', '#8f5528', '#3d1e0a'],
    whiteStroke: '#2d3238',
    blackStroke: '#1f0e04',
    whiteAccent: '#2d3238',
    blackAccent: '#f0c89a',
    strokeWidth: 0.015,
    shadow: true,
  },
  scene3d: {
    whitePieceMaterial: { kind: 'metal', base: '#d2d7dd', accent: '#838b95', roughness: 0.28, metalness: 0.88 },
    blackPieceMaterial: { kind: 'metal', base: '#a66838', accent: '#522c12', roughness: 0.30, metalness: 0.85 },
  },
};

const romanGoldTerracotta: PieceStyleDefinition = {
  id: 'roman-gold-terracotta',
  name: 'Or Impérial & Terre Cuite',
  description: 'Or métallique impérial contre terre cuite romaine satinée (style Acropole).',
  palette2d: {
    whiteGradient: ['#fff1b8', '#dfb446', '#916a14'],
    blackGradient: ['#c96a4c', '#9b3d26', '#4f1b0e'],
    whiteStroke: '#4d3507',
    blackStroke: '#2b0d06',
    whiteAccent: '#4d3507',
    blackAccent: '#f2c4a8',
    strokeWidth: 0.015,
    shadow: true,
  },
  scene3d: {
    whitePieceMaterial: { kind: 'metal', base: '#dfb446', accent: '#9e7418', roughness: 0.24, metalness: 0.88 },
    blackPieceMaterial: { kind: 'slate', base: '#9b3d26', accent: '#5e2012', roughness: 0.56, metalness: 0.14 },
  },
};

const medievalBronzeIron: PieceStyleDefinition = {
  id: 'medieval-bronze-iron',
  name: 'Bronze Antique & Acier Sombre',
  description: 'Bronze patiné chaud contre fer forgé & acier bleui (style Citadelle Médiévale).',
  palette2d: {
    whiteGradient: ['#d8be98', '#9c7a54', '#4e371e'],
    blackGradient: ['#6e7885', '#3b424c', '#15191f'],
    whiteStroke: '#382613',
    blackStroke: '#0d1014',
    whiteAccent: '#382613',
    blackAccent: '#b8c3d1',
    strokeWidth: 0.015,
    shadow: true,
  },
  scene3d: {
    whitePieceMaterial: { kind: 'metal', base: '#9c7a54', accent: '#5c4228', roughness: 0.34, metalness: 0.82 },
    blackPieceMaterial: { kind: 'metal', base: '#3b424c', accent: '#181c22', roughness: 0.30, metalness: 0.86 },
  },
};

const lotrIvoryObsidian: PieceStyleDefinition = {
  id: 'lotr-ivory-obsidian',
  name: 'Ivoire du Gondor & Obsidienne',
  description: 'Ivoire doré sculpté de Minas Tirith contre obsidienne noire du Mordor.',
  palette2d: {
    whiteGradient: ['#fff2cc', '#dfc28a', '#9c793e'],
    blackGradient: ['#4a4850', '#232227', '#09090b'],
    whiteStroke: '#573f16',
    blackStroke: '#050507',
    whiteAccent: '#573f16',
    blackAccent: '#e09124',
    strokeWidth: 0.015,
    shadow: true,
  },
  scene3d: {
    whitePieceMaterial: { kind: 'marble', base: '#dfc28a', accent: '#a68246', roughness: 0.40, metalness: 0.16 },
    blackPieceMaterial: { kind: 'metal', base: '#26262a', accent: '#0d0d10', roughness: 0.24, metalness: 0.82 },
  },
};

const ivoryGoldUndeadMoss: PieceStyleDefinition = {
  id: 'ivory-gold-undead-moss',
  name: 'Ivoire Royal & Vert Nécropole',
  description: 'Marbre d’ivoire clair cerclé d’or contre résine vert mousse mort-vivant sur bronze sombre.',
  palette2d: {
    whiteGradient: ['#f7f4ec', '#e2dac8', '#b8ab92'],
    blackGradient: ['#6e8249', '#4a5c32', '#202b14'],
    whiteStroke: '#6b5320',
    blackStroke: '#121a0b',
    whiteAccent: '#8a6922',
    blackAccent: '#b8c996',
    strokeWidth: 0.015,
    shadow: true,
  },
  scene3d: {
    whitePieceMaterial: { kind: 'marble', base: '#eae3d4', accent: '#c2b399', roughness: 0.42, metalness: 0.10 },
    blackPieceMaterial: { kind: 'slate', base: '#4a5c32', accent: '#243018', roughness: 0.58, metalness: 0.14 },
  },
};

const registry = new Map<string, PieceStyleDefinition>();

export const DEFAULT_PIECE_STYLE_ID = 'classic-ivory';

/** Point d'extension : enregistrer un style de pièces le rend disponible en 2D et 3D. */
export function registerPieceStyle(style: PieceStyleDefinition): void {
  registry.set(style.id, style);
}

export function listPieceStyles(): PieceStyleDefinition[] {
  return [...registry.values()];
}

export function getPieceStyle(id?: string): PieceStyleDefinition {
  return (id ? registry.get(id) : undefined) ?? (registry.get(DEFAULT_PIECE_STYLE_ID) as PieceStyleDefinition);
}

[
  classicIvory,
  neoFlat,
  woodBoxwood,
  goldObsidian,
  silverCobalt,
  marbleJade,
  outlineInk,
  rubySapphire,
  emeraldAmethyst,
  amberOnyx,
  minionsPop,
  greekBasalt,
  bloodBowlWaaagh,
  elvishMetal,
  romanGoldTerracotta,
  medievalBronzeIron,
  lotrIvoryObsidian,
  ivoryGoldUndeadMoss,
].forEach(registerPieceStyle);
