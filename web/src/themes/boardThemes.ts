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
    whitePieceMaterial: { kind: 'wood', base: '#efe0bd', accent: '#d8c28f', roughness: 0.4, metalness: 0 },
    blackPieceMaterial: { kind: 'wood', base: '#3a2416', accent: '#241409', roughness: 0.4, metalness: 0 },
    lightingPreset: 'studio-warm', environmentBg: '#1c1510', boardBevelHeight: 0.35,
  },
};

const tournamentMarble: BoardThemeDefinition = {
  id: 'tournament-marble',
  name: 'Marbre de Tournoi',
  description: 'Marbre blanc et vert foncé, reflets satinés.',
  palette2d: {
    lightSquare: '#ece9e1', darkSquare: '#5d7f68', frameBg: '#2a3a31',
    coordLight: '#5d7f68', coordDark: '#ece9e1',
    lastMoveHighlight: 'rgba(250, 204, 21, 0.45)', legalMoveDot: 'rgba(15, 30, 20, 0.35)', checkHighlight: 'rgba(220, 38, 38, 0.65)',
  },
  scene3d: {
    lightSquareMaterial: { kind: 'marble', base: '#efece4', accent: '#c9c4b8', roughness: 0.25, metalness: 0.05 },
    darkSquareMaterial: { kind: 'marble', base: '#4f7a62', accent: '#2f4d3c', roughness: 0.25, metalness: 0.05 },
    frameMaterial: { kind: 'marble', base: '#26352c', accent: '#16211a', roughness: 0.3, metalness: 0.05 },
    whitePieceMaterial: { kind: 'marble', base: '#f4f1ea', accent: '#d6d1c4', roughness: 0.2, metalness: 0.05 },
    blackPieceMaterial: { kind: 'marble', base: '#1f2a24', accent: '#101814', roughness: 0.2, metalness: 0.1 },
    lightingPreset: 'tournament-crisp', environmentBg: '#e9eef0', boardBevelHeight: 0.3,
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
    whitePieceMaterial: { kind: 'metal', base: '#e8d9a8', accent: '#cdb877', roughness: 0.3, metalness: 0.7 },
    blackPieceMaterial: { kind: 'slate', base: '#15181c', accent: '#0b0d0f', roughness: 0.35, metalness: 0.3 },
    lightingPreset: 'slate-dramatic', environmentBg: '#0b0d10', boardBevelHeight: 0.3,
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

[walnutMaple, tournamentMarble, slateBrass].forEach(registerBoardTheme);
