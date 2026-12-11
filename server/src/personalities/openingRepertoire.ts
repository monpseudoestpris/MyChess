import path from 'node:path';
import type { TemperamentTag } from '@rcg/shared';

export type OpeningSide = 'w' | 'b' | 'both';

export interface OpeningRepertoireEntry {
  readonly side: OpeningSide;
  readonly lines: readonly (readonly string[])[];
}

export interface RepertoirePick {
  readonly uci: string;
  readonly openingLabel: string;
}

export interface MatchRepertoirePlan {
  readonly source: 'favorite' | 'temperament';
  readonly temperamentTag?: TemperamentTag;
  readonly openings: readonly string[];
  readonly maxPlies: number;
}

const STANDARD_START_FEN_PREFIX = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -';

function normalizeOpeningKey(label: string): string {
  return label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, "'")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const CANONICAL_REPERTOIRE: Readonly<Record<string, OpeningRepertoireEntry>> = {
  // ---- Ouvertures & attaques des Blancs ('w') ----
  attaque_anglaise: {
    side: 'w',
    lines: [
      ['e2e4', 'c7c5', 'g1f3', 'd7d6', 'd2d4', 'c5d4', 'f3d4', 'g8f6', 'b1c3', 'a7a6', 'c1e3', 'e7e5'],
      ['e2e4', 'c7c5', 'g1f3', 'd7d6', 'd2d4', 'c5d4', 'f3d4', 'g8f6', 'b1c3', 'a7a6', 'f2f3', 'e7e6'],
    ],
  },
  attaque_fried_liver: {
    side: 'w',
    lines: [
      ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6', 'f3g5', 'd7d5', 'e4d5', 'f6d5', 'g5f7'],
      ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6', 'f3g5', 'd7d5', 'e4d5', 'c6a5', 'c4b5'],
    ],
  },
  attaque_grand_prix: {
    side: 'w',
    lines: [
      ['e2e4', 'c7c5', 'b1c3', 'b8c6', 'f2f4', 'g7g6', 'g1f3', 'f8g7', 'f1b5'],
      ['e2e4', 'c7c5', 'f2f4', 'd7d5', 'e4d5', 'g8f6', 'f1b5'],
    ],
  },
  attaque_grob: {
    side: 'w',
    lines: [
      ['g2g4', 'd7d5', 'f1g2', 'c8g4', 'c2c4'],
      ['g2g4', 'e7e5', 'f1g2', 'd7d5', 'c2c4'],
    ],
  },
  attaque_keres: {
    side: 'w',
    lines: [
      ['e2e4', 'c7c5', 'g1f3', 'e7e6', 'd2d4', 'c5d4', 'f3d4', 'g8f6', 'b1c3', 'd7d6', 'g2g4'],
      ['e2e4', 'c7c5', 'g1f3', 'd7d6', 'd2d4', 'c5d4', 'f3d4', 'g8f6', 'b1c3', 'e7e6', 'g2g4'],
    ],
  },
  attaque_nimzo_larsen: {
    side: 'w',
    lines: [
      ['b2b3', 'e7e5', 'c1b2', 'b8c6', 'e2e3', 'g8f6', 'f1b5'],
      ['b2b3', 'd7d5', 'c1b2', 'g8f6', 'e2e3', 'e7e6', 'f2f4'],
    ],
  },
  debut_anderssen: {
    side: 'w',
    lines: [
      ['a2a3', 'e7e5', 'c2c4', 'g8f6', 'b1c3'],
      ['a2a3', 'd7d5', 'g1f3', 'g8f6', 'e2e3'],
    ],
  },
  ouverture_anglaise: {
    side: 'w',
    lines: [
      ['c2c4', 'e7e5', 'b1c3', 'g8f6', 'g1f3', 'b8c6', 'g2g3'],
      ['c2c4', 'g8f6', 'b1c3', 'e7e6', 'g1f3', 'd7d5', 'd2d4'],
      ['c2c4', 'c7c5', 'b1c3', 'b8c6', 'g2g3', 'g7g6', 'f1g2'],
    ],
  },
  debut_bird: {
    side: 'w',
    lines: [
      ['f2f4', 'd7d5', 'g1f3', 'g8f6', 'e2e3', 'g7g6', 'f1e2'],
      ['f2f4', 'e7e5', 'f4e5', 'd7d6', 'e5d6', 'f8d6', 'g1f3'],
    ],
  },
  ouverture_reti: {
    side: 'w',
    lines: [
      ['g1f3', 'd7d5', 'c2c4', 'e7e6', 'g2g3', 'g8f6', 'f1g2'],
      ['g1f3', 'd7d5', 'g2g3', 'g8f6', 'f1g2', 'c7c6', 'e1g1'],
      ['g1f3', 'g8f6', 'c2c4', 'g7g6', 'b2b4'],
    ],
  },
  debut_sokolski: {
    side: 'w',
    lines: [
      ['b2b4', 'e7e5', 'c1b2', 'f8b4', 'b2e5', 'g8f6'],
      ['b2b4', 'd7d5', 'c1b2', 'g8f6', 'e2e3'],
    ],
  },
  debut_trompowsky: {
    side: 'w',
    lines: [
      ['d2d4', 'g8f6', 'c1g5', 'e7e6', 'e2e4', 'h7h6', 'g5f6'],
      ['d2d4', 'g8f6', 'c1g5', 'd7d5', 'e2e3', 'c7c5', 'g5f6'],
      ['d2d4', 'g8f6', 'c1g5', 'f6e4', 'g5f4'],
    ],
  },
  debut_cavalier: {
    side: 'w',
    lines: [
      ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'c2c3'],
      ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'd2d4', 'e5d4', 'f3d4'],
    ],
  },
  debut_fou: {
    side: 'w',
    lines: [
      ['e2e4', 'e7e5', 'f1c4', 'g8f6', 'd2d3', 'c7c6', 'g1f3'],
      ['e2e4', 'e7e5', 'f1c4', 'f8c5', 'g1f3', 'd7d6', 'c2c3'],
    ],
  },
  est_indienne_petrossian: {
    side: 'w',
    lines: [
      ['d2d4', 'g8f6', 'c2c4', 'g7g6', 'b1c3', 'f8g7', 'e2e4', 'd7d6', 'g1f3', 'e8g8', 'f1e2', 'e7e5', 'd4d5'],
    ],
  },
  gambit_dame: {
    side: 'w',
    lines: [
      ['d2d4', 'd7d5', 'c2c4', 'e7e6', 'b1c3', 'g8f6', 'c1g5'],
      ['d2d4', 'd7d5', 'c2c4', 'c7c6', 'g1f3', 'g8f6', 'b1c3'],
      ['d2d4', 'd7d5', 'c2c4', 'd5c4', 'g1f3', 'g8f6', 'e2e3'],
    ],
  },
  gambit_danois: {
    side: 'w',
    lines: [
      ['e2e4', 'e7e5', 'd2d4', 'e5d4', 'c2c3', 'd4c3', 'f1c4', 'c3b2', 'c1b2'],
    ],
  },
  gambit_evans: {
    side: 'w',
    lines: [
      ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'b2b4', 'c5b4', 'c2c3', 'b4a5', 'd2d4'],
    ],
  },
  gambit_muzio: {
    side: 'w',
    lines: [
      ['e2e4', 'e7e5', 'f2f4', 'e5f4', 'g1f3', 'g7g5', 'f1c4', 'g5g4', 'e1g1', 'g4f3', 'd1f3'],
    ],
  },
  gambit_roi: {
    side: 'w',
    lines: [
      ['e2e4', 'e7e5', 'f2f4', 'e5f4', 'g1f3', 'g7g5', 'f1c4'],
      ['e2e4', 'e7e5', 'f2f4', 'e5f4', 'g1f3', 'd7d6', 'd2d4'],
      ['e2e4', 'e7e5', 'f2f4', 'f8c5', 'g1f3', 'd7d6', 'c2c3'],
    ],
  },
  gambit_ecossais: {
    side: 'w',
    lines: [
      ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'd2d4', 'e5d4', 'f1c4', 'f8c5', 'c2c3'],
      ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'd2d4', 'e5d4', 'f1c4', 'g8f6', 'e1g1'],
    ],
  },
  partie_italienne: {
    side: 'w',
    lines: [
      ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'c2c3', 'g8f6', 'd2d3'],
      ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'd2d3', 'g8f6', 'c2c3'],
      ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6', 'd2d3', 'f8c5', 'c2c3'],
    ],
  },
  ouverture_catalane: {
    side: 'w',
    lines: [
      ['d2d4', 'g8f6', 'c2c4', 'e7e6', 'g2g3', 'd7d5', 'f1g2', 'f8e7', 'g1f3'],
      ['d2d4', 'd7d5', 'c2c4', 'e7e6', 'g1f3', 'g8f6', 'g2g3', 'f8e7', 'f1g2'],
    ],
  },
  partie_espagnole: {
    side: 'w',
    lines: [
      ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5a4', 'g8f6', 'e1g1', 'f8e7'],
      ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'g8f6', 'e1g1', 'f6e4', 'd2d4'],
    ],
  },
  partie_espagnole_echange: {
    side: 'w',
    lines: [
      ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5c6', 'd7c6', 'e1g1', 'f7f6', 'd2d4'],
    ],
  },
  partie_viennoise: {
    side: 'w',
    lines: [
      ['e2e4', 'e7e5', 'b1c3', 'g8f6', 'f2f4', 'd7d5', 'f4e5', 'f6e4'],
      ['e2e4', 'e7e5', 'b1c3', 'b8c6', 'f1c4', 'g8f6', 'd2d3'],
    ],
  },
  partie_ecossaise: {
    side: 'w',
    lines: [
      ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'd2d4', 'e5d4', 'f3d4', 'g8f6', 'b1c3'],
      ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'd2d4', 'e5d4', 'f3d4', 'f8c5', 'c1e3'],
    ],
  },
  sicilienne_alapine: {
    side: 'w',
    lines: [
      ['e2e4', 'c7c5', 'c2c3', 'g8f6', 'e4e5', 'f6d5', 'd2d4'],
      ['e2e4', 'c7c5', 'c2c3', 'd7d5', 'e4d5', 'd8d5', 'd2d4'],
    ],
  },
  sicilienne_fermee: {
    side: 'w',
    lines: [
      ['e2e4', 'c7c5', 'b1c3', 'b8c6', 'g2g3', 'g7g6', 'f1g2', 'f8g7', 'd2d3'],
    ],
  },
  sicilienne_ouverte: {
    side: 'w',
    lines: [
      ['e2e4', 'c7c5', 'g1f3', 'd7d6', 'd2d4', 'c5d4', 'f3d4', 'g8f6', 'b1c3'],
      ['e2e4', 'c7c5', 'g1f3', 'b8c6', 'd2d4', 'c5d4', 'f3d4', 'g8f6', 'b1c3'],
      ['e2e4', 'c7c5', 'g1f3', 'e7e6', 'd2d4', 'c5d4', 'f3d4'],
    ],
  },
  sicilienne_rossolimo: {
    side: 'w',
    lines: [
      ['e2e4', 'c7c5', 'g1f3', 'b8c6', 'f1b5', 'g7g6', 'e1g1', 'f8g7'],
      ['e2e4', 'c7c5', 'g1f3', 'b8c6', 'f1b5', 'e7e6', 'e1g1'],
    ],
  },
  systeme_colle: {
    side: 'w',
    lines: [
      ['d2d4', 'd7d5', 'g1f3', 'g8f6', 'e2e3', 'e7e6', 'f1d3', 'c7c5', 'c2c3'],
      ['d2d4', 'g8f6', 'g1f3', 'e7e6', 'e2e3', 'd7d5', 'f1d3', 'c7c5', 'c2c3'],
    ],
  },
  attaque_cavaliers_au_bord: {
    side: 'w',
    lines: [
      ['g1h3', 'd7d5', 'b1a3', 'e7e5', 'c2c3', 'g8f6'],
      ['b1a3', 'e7e5', 'g1h3', 'd7d5', 'f2f3', 'b8c6'],
    ],
  },
  promenade_royale: {
    side: 'w',
    lines: [
      ['e2e4', 'e7e5', 'e1e2', 'g8f6', 'd2d3', 'f8c5'],
      ['e2e4', 'c7c5', 'e1e2', 'b8c6', 'd2d3', 'g8f6'],
      ['f2f3', 'e7e5', 'e1f2', 'd7d5'],
    ],
  },
  sortie_dame_precoce: {
    side: 'w',
    lines: [
      ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g7g6', 'h5f3'],
      ['e2e4', 'c7c5', 'd1h5', 'd7d6', 'f1c4', 'e7e6'],
    ],
  },
  ouverture_du_crabe: {
    side: 'w',
    lines: [
      ['a2a4', 'e7e5', 'h2h4', 'd7d5', 'a1a3', 'g8f6'],
      ['a2a4', 'd7d5', 'h2h4', 'e7e5', 'g2g3', 'g8f6'],
    ],
  },
  systeme_hippopotame: {
    side: 'w',
    lines: [
      ['g2g3', 'd7d5', 'f1g2', 'g8f6', 'd2d3', 'e7e5', 'b2b3', 'b8c6', 'c1b2'],
    ],
  },
  systeme_maroczy: {
    side: 'w',
    lines: [
      ['e2e4', 'c7c5', 'g1f3', 'b8c6', 'd2d4', 'c5d4', 'f3d4', 'g7g6', 'c2c4', 'f8g7', 'c1e3'],
    ],
  },
  systeme_londres: {
    side: 'w',
    lines: [
      ['d2d4', 'd7d5', 'c1f4', 'g8f6', 'e2e3', 'e7e6', 'g1f3', 'c7c5', 'c2c3'],
      ['d2d4', 'g8f6', 'c1f4', 'd7d5', 'e2e3', 'c7c5', 'c2c3'],
      ['d2d4', 'g8f6', 'c1f4', 'g7g6', 'e2e3', 'f8g7', 'g1f3'],
    ],
  },

  // ---- Défenses & contre-gambits des Noirs ('b') ----
  attaque_marshall: {
    side: 'b',
    lines: [
      ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5a4', 'g8f6', 'e1g1', 'f8e7', 'f1e1', 'b7b5', 'a4b3', 'e8g8', 'c2c3', 'd7d5'],
    ],
  },
  defense_alekhine: {
    side: 'b',
    lines: [
      ['e2e4', 'g8f6', 'e4e5', 'f6d5', 'd2d4', 'd7d6', 'g1f3'],
      ['e2e4', 'g8f6', 'b1c3', 'd7d5', 'e4d5', 'f6d5'],
    ],
  },
  defense_benoni: {
    side: 'b',
    lines: [
      ['d2d4', 'g8f6', 'c2c4', 'c7c5', 'd4d5', 'e7e6', 'b1c3', 'e6d5', 'c4d5', 'd7d6'],
      ['d2d4', 'g8f6', 'c2c4', 'e7e6', 'g1f3', 'c7c5', 'd4d5', 'e6d5', 'c4d5', 'd7d6'],
    ],
  },
  defense_caro_kann: {
    side: 'b',
    lines: [
      ['e2e4', 'c7c6', 'd2d4', 'd7d5', 'b1c3', 'd5e4', 'c3e4', 'c8f5'],
      ['e2e4', 'c7c6', 'd2d4', 'd7d5', 'e4e5', 'c8f5', 'g1f3', 'e7e6'],
      ['e2e4', 'c7c6', 'd2d4', 'd7d5', 'e4d5', 'c6d5', 'f1d3', 'b8c6'],
      ['e2e4', 'c7c6', 'g1f3', 'd7d5', 'b1c3', 'c8g4'],
    ],
  },
  defense_est_indienne: {
    side: 'b',
    lines: [
      ['d2d4', 'g8f6', 'c2c4', 'g7g6', 'b1c3', 'f8g7', 'e2e4', 'd7d6', 'g1f3', 'e8g8', 'f1e2', 'e7e5'],
      ['d2d4', 'g8f6', 'g1f3', 'g7g6', 'c2c4', 'f8g7', 'b1c3', 'e8g8', 'e2e4', 'd7d6'],
    ],
  },
  defense_francaise: {
    side: 'b',
    lines: [
      ['e2e4', 'e7e6', 'd2d4', 'd7d5', 'b1c3', 'g8f6', 'c1g5', 'f8e7'],
      ['e2e4', 'e7e6', 'd2d4', 'd7d5', 'e4e5', 'c7c5', 'c2c3', 'b8c6'],
      ['e2e4', 'e7e6', 'd2d4', 'd7d5', 'b1d2', 'c7c5', 'e4d5', 'd8d5'],
      ['e2e4', 'e7e6', 'd2d4', 'd7d5', 'e4d5', 'e6d5', 'g1f3', 'g8f6'],
    ],
  },
  defense_francaise_winawer: {
    side: 'b',
    lines: [
      ['e2e4', 'e7e6', 'd2d4', 'd7d5', 'b1c3', 'f8b4', 'e4e5', 'c7c5', 'a2a3', 'b4c3', 'b2c3', 'g8e7'],
      ['e2e4', 'e7e6', 'd2d4', 'd7d5', 'e4e5', 'c7c5', 'c2c3', 'b8c6'],
    ],
  },
  defense_grunfeld: {
    side: 'b',
    lines: [
      ['d2d4', 'g8f6', 'c2c4', 'g7g6', 'b1c3', 'd7d5', 'c4d5', 'f6d5', 'e2e4', 'd5c3', 'b2c3', 'f8g7'],
      ['d2d4', 'g8f6', 'c2c4', 'g7g6', 'b1c3', 'd7d5', 'g1f3', 'f8g7'],
    ],
  },
  defense_hippopotame: {
    side: 'b',
    lines: [
      ['e2e4', 'g7g6', 'd2d4', 'f8g7', 'b1c3', 'd7d6', 'g1f3', 'e7e6'],
      ['d2d4', 'g7g6', 'c2c4', 'f8g7', 'b1c3', 'd7d6', 'e2e4', 'e7e6'],
    ],
  },
  defense_nimzo_indienne: {
    side: 'b',
    lines: [
      ['d2d4', 'g8f6', 'c2c4', 'e7e6', 'b1c3', 'f8b4', 'e2e3', 'e8g8', 'f1d3', 'd7d5'],
      ['d2d4', 'g8f6', 'c2c4', 'e7e6', 'b1c3', 'f8b4', 'd1c2', 'e8g8'],
      ['d2d4', 'g8f6', 'c2c4', 'e7e6', 'g1f3', 'd7d5'],
    ],
  },
  defense_nimzowitsch: {
    side: 'b',
    lines: [
      ['e2e4', 'b8c6', 'd2d4', 'd7d5', 'e4e5', 'c8f5'],
      ['e2e4', 'b8c6', 'g1f3', 'd7d6', 'd2d4', 'g8f6'],
    ],
  },
  defense_owen: {
    side: 'b',
    lines: [
      ['e2e4', 'b7b6', 'd2d4', 'c8b7', 'f1d3', 'e7e6', 'g1f3', 'g8f6'],
      ['d2d4', 'b7b6', 'c2c4', 'c8b7', 'b1c3', 'e7e6'],
    ],
  },
  defense_petroff: {
    side: 'b',
    lines: [
      ['e2e4', 'e7e5', 'g1f3', 'g8f6', 'f3e5', 'd7d6', 'e5f3', 'f6e4', 'd2d4', 'd6d5'],
      ['e2e4', 'e7e5', 'g1f3', 'g8f6', 'b1c3', 'f8b4'],
    ],
  },
  defense_philidor: {
    side: 'b',
    lines: [
      ['e2e4', 'e7e5', 'g1f3', 'd7d6', 'd2d4', 'e5d4', 'f3d4', 'g8f6', 'b1c3', 'f8e7'],
      ['e2e4', 'e7e5', 'g1f3', 'd7d6', 'f1c4', 'f8e7', 'd2d4', 'g8f6'],
    ],
  },
  defense_scandinave: {
    side: 'b',
    lines: [
      ['e2e4', 'd7d5', 'e4d5', 'd8d5', 'b1c3', 'd5a5', 'd2d4', 'g8f6'],
      ['e2e4', 'd7d5', 'e4d5', 'g8f6', 'd2d4', 'f6d5'],
    ],
  },
  defense_semi_slave: {
    side: 'b',
    lines: [
      ['d2d4', 'd7d5', 'c2c4', 'c7c6', 'g1f3', 'g8f6', 'b1c3', 'e7e6', 'e2e3', 'b8d7'],
      ['d2d4', 'd7d5', 'c2c4', 'e7e6', 'b1c3', 'c7c6', 'g1f3', 'g8f6'],
    ],
  },
  defense_semi_slave_botvinnik: {
    side: 'b',
    lines: [
      ['d2d4', 'd7d5', 'c2c4', 'c7c6', 'g1f3', 'g8f6', 'b1c3', 'e7e6', 'c1g5', 'd5c4', 'e2e4', 'b7b5'],
    ],
  },
  defense_sicilienne: {
    side: 'b',
    lines: [
      ['e2e4', 'c7c5', 'g1f3', 'd7d6', 'd2d4', 'c5d4', 'f3d4', 'g8f6', 'b1c3', 'a7a6'],
      ['e2e4', 'c7c5', 'b1c3', 'b8c6', 'g2g3', 'g7g6'],
      ['e2e4', 'c7c5', 'c2c3', 'g8f6', 'e4e5', 'f6d5'],
    ],
  },
  sicilienne_najdorf: {
    side: 'b',
    lines: [
      ['e2e4', 'c7c5', 'g1f3', 'd7d6', 'd2d4', 'c5d4', 'f3d4', 'g8f6', 'b1c3', 'a7a6', 'c1e3', 'e7e5'],
      ['e2e4', 'c7c5', 'g1f3', 'd7d6', 'd2d4', 'c5d4', 'f3d4', 'g8f6', 'b1c3', 'a7a6', 'f1e2', 'e7e5'],
      ['e2e4', 'c7c5', 'b1c3', 'd7d6', 'g1f3', 'g8f6'],
    ],
  },
  defense_slav_chebanenko: {
    side: 'b',
    lines: [
      ['d2d4', 'd7d5', 'c2c4', 'c7c6', 'g1f3', 'g8f6', 'b1c3', 'a7a6', 'e2e3', 'b7b5'],
    ],
  },
  defense_slave: {
    side: 'b',
    lines: [
      ['d2d4', 'd7d5', 'c2c4', 'c7c6', 'g1f3', 'g8f6', 'b1c3', 'd5c4', 'a2a4', 'c8f5'],
      ['d2d4', 'd7d5', 'c2c4', 'c7c6', 'c4d5', 'c6d5', 'b1c3', 'g8f6'],
    ],
  },
  defense_tarrasch: {
    side: 'b',
    lines: [
      ['d2d4', 'd7d5', 'c2c4', 'e7e6', 'b1c3', 'c7c5', 'c4d5', 'e6d5', 'g1f3', 'b8c6'],
    ],
  },
  defense_deux_cavaliers: {
    side: 'b',
    lines: [
      ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6', 'd2d3', 'f8c5'],
      ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6', 'f3g5', 'd7d5', 'e4d5', 'c6a5'],
    ],
  },
  finale_berlinoise: {
    side: 'b',
    lines: [
      ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'g8f6', 'e1g1', 'f6e4', 'd2d4', 'e4d6', 'b5c6', 'd7c6'],
    ],
  },
  gambit_benko: {
    side: 'b',
    lines: [
      ['d2d4', 'g8f6', 'c2c4', 'c7c5', 'd4d5', 'b7b5', 'c4b5', 'a7a6', 'b5a6', 'g7g6'],
    ],
  },
  gambit_budapest: {
    side: 'b',
    lines: [
      ['d2d4', 'g8f6', 'c2c4', 'e7e5', 'd4e5', 'f6g4', 'g1f3', 'b8c6'],
    ],
  },
  gambit_dame_accepte: {
    side: 'b',
    lines: [
      ['d2d4', 'd7d5', 'c2c4', 'd5c4', 'g1f3', 'g8f6', 'e2e3', 'e7e6', 'f1c4', 'c7c5'],
      ['d2d4', 'd7d5', 'c2c4', 'd5c4', 'e2e4', 'e7e5'],
    ],
  },
  gambit_dame_refuse: {
    side: 'b',
    lines: [
      ['d2d4', 'd7d5', 'c2c4', 'e7e6', 'b1c3', 'g8f6', 'c1g5', 'f8e7', 'e2e3', 'e8g8'],
      ['d2d4', 'd7d5', 'c2c4', 'e7e6', 'g1f3', 'g8f6', 'b1c3', 'f8e7'],
    ],
  },
  gambit_letton: {
    side: 'b',
    lines: [
      ['e2e4', 'e7e5', 'g1f3', 'f7f5', 'f3e5', 'd8f6', 'd2d4', 'd7d6'],
    ],
  },
  partie_espagnole_breyer: {
    side: 'b',
    lines: [
      ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5a4', 'g8f6', 'e1g1', 'f8e7', 'f1e1', 'b7b5'],
    ],
  },
  partie_espagnole_fermee: {
    side: 'b',
    lines: [
      ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5a4', 'g8f6', 'e1g1', 'f8e7', 'f1e1', 'b7b5'],
    ],
  },
  partie_espagnole_ouverte: {
    side: 'b',
    lines: [
      ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5a4', 'g8f6', 'e1g1', 'f6e4', 'd2d4', 'b7b5'],
    ],
  },
  partie_espagnole_zaitsev: {
    side: 'b',
    lines: [
      ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5a4', 'g8f6', 'e1g1', 'f8e7', 'f1e1', 'b7b5'],
    ],
  },
  sicilienne_dragon: {
    side: 'b',
    lines: [
      ['e2e4', 'c7c5', 'g1f3', 'd7d6', 'd2d4', 'c5d4', 'f3d4', 'g8f6', 'b1c3', 'g7g6', 'c1e3', 'f8g7'],
    ],
  },
  sicilienne_dragon_accelere: {
    side: 'b',
    lines: [
      ['e2e4', 'c7c5', 'g1f3', 'b8c6', 'd2d4', 'c5d4', 'f3d4', 'g7g6', 'b1c3', 'f8g7', 'c1e3', 'g8f6'],
    ],
  },
  sicilienne_kan: {
    side: 'b',
    lines: [
      ['e2e4', 'c7c5', 'g1f3', 'e7e6', 'd2d4', 'c5d4', 'f3d4', 'a7a6', 'f1d3', 'g8f6'],
    ],
  },
  sicilienne_sveshnikov: {
    side: 'b',
    lines: [
      ['e2e4', 'c7c5', 'g1f3', 'b8c6', 'd2d4', 'c5d4', 'f3d4', 'g8f6', 'b1c3', 'e7e5', 'd4b5', 'd7d6'],
    ],
  },
  sicilienne_taimanov: {
    side: 'b',
    lines: [
      ['e2e4', 'c7c5', 'g1f3', 'e7e6', 'd2d4', 'c5d4', 'f3d4', 'b8c6', 'b1c3', 'd8c7'],
    ],
  },
  systeme_rubinstein_francaise: {
    side: 'b',
    lines: [
      ['e2e4', 'e7e6', 'd2d4', 'd7d5', 'b1c3', 'd5e4', 'c3e4', 'b8d7', 'g1f3', 'g8f6'],
    ],
  },
  defense_cavaliers_au_bord: {
    side: 'b',
    lines: [
      ['e2e4', 'g8h6', 'd2d4', 'b8a6', 'b1c3', 'c7c6'],
      ['d2d4', 'b8a6', 'e2e4', 'g8h6', 'b1c3', 'c7c6'],
      ['c2c4', 'g8h6', 'd2d4', 'b8a6'],
      ['g1f3', 'b8a6', 'd2d4', 'g8h6'],
    ],
  },
  contre_promenade_royale: {
    side: 'b',
    lines: [
      ['e2e4', 'e7e5', 'g1f3', 'e8e7'],
      ['e2e4', 'e7e5', 'd2d4', 'e8e7'],
      ['e2e4', 'e7e5', 'f1c4', 'e8e7'],
      ['d2d4', 'd7d5', 'c2c4', 'e8d7'],
      ['d2d4', 'd7d5', 'g1f3', 'e8d7'],
    ],
  },
  contre_sortie_dame: {
    side: 'b',
    lines: [
      ['e2e4', 'e7e5', 'g1f3', 'd8f6'],
      ['e2e4', 'e7e5', 'b1c3', 'd8h4'],
      ['e2e4', 'e7e5', 'f1c4', 'd8g5'],
      ['d2d4', 'd7d5', 'c2c4', 'd8d6'],
      ['d2d4', 'd7d5', 'g1f3', 'd8d6'],
    ],
  },
  defense_des_deux_flancs: {
    side: 'b',
    lines: [
      ['e2e4', 'a7a5', 'd2d4', 'h7h5', 'b1c3', 'a8a6'],
      ['d2d4', 'a7a5', 'e2e4', 'h7h5', 'g1f3', 'a8a6'],
      ['c2c4', 'a7a5', 'b1c3', 'h7h5'],
    ],
  },
};

const LABEL_TO_CANONICAL: Readonly<Record<string, keyof typeof CANONICAL_REPERTOIRE>> = {
  'attaque anglaise': 'attaque_anglaise',
  'attaque fried liver': 'attaque_fried_liver',
  'attaque grand prix': 'attaque_grand_prix',
  'attaque grob': 'attaque_grob',
  'attaque keres': 'attaque_keres',
  'attaque marshall espagnole': 'attaque_marshall',
  'attaque nimzo larsen 1 b3': 'attaque_nimzo_larsen',
  'debut anderssen': 'debut_anderssen',
  'debut anglais': 'ouverture_anglaise',
  'debut bird': 'debut_bird',
  'debut reti': 'ouverture_reti',
  'debut sokolski': 'debut_sokolski',
  'debut trompowsky': 'debut_trompowsky',
  'debut du cavalier': 'debut_cavalier',
  'debut du fou': 'debut_fou',
  'defense alekhine': 'defense_alekhine',
  'defense benoni': 'defense_benoni',
  'defense benoni moderne': 'defense_benoni',
  'defense caro kann': 'defense_caro_kann',
  'defense est indienne': 'defense_est_indienne',
  'defense est indienne fermee': 'defense_est_indienne',
  'defense francaise': 'defense_francaise',
  'defense francaise winawer': 'defense_francaise_winawer',
  'defense grunfeld': 'defense_grunfeld',
  'defense hippopotame': 'defense_hippopotame',
  'defense nimzo indienne': 'defense_nimzo_indienne',
  'defense nimzowitsch': 'defense_nimzowitsch',
  'defense owen': 'defense_owen',
  'defense petroff': 'defense_petroff',
  'defense philidor': 'defense_philidor',
  'defense russe': 'defense_petroff',
  'defense scandinave': 'defense_scandinave',
  'defense semi slave': 'defense_semi_slave',
  'defense semi slave botvinnik': 'defense_semi_slave_botvinnik',
  'defense sicilienne': 'defense_sicilienne',
  'defense sicilienne najdorf': 'sicilienne_najdorf',
  'defense slav chebanenko': 'defense_slav_chebanenko',
  'defense slave': 'defense_slave',
  'defense tarrasch': 'defense_tarrasch',
  'defense des deux cavaliers': 'defense_deux_cavaliers',
  'est indienne systeme petrossian': 'est_indienne_petrossian',
  'finale berlinoise': 'finale_berlinoise',
  'gambit benko': 'gambit_benko',
  'gambit budapest': 'gambit_budapest',
  'gambit dame': 'gambit_dame',
  'gambit dame accepte': 'gambit_dame_accepte',
  'gambit dame orthodoxe': 'gambit_dame_refuse',
  'gambit dame refuse': 'gambit_dame_refuse',
  'gambit danois': 'gambit_danois',
  'gambit evans': 'gambit_evans',
  'gambit letton': 'gambit_letton',
  'gambit muzio': 'gambit_muzio',
  'gambit de budapest': 'gambit_budapest',
  'gambit de la dame': 'gambit_dame',
  'gambit du roi': 'gambit_roi',
  'gambit ecossais': 'gambit_ecossais',
  'giuoco piano': 'partie_italienne',
  'ouverture anglaise': 'ouverture_anglaise',
  'ouverture catalane': 'ouverture_catalane',
  'ouverture italienne': 'partie_italienne',
  'ouverture italienne giuoco piano': 'partie_italienne',
  'ouverture reti': 'ouverture_reti',
  'partie espagnole': 'partie_espagnole',
  'partie espagnole ruy lopez': 'partie_espagnole',
  'partie espagnole variante d echange': 'partie_espagnole_echange',
  'partie espagnole breyer': 'partie_espagnole_breyer',
  'partie espagnole classique': 'partie_espagnole',
  'partie espagnole fermee': 'partie_espagnole_fermee',
  'partie espagnole ouverte': 'partie_espagnole_ouverte',
  'partie espagnole zaitsev': 'partie_espagnole_zaitsev',
  'partie italienne': 'partie_italienne',
  'partie philidor': 'defense_philidor',
  'partie viennoise': 'partie_viennoise',
  'partie ecossaise': 'partie_ecossaise',
  'sicilienne alapine': 'sicilienne_alapine',
  'sicilienne dragon': 'sicilienne_dragon',
  'sicilienne dragon accelere': 'sicilienne_dragon_accelere',
  'sicilienne fermee': 'sicilienne_fermee',
  'sicilienne kan': 'sicilienne_kan',
  'sicilienne keres': 'attaque_keres',
  'sicilienne najdorf': 'sicilienne_najdorf',
  'sicilienne ouverte': 'sicilienne_ouverte',
  'sicilienne rossolimo': 'sicilienne_rossolimo',
  'sicilienne sveshnikov': 'sicilienne_sveshnikov',
  'sicilienne taimanov': 'sicilienne_taimanov',
  'systeme colle': 'systeme_colle',
  'systeme hippopotame': 'systeme_hippopotame',
  'systeme maroczy': 'systeme_maroczy',
  'systeme rubinstein francaise': 'systeme_rubinstein_francaise',
  'systeme reti': 'ouverture_reti',
  'systeme de londres': 'systeme_londres',
  'variante d echange espagnole': 'partie_espagnole_echange',
  'attaque des cavaliers au bord': 'attaque_cavaliers_au_bord',
  'defense des cavaliers au bord': 'defense_cavaliers_au_bord',
  'promenade royale 2 re2': 'promenade_royale',
  'contre promenade royale 2 re7': 'contre_promenade_royale',
  'sortie de dame precoce 2 dh5': 'sortie_dame_precoce',
  'contre sortie de dame 2 dh4': 'contre_sortie_dame',
  'ouverture du crabe 1 a4 2 h4': 'ouverture_du_crabe',
  'defense des deux flancs 1 a5 2 h5': 'defense_des_deux_flancs',
};

export const TEMPERAMENT_SECONDARY_OPENINGS: Readonly<
  Record<TemperamentTag, { readonly w: readonly string[]; readonly b: readonly string[] }>
> = {
  agressif: {
    w: ['Gambit du Roi', 'Attaque Grand Prix', 'Gambit Écossais', 'Sicilienne Ouverte', 'Partie Viennoise'],
    b: ['Sicilienne Najdorf', 'Sicilienne Dragon', 'Gambit Benko', 'Défense Est-Indienne'],
  },
  tactique: {
    w: ['Partie Écossaise', 'Attaque Anglaise', 'Attaque Fried Liver', 'Gambit Evans', 'Sicilienne Ouverte'],
    b: ['Défense des Deux Cavaliers', 'Sicilienne Sveshnikov', 'Défense Grünfeld', 'Défense Sicilienne'],
  },
  romantique: {
    w: ['Gambit du Roi', 'Gambit Evans', 'Gambit Danois', 'Partie Italienne', 'Partie Viennoise'],
    b: ['Défense des Deux Cavaliers', 'Défense Philidor', 'Gambit Letton', 'Gambit Budapest'],
  },
  piegeux: {
    w: ['Début Trompowsky', 'Début Bird', 'Attaque Nimzo-Larsen (1.b3)', 'Début Sokolski', 'Attaque Grand Prix'],
    b: ['Gambit Budapest', 'Défense Alekhine', 'Défense Benoni', 'Défense Scandinave', 'Défense Owen'],
  },
  positionnel: {
    w: ['Ouverture Catalane', 'Ouverture Anglaise', 'Gambit Dame', 'Partie Espagnole', 'Ouverture Réti'],
    b: ['Défense Nimzo-Indienne', 'Gambit Dame Refusé', 'Défense Caro-Kann', 'Défense Française'],
  },
  prophylactique: {
    w: ['Ouverture Réti', 'Ouverture Anglaise', 'Système Maroczy', 'Sicilienne Fermée', 'Est-Indienne (système Petrossian)'],
    b: ['Défense Caro-Kann', 'Défense Hippopotame', 'Défense Slave', 'Partie Espagnole Fermée'],
  },
  solide: {
    w: ['Système de Londres', 'Système Colle', 'Sicilienne Alapine', 'Variante d’Échange Espagnole', 'Gambit Dame'],
    b: ['Défense Slave', 'Défense Caro-Kann', 'Défense Petroff', 'Gambit Dame Refusé', 'Finale Berlinoise'],
  },
  universel: {
    w: ['Partie Espagnole', 'Gambit Dame', 'Partie Italienne', 'Ouverture Anglaise', 'Ouverture Catalane'],
    b: ['Défense Sicilienne', 'Gambit Dame Refusé', 'Défense Nimzo-Indienne', 'Défense Française', 'Défense Semi-Slave'],
  },
};

export function resolveOpeningEntry(label: string): OpeningRepertoireEntry | undefined {
  const key = LABEL_TO_CANONICAL[normalizeOpeningKey(label)];
  return key ? CANONICAL_REPERTOIRE[key] : undefined;
}

/**
 * Tire le plan d'ouverture d'une partie pour varier sans trahir le style du personnage :
 * 65 % ouvertures favorites, 20 % ouverture secondaire du `temperamentTag` (filtrée par couleur),
 * 15 % jeu libre (moteur / livre par défaut), avec profondeur de sortie variable.
 */
export function selectMatchRepertoirePlan(params: {
  role: 'white' | 'black';
  favoriteOpenings: readonly string[];
  temperamentTag: TemperamentTag;
  elo: number;
  strictFavorite?: boolean;
  maxPliesOverride?: number;
  rng?: () => number;
}): MatchRepertoirePlan | null {
  if (params.strictFavorite) {
    return {
      source: 'favorite',
      openings: params.favoriteOpenings,
      maxPlies: params.maxPliesOverride ?? Math.max(6, maxRepertoirePliesForElo(params.elo)),
    };
  }
  const rng = params.rng ?? Math.random;
  const roll = rng();
  if (roll >= 0.85) return null;

  const ceiling = params.maxPliesOverride ?? maxRepertoirePliesForElo(params.elo);
  const minPlies = Math.min(4, ceiling);
  const span = ceiling - minPlies + 1;
  const maxPlies = minPlies + Math.min(span - 1, Math.max(0, Math.floor(rng() * span)));

  if (roll < 0.65) {
    return {
      source: 'favorite',
      openings: params.favoriteOpenings,
      maxPlies,
    };
  }

  const side: 'w' | 'b' = params.role === 'white' ? 'w' : 'b';
  const pool = TEMPERAMENT_SECONDARY_OPENINGS[params.temperamentTag][side];
  const favKeys = new Set(params.favoriteOpenings.map((l) => LABEL_TO_CANONICAL[normalizeOpeningKey(l)]).filter(Boolean));
  const fresh = pool.filter((l) => !favKeys.has(LABEL_TO_CANONICAL[normalizeOpeningKey(l)]));
  const candidates = fresh.length > 0 ? fresh : pool;
  const idx = Math.min(candidates.length - 1, Math.max(0, Math.floor(rng() * candidates.length)));
  const picked = candidates[idx] as string;
  return {
    source: 'temperament',
    temperamentTag: params.temperamentTag,
    openings: [picked],
    maxPlies,
  };
}

export function listAllRepertoireEntries(): ReadonlyArray<[string, OpeningRepertoireEntry]> {
  return Object.entries(CANONICAL_REPERTOIRE);
}

/** Profondeur maximale du répertoire personnel (en demi-coups) selon le niveau Elo. */
export function maxRepertoirePliesForElo(elo: number): number {
  if (elo < 600) return 2;
  if (elo < 1100) return 4;
  if (elo < 1500) return 6;
  if (elo < 1900) return 8;
  if (elo < 2300) return 10;
  return 12;
}

const GENERIC_BOOK_FILES = new Set(['rodent.bin', 'empty.bin']);

/** Vrai si le chemin de livre désigne un vrai livre dédié (et non un livre générique/vide). */
export function isDedicatedBookPath(rawValue: string): boolean {
  const trimmed = rawValue.trim();
  if (!trimmed) return false;
  const base = path.posix.basename(trimmed.replace(/\\/g, '/')).toLowerCase();
  return base.length > 0 && !GENERIC_BOOK_FILES.has(base);
}

function isStandardStartFen(fen: string): boolean {
  const trimmed = fen.trim();
  if (trimmed === 'startpos') return true;
  return trimmed.split(/\s+/).slice(0, 4).join(' ') === STANDARD_START_FEN_PREFIX;
}

/**
 * Sélectionne le prochain coup UCI du répertoire favori de la personnalité pour le camp exact (`white` ou `black`).
 * Retourne `null` si la position n'est pas issue de la position initiale, si ce n'est pas le trait de ce camp,
 * si la profondeur Elo est dépassée, ou si aucune ouverture du camp ne correspond aux coups déjà joués.
 */
export function pickRepertoireMove(params: {
  role: 'white' | 'black';
  fen: string;
  moves: readonly string[];
  favoriteOpenings: readonly string[];
  elo: number;
  maxPliesOverride?: number;
  rng?: () => number;
}): RepertoirePick | null {
  if (!isStandardStartFen(params.fen)) return null;

  const side: 'w' | 'b' = params.role === 'white' ? 'w' : 'b';
  const ply = params.moves.length;
  const turnToMove: 'w' | 'b' = ply % 2 === 0 ? 'w' : 'b';
  if (turnToMove !== side) return null;
  const maxPlies = params.maxPliesOverride ?? maxRepertoirePliesForElo(params.elo);
  if (ply >= maxPlies) return null;

  const candidates = new Map<string, string>();
  for (const label of params.favoriteOpenings) {
    const entry = resolveOpeningEntry(label);
    if (!entry) continue;
    if (entry.side !== 'both' && entry.side !== side) continue;
    for (const line of entry.lines) {
      if (line.length <= ply) continue;
      let match = true;
      for (let i = 0; i < ply; i++) {
        if (line[i] !== params.moves[i]) {
          match = false;
          break;
        }
      }
      if (!match) continue;
      const nextUci = line[ply] as string;
      if (!candidates.has(nextUci)) candidates.set(nextUci, label);
    }
  }

  if (candidates.size === 0) return null;
  const list = Array.from(candidates.entries());
  const r = (params.rng ?? Math.random)();
  const idx = Math.min(list.length - 1, Math.max(0, Math.floor(r * list.length)));
  const [uci, openingLabel] = list[idx] as [string, string];
  return { uci, openingLabel };
}
