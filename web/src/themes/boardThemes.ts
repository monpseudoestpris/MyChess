import type { BoardThemeDefinition } from '@rcg/shared';

const walnutMaple: BoardThemeDefinition = {
  id: 'walnut-maple',
  name: 'Noyer & Érable',
  description: 'Bois classique, tons chauds.',
  palette2d: {
    lightSquare: '#e8d3a8', darkSquare: '#a9754a', frameBg: '#4a2f1b',
    coordLight: '#a9754a', coordDark: '#e8d3a8',
    lastMoveHighlight: 'rgba(255, 214, 10, 0.45)', legalMoveDot: 'rgba(30, 20, 10, 0.35)', checkHighlight: 'rgba(220, 38, 38, 0.65)',
  },
  scene3d: {
    lightSquareMaterial: { kind: 'wood', base: '#e6cf9f', accent: '#c9a96a', roughness: 0.55, metalness: 0 },
    darkSquareMaterial: { kind: 'wood', base: '#8a5a34', accent: '#5e3a1e', roughness: 0.55, metalness: 0 },
    frameMaterial: { kind: 'wood', base: '#4a2f1b', accent: '#2f1c0f', roughness: 0.6, metalness: 0 },
    whitePieceMaterial: { kind: 'metal', base: '#e4ddd0', accent: '#b8af9e', roughness: 0.24, metalness: 0.82 },
    blackPieceMaterial: { kind: 'wood', base: '#3a2416', accent: '#241409', roughness: 0.4, metalness: 0 },
    lightingPreset: 'studio-warm', environmentBg: '#1c1510', boardBevelHeight: 0.35,
  },
};

const tournamentMarble: BoardThemeDefinition = {
  id: 'tournament-marble',
  name: 'Marbre de Tournoi',
  description: 'Marbre blanc et vert foncé, reflets satinés.',
  palette2d: {
    lightSquare: '#dedbcf', darkSquare: '#5d7f68', frameBg: '#2a3a31',
    coordLight: '#5d7f68', coordDark: '#ece9e1',
    lastMoveHighlight: 'rgba(250, 204, 21, 0.45)', legalMoveDot: 'rgba(15, 30, 20, 0.35)', checkHighlight: 'rgba(220, 38, 38, 0.65)',
  },
  scene3d: {
    lightSquareMaterial: { kind: 'marble', base: '#cfd5cc', accent: '#aeb6ab', roughness: 0.25, metalness: 0.05 },
    darkSquareMaterial: { kind: 'marble', base: '#4f7a62', accent: '#2f4d3c', roughness: 0.25, metalness: 0.05 },
    frameMaterial: { kind: 'marble', base: '#26352c', accent: '#16211a', roughness: 0.3, metalness: 0.05 },
    whitePieceMaterial: { kind: 'metal', base: '#dce3ea', accent: '#a8b4c0', roughness: 0.22, metalness: 0.85 },
    blackPieceMaterial: { kind: 'marble', base: '#1f2a24', accent: '#101814', roughness: 0.2, metalness: 0.1 },
    lightingPreset: 'tournament-crisp', environmentBg: '#222c2e', boardBevelHeight: 0.3,
  },
};

const slateBrass: BoardThemeDefinition = {
  id: 'slate-brass',
  name: 'Ardoise & Laiton',
  description: 'Studio sombre, haute lisibilité.',
  palette2d: {
    lightSquare: '#8d96a0', darkSquare: '#3b434c', frameBg: '#16191d',
    coordLight: '#3b434c', coordDark: '#b7bec6',
    lastMoveHighlight: 'rgba(212, 175, 55, 0.5)', legalMoveDot: 'rgba(212, 175, 55, 0.55)', checkHighlight: 'rgba(239, 68, 68, 0.7)',
  },
  scene3d: {
    lightSquareMaterial: { kind: 'slate', base: '#8d96a0', accent: '#6f7881', roughness: 0.7, metalness: 0.05 },
    darkSquareMaterial: { kind: 'slate', base: '#353c44', accent: '#22272d', roughness: 0.7, metalness: 0.05 },
    frameMaterial: { kind: 'metal', base: '#b08d3c', accent: '#8a6c24', roughness: 0.35, metalness: 0.85 },
    whitePieceMaterial: { kind: 'metal', base: '#e8d9a8', accent: '#c5b070', roughness: 0.25, metalness: 0.82 },
    blackPieceMaterial: { kind: 'plain', base: '#16181b', roughness: 0.28, metalness: 0.35 },
    lightingPreset: 'slate-dramatic', environmentBg: '#0b0d10', boardBevelHeight: 0.3,
  },
};

const mahoganyIvory: BoardThemeDefinition = {
  id: 'mahogany-ivory',
  name: 'Acajou & Ivoire',
  description: 'Bois rouge profond et ivoire crème, ambiance club.',
  palette2d: {
    lightSquare: '#f2e6cf', darkSquare: '#7c3428', frameBg: '#3a1410',
    coordLight: '#7c3428', coordDark: '#f2e6cf',
    lastMoveHighlight: 'rgba(250, 204, 21, 0.45)', legalMoveDot: 'rgba(30, 10, 8, 0.38)', checkHighlight: 'rgba(239, 68, 68, 0.7)',
  },
  scene3d: {
    lightSquareMaterial: { kind: 'wood', base: '#efe1c6', accent: '#d6be96', roughness: 0.48, metalness: 0 },
    darkSquareMaterial: { kind: 'wood', base: '#752d22', accent: '#4a1811', roughness: 0.45, metalness: 0 },
    frameMaterial: { kind: 'wood', base: '#3d1510', accent: '#220a07', roughness: 0.5, metalness: 0 },
    whitePieceMaterial: { kind: 'plain', base: '#f3ead8', roughness: 0.28, metalness: 0.05 },
    blackPieceMaterial: { kind: 'wood', base: '#2b120d', accent: '#160805', roughness: 0.35, metalness: 0 },
    lightingPreset: 'studio-warm', environmentBg: '#190e0c', boardBevelHeight: 0.35,
  },
};

const tournamentGreen: BoardThemeDefinition = {
  id: 'tournament-green',
  name: 'Tournoi FIDE',
  description: 'Vert émeraude mat et crème, lisibilité maximale.',
  palette2d: {
    lightSquare: '#eeeed2', darkSquare: '#769656', frameBg: '#2b3a22',
    coordLight: '#769656', coordDark: '#eeeed2',
    lastMoveHighlight: 'rgba(246, 246, 105, 0.6)', legalMoveDot: 'rgba(20, 35, 15, 0.35)', checkHighlight: 'rgba(220, 38, 38, 0.65)',
  },
  scene3d: {
    lightSquareMaterial: { kind: 'plain', base: '#ececd0', roughness: 0.65, metalness: 0 },
    darkSquareMaterial: { kind: 'plain', base: '#6f8f50', roughness: 0.65, metalness: 0 },
    frameMaterial: { kind: 'wood', base: '#2d3b24', accent: '#1b2615', roughness: 0.6, metalness: 0 },
    whitePieceMaterial: { kind: 'plain', base: '#f4f2ea', roughness: 0.35, metalness: 0 },
    blackPieceMaterial: { kind: 'plain', base: '#222620', roughness: 0.35, metalness: 0 },
    lightingPreset: 'tournament-crisp', environmentBg: '#141c14', boardBevelHeight: 0.25,
  },
};

const oceanCobalt: BoardThemeDefinition = {
  id: 'ocean-cobalt',
  name: 'Océan & Cobalt',
  description: 'Bleu ardoise profond et brume claire, style moderne.',
  palette2d: {
    lightSquare: '#dee3e6', darkSquare: '#5e819d', frameBg: '#1c2b3a',
    coordLight: '#5e819d', coordDark: '#dee3e6',
    lastMoveHighlight: 'rgba(56, 189, 248, 0.45)', legalMoveDot: 'rgba(15, 35, 55, 0.35)', checkHighlight: 'rgba(239, 68, 68, 0.7)',
  },
  scene3d: {
    lightSquareMaterial: { kind: 'slate', base: '#d9e0e6', accent: '#bcc6cf', roughness: 0.45, metalness: 0.05 },
    darkSquareMaterial: { kind: 'slate', base: '#4d7190', accent: '#335069', roughness: 0.45, metalness: 0.08 },
    frameMaterial: { kind: 'slate', base: '#1a2938', accent: '#0f1a24', roughness: 0.5, metalness: 0.1 },
    whitePieceMaterial: { kind: 'metal', base: '#e6edf5', accent: '#b7c6d6', roughness: 0.24, metalness: 0.75 },
    blackPieceMaterial: { kind: 'slate', base: '#182433', accent: '#0d1520', roughness: 0.3, metalness: 0.2 },
    lightingPreset: 'tournament-crisp', environmentBg: '#0d1620', boardBevelHeight: 0.3,
  },
};

const emeraldOak: BoardThemeDefinition = {
  id: 'emerald-oak',
  name: 'Chêne & Émeraude',
  description: 'Bois blond naturel et vert forêt profond.',
  palette2d: {
    lightSquare: '#e6d8b8', darkSquare: '#2f604b', frameBg: '#183328',
    coordLight: '#2f604b', coordDark: '#e6d8b8',
    lastMoveHighlight: 'rgba(250, 204, 21, 0.45)', legalMoveDot: 'rgba(12, 34, 24, 0.4)', checkHighlight: 'rgba(220, 38, 38, 0.65)',
  },
  scene3d: {
    lightSquareMaterial: { kind: 'wood', base: '#e2d2ae', accent: '#c4af82', roughness: 0.55, metalness: 0 },
    darkSquareMaterial: { kind: 'wood', base: '#2c5c47', accent: '#1c3e2f', roughness: 0.5, metalness: 0 },
    frameMaterial: { kind: 'wood', base: '#193529', accent: '#0e2119', roughness: 0.55, metalness: 0 },
    whitePieceMaterial: { kind: 'wood', base: '#ede0c2', accent: '#d2be94', roughness: 0.4, metalness: 0 },
    blackPieceMaterial: { kind: 'wood', base: '#1a2b23', accent: '#0d1813', roughness: 0.38, metalness: 0 },
    lightingPreset: 'studio-warm', environmentBg: '#0f1a15', boardBevelHeight: 0.32,
  },
};

const obsidianGold: BoardThemeDefinition = {
  id: 'obsidian-gold',
  name: 'Obsidienne & Or',
  description: 'Marbre fumé sombre, noir volcanique et cadre doré.',
  palette2d: {
    lightSquare: '#6f6c66', darkSquare: '#282624', frameBg: '#141312',
    coordLight: '#282624', coordDark: '#c9a24a',
    lastMoveHighlight: 'rgba(201, 162, 74, 0.52)', legalMoveDot: 'rgba(232, 198, 112, 0.6)', checkHighlight: 'rgba(239, 68, 68, 0.72)',
  },
  scene3d: {
    lightSquareMaterial: { kind: 'marble', base: '#75716b', accent: '#59554f', roughness: 0.25, metalness: 0.1 },
    darkSquareMaterial: { kind: 'marble', base: '#22201e', accent: '#121110', roughness: 0.22, metalness: 0.15 },
    frameMaterial: { kind: 'metal', base: '#c49b3e', accent: '#8e6d22', roughness: 0.28, metalness: 0.88 },
    whitePieceMaterial: { kind: 'metal', base: '#e9cf86', accent: '#c09e48', roughness: 0.22, metalness: 0.88 },
    blackPieceMaterial: { kind: 'marble', base: '#161514', accent: '#090808', roughness: 0.18, metalness: 0.25 },
    lightingPreset: 'slate-dramatic', environmentBg: '#090807', boardBevelHeight: 0.34,
  },
};

const cherrySand: BoardThemeDefinition = {
  id: 'cherry-sand',
  name: 'Cerisier & Sable',
  description: 'Tons chauds cuivrés et sable doux.',
  palette2d: {
    lightSquare: '#f4e3ce', darkSquare: '#b86b52', frameBg: '#52291e',
    coordLight: '#b86b52', coordDark: '#f4e3ce',
    lastMoveHighlight: 'rgba(251, 191, 36, 0.48)', legalMoveDot: 'rgba(55, 22, 14, 0.35)', checkHighlight: 'rgba(220, 38, 38, 0.65)',
  },
  scene3d: {
    lightSquareMaterial: { kind: 'wood', base: '#f0dec6', accent: '#d8be9e', roughness: 0.52, metalness: 0 },
    darkSquareMaterial: { kind: 'wood', base: '#b0644b', accent: '#854531', roughness: 0.5, metalness: 0 },
    frameMaterial: { kind: 'wood', base: '#542a1e', accent: '#361810', roughness: 0.55, metalness: 0 },
    whitePieceMaterial: { kind: 'wood', base: '#f4e8d6', accent: '#d6c1a3', roughness: 0.38, metalness: 0 },
    blackPieceMaterial: { kind: 'wood', base: '#3d1d15', accent: '#240f0a', roughness: 0.38, metalness: 0 },
    lightingPreset: 'studio-warm', environmentBg: '#1d120f', boardBevelHeight: 0.32,
  },
};

const duskMirror: BoardThemeDefinition = {
  id: 'dusk-mirror',
  name: 'Dusk Mirror (Cristal)',
  description: 'Cristal noir fumé, facettes biseautées et halo rubis (Morph Chess)',
  palette2d: {
    lightSquare: '#453e4c', darkSquare: '#1d1824', frameBg: '#0c0910',
    coordLight: '#c8b8d6', coordDark: '#7e6a92',
    lastMoveHighlight: 'rgba(239, 68, 68, 0.38)', legalMoveDot: 'rgba(244, 114, 182, 0.45)', checkHighlight: 'rgba(220, 38, 38, 0.72)',
  },
  scene3d: {
    lightSquareMaterial: { kind: 'slate', base: '#3e3645', accent: '#564b60', roughness: 0.14, metalness: 0.25 },
    darkSquareMaterial: { kind: 'slate', base: '#18141f', accent: '#271e30', roughness: 0.12, metalness: 0.3 },
    frameMaterial: { kind: 'slate', base: '#120e18', accent: '#2b1420', roughness: 0.18, metalness: 0.35 },
    whitePieceMaterial: { kind: 'marble', base: '#f0e9df', accent: '#d9cfc0', roughness: 0.2, metalness: 0.05 },
    blackPieceMaterial: { kind: 'slate', base: '#212536', accent: '#363c54', roughness: 0.22, metalness: 0.2 },
    lightingPreset: 'slate-dramatic', environmentBg: '#0a0b12', boardBevelHeight: 0.3,
    customBoard3d: 'dusk-mirror',
  },
};

const midnightSilver: BoardThemeDefinition = {
  id: 'midnight-silver',
  name: 'Midnight Silver (Marbre)',
  description: 'Pierre bleu nuit, incrustations d’argent et cabochons dorés (Morph Chess)',
  palette2d: {
    lightSquare: '#647694', darkSquare: '#232f48', frameBg: '#121928',
    coordLight: '#cbd5e1', coordDark: '#7487a8',
    lastMoveHighlight: 'rgba(212, 175, 55, 0.38)', legalMoveDot: 'rgba(226, 232, 240, 0.42)', checkHighlight: 'rgba(220, 38, 38, 0.72)',
  },
  scene3d: {
    lightSquareMaterial: { kind: 'marble', base: '#5f708d', accent: '#7c8fae', roughness: 0.2, metalness: 0.12 },
    darkSquareMaterial: { kind: 'marble', base: '#222d44', accent: '#344464', roughness: 0.18, metalness: 0.15 },
    frameMaterial: { kind: 'slate', base: '#182135', accent: '#8c9bb5', roughness: 0.25, metalness: 0.45 },
    whitePieceMaterial: { kind: 'marble', base: '#eceef5', accent: '#cfd6e4', roughness: 0.22, metalness: 0.08 },
    blackPieceMaterial: { kind: 'metal', base: '#1c2333', accent: '#3c4a6b', roughness: 0.26, metalness: 0.4 },
    lightingPreset: 'slate-dramatic', environmentBg: '#0e1320', boardBevelHeight: 0.34,
    customBoard3d: 'midnight-silver',
  },
};

const acropolisRoman: BoardThemeDefinition = {
  id: 'acropolis-roman',
  name: 'Acropole Romaine (3D)',
  description: 'Diorama 3D en marbre blanc, temples à colonnes, ruines, statues et cases or & terre cuite.',
  palette2d: {
    lightSquare: '#e0b84c', darkSquare: '#9c432b', frameBg: '#d8d2c6',
    coordLight: '#6e2816', coordDark: '#fff1c2',
    lastMoveHighlight: 'rgba(255, 224, 102, 0.5)', legalMoveDot: 'rgba(35, 16, 10, 0.38)', checkHighlight: 'rgba(220, 38, 38, 0.72)',
  },
  scene3d: {
    lightSquareMaterial: { kind: 'metal', base: '#dfb544', accent: '#b48820', roughness: 0.28, metalness: 0.78 },
    darkSquareMaterial: { kind: 'slate', base: '#9e4229', accent: '#6e2816', roughness: 0.62, metalness: 0.06 },
    frameMaterial: { kind: 'marble', base: '#efece5', accent: '#d8d3c8', roughness: 0.76, metalness: 0.02 },
    whitePieceMaterial: { kind: 'metal', base: '#dfb446', accent: '#9e7418', roughness: 0.24, metalness: 0.88 },
    blackPieceMaterial: { kind: 'slate', base: '#9b3d26', accent: '#5e2012', roughness: 0.56, metalness: 0.14 },
    lightingPreset: 'studio-warm', environmentBg: '#1c140e', boardBevelHeight: 0.34,
    customBoard3d: 'acropolis-roman',
  },
};

const medievalFortress: BoardThemeDefinition = {
  id: 'medieval-fortress',
  name: 'Citadelle Médiévale (3D)',
  description: 'Forteresse gothique en pierre sombre crénelée, mâchicoulis, contreforts et fenêtres ogivales.',
  palette2d: {
    lightSquare: '#7d8288', darkSquare: '#3a3e45', frameBg: '#23262b',
    coordLight: '#23262b', coordDark: '#cfd4da',
    lastMoveHighlight: 'rgba(212, 175, 55, 0.45)', legalMoveDot: 'rgba(220, 226, 234, 0.45)', checkHighlight: 'rgba(220, 38, 38, 0.72)',
  },
  scene3d: {
    lightSquareMaterial: { kind: 'slate', base: '#7d8288', accent: '#5a5f66', roughness: 0.62, metalness: 0.06 },
    darkSquareMaterial: { kind: 'slate', base: '#3a3e45', accent: '#23262b', roughness: 0.58, metalness: 0.08 },
    frameMaterial: { kind: 'slate', base: '#4a4e54', accent: '#2e3136', roughness: 0.72, metalness: 0.08 },
    whitePieceMaterial: { kind: 'metal', base: '#9c7a54', accent: '#5c4228', roughness: 0.34, metalness: 0.82 },
    blackPieceMaterial: { kind: 'metal', base: '#3b424c', accent: '#181c22', roughness: 0.30, metalness: 0.86 },
    lightingPreset: 'slate-dramatic', environmentBg: '#191a1c', boardBevelHeight: 0.34,
    customBoard3d: 'medieval-fortress',
  },
};

const middleEarthMordor: BoardThemeDefinition = {
  id: 'middle-earth-mordor',
  name: 'Terre du Milieu (3D)',
  description: 'Marbre ambre & obsidienne, liseré ardent de l’Anneau, Barad-dûr à l’Œil de feu & Montagne du Destin.',
  palette2d: {
    lightSquare: '#cbb282', darkSquare: '#241c18', frameBg: '#120d0a',
    coordLight: '#241c18', coordDark: '#e09b2d',
    lastMoveHighlight: 'rgba(255, 140, 26, 0.48)', legalMoveDot: 'rgba(224, 155, 45, 0.55)', checkHighlight: 'rgba(220, 38, 38, 0.75)',
  },
  scene3d: {
    lightSquareMaterial: { kind: 'marble', base: '#cbb282', accent: '#8c6d3e', roughness: 0.24, metalness: 0.18 },
    darkSquareMaterial: { kind: 'marble', base: '#1c1816', accent: '#3b2416', roughness: 0.20, metalness: 0.28 },
    frameMaterial: { kind: 'slate', base: '#1a1715', accent: '#0c0a09', roughness: 0.58, metalness: 0.22 },
    whitePieceMaterial: { kind: 'marble', base: '#dfc28a', accent: '#a68246', roughness: 0.40, metalness: 0.16 },
    blackPieceMaterial: { kind: 'metal', base: '#26262a', accent: '#0d0d10', roughness: 0.24, metalness: 0.82 },
    lightingPreset: 'slate-dramatic', environmentBg: '#0d0908', boardBevelHeight: 0.36,
    customBoard3d: 'middle-earth-mordor',
  },
};

const studyDesk: BoardThemeDefinition = {
  id: 'study-desk',
  name: 'Bureau d’Étude (3D)',
  description: 'Bureau en bois chaleureux avec pot de fleur, pot à stylos, carnet, mug de café, livres & lampe de banquier.',
  palette2d: {
    lightSquare: '#ebd6ad', darkSquare: '#7c4b27', frameBg: '#422512',
    coordLight: '#7c4b27', coordDark: '#ebd6ad',
    lastMoveHighlight: 'rgba(250, 204, 21, 0.45)', legalMoveDot: 'rgba(30, 18, 10, 0.35)', checkHighlight: 'rgba(220, 38, 38, 0.68)',
  },
  scene3d: {
    lightSquareMaterial: { kind: 'wood', base: '#ebd6ad', accent: '#cbb07c', roughness: 0.44, metalness: 0.02 },
    darkSquareMaterial: { kind: 'wood', base: '#7c4b27', accent: '#4d2b12', roughness: 0.42, metalness: 0.02 },
    frameMaterial: { kind: 'wood', base: '#422512', accent: '#261307', roughness: 0.46, metalness: 0.02 },
    whitePieceMaterial: { kind: 'wood', base: '#f0e2c4', accent: '#d1ba8e', roughness: 0.38, metalness: 0 },
    blackPieceMaterial: { kind: 'wood', base: '#382012', accent: '#201008', roughness: 0.36, metalness: 0 },
    lightingPreset: 'studio-warm', environmentBg: '#1c1510', boardBevelHeight: 0.32,
    customBoard3d: 'study-desk',
  },
};

const registry = new Map<string, BoardThemeDefinition>();

/** Point d'extension : enregistrer un nouveau plateau suffit à le rendre disponible en 2D et 3D. */
export function registerBoardTheme(theme: BoardThemeDefinition): void {
  registry.set(theme.id, theme);
}

export function listBoardThemes(): BoardThemeDefinition[] { return [...registry.values()]; }

export function getBoardTheme(id: string): BoardThemeDefinition {
  return registry.get(id) ?? (registry.get('walnut-maple') as BoardThemeDefinition);
}

[
  walnutMaple,
  tournamentMarble,
  slateBrass,
  mahoganyIvory,
  tournamentGreen,
  oceanCobalt,
  emeraldOak,
  obsidianGold,
  cherrySand,
  duskMirror,
  midnightSilver,
  acropolisRoman,
  medievalFortress,
  middleEarthMordor,
  studyDesk,
].forEach(registerBoardTheme);
