import type { PieceType } from '@rcg/shared';
import { sprite2dParts } from './pieceProfiles';
import {
  ART_DECO_SET,
  BAUHAUS_SET,
  GOTHIC_MEDIEVAL_SET,
  MINIMAL_FLAT_SET,
  PIXEL_RETRO_SET,
  TOURNAMENT_MERIDA_SET,
} from './pieceModels2dSets';
import {
  GRAND_CERCLE_LUXE_SET,
  IMPERIAL_REGENCE_SET,
  VENETIAN_BAROQUE_SET,
} from './pieceModels2dLuxurySets';

export interface PieceSprite2dGeometry {
  paths: string[];
  circles?: Array<{ cx: number; cy: number; r: number }>;
  lines?: Array<{ x1: number; y1: number; x2: number; y2: number; w: number }>;
  accentPaths?: string[];
  accentCircles?: Array<{ cx: number; cy: number; r: number }>;
  crispEdges?: boolean;
}

export interface PieceModel2dDefinition {
  id: string;
  name: string;
  description: string;
  getGeometry: (type: PieceType) => PieceSprite2dGeometry;
}

export const DEFAULT_PIECE_MODEL_2D_ID = 'staunton-classic';

const stauntonCache = new Map<PieceType, PieceSprite2dGeometry>();

function getStauntonClassicGeometry(type: PieceType): PieceSprite2dGeometry {
  let geom = stauntonCache.get(type);
  if (!geom) {
    const p = sprite2dParts(type);
    geom = {
      paths: p.paths,
      circles: p.circles,
      lines: p.lines,
      accentCircles: type === 'n' ? [{ cx: 0.54 - 0.108, cy: 0.95 - 0.7 * 0.68, r: 0.018 }] : undefined,
    };
    stauntonCache.set(type, geom);
  }
  return geom;
}

const MODELS_2D: readonly PieceModel2dDefinition[] = [
  {
    id: 'staunton-classic',
    name: 'Staunton classique',
    description: 'Silhouettes Staunton dérivées des profils de révolution 3D.',
    getGeometry: getStauntonClassicGeometry,
  },
  {
    id: 'imperial-regence',
    name: 'Régence Impériale',
    description: 'Haute joaillerie parisienne, collerettes moulurées et couronnes perlées.',
    getGeometry: (t) => IMPERIAL_REGENCE_SET[t],
  },
  {
    id: 'grand-cercle-luxe',
    name: 'Grand Cercle (Orfèvrerie)',
    description: 'Luxe contemporain architectural, socles à gradins et facettes incrustées.',
    getGeometry: (t) => GRAND_CERCLE_LUXE_SET[t],
  },
  {
    id: 'venetian-baroque',
    name: 'Vénitien Baroque',
    description: 'Amphores baroques, créneaux vénitiens, mitre cathédrale et croix impériale.',
    getGeometry: (t) => VENETIAN_BAROQUE_SET[t],
  },
  {
    id: 'tournament-merida',
    name: 'Tournoi (Merida)',
    description: 'Style tournoi traditionnel aux bases larges et silhouettes expressives.',
    getGeometry: (t) => TOURNAMENT_MERIDA_SET[t],
  },
  {
    id: 'bauhaus',
    name: 'Bauhaus géométrique',
    description: 'Formes pures modernistes inspirées du jeu Bauhaus de 1924.',
    getGeometry: (t) => BAUHAUS_SET[t],
  },
  {
    id: 'minimal-flat',
    name: 'Minimaliste',
    description: 'Icônes épurées haute lisibilité pour les parties rapides.',
    getGeometry: (t) => MINIMAL_FLAT_SET[t],
  },
  {
    id: 'gothic-medieval',
    name: 'Médiéval gothique',
    description: 'Silhouettes élancées en ogive, créneaux pointus et héraldique.',
    getGeometry: (t) => GOTHIC_MEDIEVAL_SET[t],
  },
  {
    id: 'art-deco',
    name: 'Art Déco',
    description: 'Ziggourats à gradins, rayons solaires et lignes géométriques 1920.',
    getGeometry: (t) => ART_DECO_SET[t],
  },
  {
    id: 'pixel-retro',
    name: 'Rétro Pixel',
    description: 'Sprites 8-bit nets sur grille 16×16.',
    getGeometry: (t) => PIXEL_RETRO_SET[t],
  },
];

const MODEL_2D_MAP = new Map<string, PieceModel2dDefinition>(MODELS_2D.map((m) => [m.id, m]));

export function listPieceModels2d(): PieceModel2dDefinition[] {
  return [...MODELS_2D];
}

export function getPieceModel2d(id?: string): PieceModel2dDefinition {
  return (id ? MODEL_2D_MAP.get(id) : undefined) ?? (MODELS_2D[0] as PieceModel2dDefinition);
}
