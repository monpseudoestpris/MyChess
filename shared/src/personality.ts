import type { EngineDialect } from './uci';

/** Une ligne d'un fichier de personnalité. Les lignes inconnues sont conservées telles quelles. */
export type PersonalityLine =
  | { kind: 'option'; name: string; value: string; style: 'bare' | 'setoption' }
  | { kind: 'raw'; text: string };

export interface PersonalityDocument {
  lines: PersonalityLine[];
}

export interface PersonalityCatalogItem {
  name: string;
  group: string;
  label: string;
  /** Description générale : à quoi sert le paramètre */
  description: string;
  /** Effet concret d'une valeur basse / haute (absent pour les chemins de fichiers) */
  effect?: { low: string; high: string };
  type: 'spin' | 'check' | 'string';
  min?: number;
  max?: number;
  default?: string;
  dialects: EngineDialect[];
}

export type PersonalityLeague = 'debutant' | 'cafe' | 'club' | 'tournoi' | 'maitre' | 'elite';

export type TemperamentTag =
  | 'agressif'
  | 'solide'
  | 'positionnel'
  | 'tactique'
  | 'romantique'
  | 'prophylactique'
  | 'piegeux'
  | 'universel';

export interface PersonalityStyleMetrics {
  /** Agressivité et pression sur le roi (0–100) */
  attack: number;
  /** Solidité défensive et prudence structurelle (0–100) */
  solidity: number;
  /** Goût du déséquilibre et de la complexité (0–100) */
  complexity: number;
  /** Audace, prise de risque et sacrifices (0–100) */
  audacity: number;
}

export interface OfficialPersonalityMeta {
  id: string;
  fileName: string;
  dialect: 'rodent4' | 'rodent5' | 'lc0';
  name: string;
  epithet: string;
  originLabel: string;
  elo: number;
  /** Vrai lorsque la personnalité joue à la puissance maximale du moteur sans bridage UCI_Elo. */
  unboundedStrength?: boolean;
  /** Collection éditoriale à laquelle appartient la fiche ('cercle' par défaut). */
  collection?: 'cercle' | 'beginner' | 'grandmaster' | 'celebrity' | 'fantasy' | 'maia' | 'extreme';
  /** Nom du fichier de poids neuronal (.pb ou .pb.gz) pour les personnalités Lc0 / Maia / Gyal. */
  weightFileName?: string;
  /** Budget fixe de nœuds (`go nodes N`) pour les réseaux Lc0 calibrés (ex. 1 pour Maia/Tiny Gyal, 8 pour Mean Girl). */
  lc0Nodes?: number;
  /** Limite de recherche UCI (`depth` / `nodes`) pour calibrer les personnalités débutantes sous le plancher UCI_Elo 800. */
  searchLimit?: { depth?: number; nodes?: number };
  league: PersonalityLeague;
  temperament: string;
  temperamentTag: TemperamentTag;
  portraitUrl: string;
  quote: string;
  bio: string;
  weakness: string;
  favoriteOpenings: [string, string];
  /** Force l'utilisation à 100 % des ouvertures favorites lors d'un match (utile pour les ouvertures caricaturées). */
  strictFavoriteOpenings?: boolean;
  /** Surcharge optionnelle de la profondeur de récitation d'ouverture (en demi-coups). */
  repertoireMaxPlies?: number;
  metrics: PersonalityStyleMetrics;
}

export interface PersonalityFileInfo {
  fileName: string;
  origin: 'engine' | 'app';
  official?: boolean;
  meta?: OfficialPersonalityMeta;
}

export const PERSONALITY_LEAGUES: ReadonlyArray<{
  id: PersonalityLeague;
  label: string;
  shortLabel: string;
  rangeLabel: string;
}> = [
  { id: 'debutant', label: 'Débutants & Premiers Pas', shortLabel: 'Débutant', rangeLabel: '250 – 799' },
  { id: 'cafe', label: 'Initiés & Café', shortLabel: 'Café', rangeLabel: '800 – 1199' },
  { id: 'club', label: 'Cercle & Club', shortLabel: 'Club', rangeLabel: '1200 – 1599' },
  { id: 'tournoi', label: 'Compétiteurs de Tournoi', shortLabel: 'Tournoi', rangeLabel: '1600 – 1999' },
  { id: 'maitre', label: 'Candidats & Maîtres', shortLabel: 'Maître', rangeLabel: '2000 – 2399' },
  { id: 'elite', label: 'Grands Maîtres & Élite', shortLabel: 'Élite', rangeLabel: '2400 – 2860' },
];
