import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { EngineConfig, OfficialPersonalityMeta } from '@rcg/shared';
import type { OfficialPersonalitySpec } from './officialPersonalitiesR4';
import { GYAL_PERSONALITIES } from './gyalPersonalities';

const maia = (
  elo: number,
  spec: Omit<OfficialPersonalitySpec, 'id' | 'fileName' | 'dialect' | 'portraitUrl' | 'collection' | 'elo' | 'weightFileName' | 'lc0Nodes' | 'uciOptions'>,
): OfficialPersonalitySpec => {
  const weightFileName = `maia-${elo}.pb.gz`;
  return {
    id: `maia-${elo}`,
    fileName: `maia-${elo}.txt`,
    dialect: 'lc0',
    collection: 'maia',
    elo,
    weightFileName,
    lc0Nodes: 1,
    portraitUrl: `/portraits/maia/maia-${elo}.webp`,
    ...spec,
    uciOptions: {
      WeightsFile: weightFileName,
      UCI_ShowWDL: true,
    },
  };
};

/** 9 personnalités Maia (Lc0), une par réseau maia-1100..1900, incarnant Maia à différents âges. */
export const MAIA_PERSONALITIES: OfficialPersonalitySpec[] = [
  maia(1100, {
    name: 'Maia (8 ans)',
    epithet: 'L’Étincelle du Mercredi',
    originLabel: 'Réseau humain Maia · 1100 Elo',
    league: 'cafe',
    temperament: 'Spontanée et instinctive',
    temperamentTag: 'agressif',
    quote: '« Si j’attaque le roi tout de suite, c’est plus rigolo ! »',
    bio: 'À huit ans, Maia découvre les échecs au club du mercredi après-midi. Elle joue vite, suit son intuition humaine avec enthousiasme et adore sortir ses pièces vers le roi adverse, quitte à laisser parfois une pièce sans défense.',
    weakness: 'Oublie volontiers une pièce en prise ou un clouage simple quand elle est absorbée par son propre plan.',
    favoriteOpenings: ['Partie Italienne', 'Défense Scandinave'],
    metrics: { attack: 70, solidity: 35, complexity: 42, audacity: 78 },
  }),
  maia(1200, {
    name: 'Maia (11 ans)',
    epithet: 'L’Écolière du Club',
    originLabel: 'Réseau humain Maia · 1200 Elo',
    league: 'club',
    temperament: 'Curieuse et directe',
    temperamentTag: 'tactique',
    quote: '« Mon cavalier adore les fourchettes ! »',
    bio: 'À onze ans, Maia maîtrise le développement, pense à roquer et repère avec joie les fourchettes et les mats du couloir. Ses coups reflètent fidèlement ceux d’un jeune joueur humain en plein progrès.',
    weakness: 'Peut se précipiter dans des échanges défavorables ou sous-estimer un contre-jeu sur l’aile opposée.',
    favoriteOpenings: ['Partie Italienne', 'Défense Française'],
    metrics: { attack: 68, solidity: 46, complexity: 50, audacity: 70 },
  }),
  maia(1300, {
    name: 'Maia (14 ans)',
    epithet: 'La Cadette Curieuse',
    originLabel: 'Réseau humain Maia · 1300 Elo',
    league: 'club',
    temperament: 'Combative et imaginative',
    temperamentTag: 'romantique',
    quote: '« Un pion de moins, c’est deux temps de plus pour attaquer. »',
    bio: 'Adolescente passionnée par ses premiers tournois jeunes, Maia aime les positions ouvertes et les gambits de club. Elle calcule déjà deux ou trois coups tactiques mais reste très humaine dans ses emballements.',
    weakness: 'Tendance à s’emballer en milieu de jeu en négligeant la sécurité de sa propre structure de pions.',
    favoriteOpenings: ['Partie Écossaise', 'Défense Sicilienne'],
    metrics: { attack: 74, solidity: 52, complexity: 58, audacity: 74 },
  }),
  maia(1400, {
    name: 'Maia (17 ans)',
    epithet: 'La Lycéenne Combative',
    originLabel: 'Réseau humain Maia · 1400 Elo',
    league: 'club',
    temperament: 'Dynamique et tenace',
    temperamentTag: 'tactique',
    quote: '« Je ne rends jamais l’initiative sans me battre. »',
    bio: 'À dix-sept ans, Maia dispute des opens régionaux avec un vrai goût pour le combat. Elle coordonne bien ses pièces légères et saisit la moindre erreur tactique adverse avec un naturel très humain.',
    weakness: 'Face à une défense calme et prophylactique, elle peut forcer une rupture prématurée.',
    favoriteOpenings: ['Gambit Dame', 'Défense Sicilienne'],
    metrics: { attack: 72, solidity: 60, complexity: 64, audacity: 68 },
  }),
  maia(1500, {
    name: 'Maia (21 ans)',
    epithet: 'L’Étudiante de Cercle',
    originLabel: 'Réseau humain Maia · 1500 Elo',
    league: 'club',
    temperament: 'Équilibrée et pratique',
    temperamentTag: 'universel',
    quote: '« Un bon plan simple vaut mieux qu’un calcul sans fin. »',
    bio: 'À vingt-et-un ans, Maia fréquente le cercle universitaire chaque soir. Son jeu gagne en clarté : colonnes ouvertes, avant-postes naturels et décisions pratiques très proches d’un joueur de club confirmé.',
    weakness: 'Peut manquer de précision technique dans les finales de tours très serrées.',
    favoriteOpenings: ['Système de Londres', 'Défense Caro-Kann'],
    metrics: { attack: 64, solidity: 68, complexity: 64, audacity: 58 },
  }),
  maia(1600, {
    name: 'Maia (26 ans)',
    epithet: 'La Joueuse d’Open',
    originLabel: 'Réseau humain Maia · 1600 Elo',
    league: 'tournoi',
    temperament: 'Solide et opportuniste',
    temperamentTag: 'positionnel',
    quote: '« Laisse l’adversaire créer ses propres faiblesses. »',
    bio: 'Habituée des tournois du week-end, Maia à vingt-six ans joue des ouvertures saines, évite les gaffes gratuites et punit proprement les coups trop gourmands tout en gardant un style fluide et humain.',
    weakness: 'Reste vulnérable aux sacrifices positionnels inattendus qui brisent les schémas classiques.',
    favoriteOpenings: ['Partie Espagnole', 'Gambit Dame Refusé'],
    metrics: { attack: 64, solidity: 74, complexity: 68, audacity: 56 },
  }),
  maia(1700, {
    name: 'Maia (33 ans)',
    epithet: 'La Stratège de Club',
    originLabel: 'Réseau humain Maia · 1700 Elo',
    league: 'tournoi',
    temperament: 'Posée et méthodique',
    temperamentTag: 'positionnel',
    quote: '« Chaque échange doit améliorer ta moins bonne pièce. »',
    bio: 'À trente-trois ans, Maia lit les structures de pions avec finesse et gère parfaitement la transition vers la finale. Elle choisit des coups humains logiques, cohérents et difficiles à contrer sans effort réel.',
    weakness: 'Sa recherche de positions propres peut l’amener à manquer une ressource tactique chaotique.',
    favoriteOpenings: ['Ouverture Anglaise', 'Défense Caro-Kann'],
    metrics: { attack: 62, solidity: 80, complexity: 72, audacity: 52 },
  }),
  maia(1800, {
    name: 'Maia (42 ans)',
    epithet: 'La Capitaine d’Équipe',
    originLabel: 'Réseau humain Maia · 1800 Elo',
    league: 'tournoi',
    temperament: 'Prophylactique et lucide',
    temperamentTag: 'prophylactique',
    quote: '« Avant de jouer ton coup, demande-toi ce que ton adversaire espère. »',
    bio: 'Capitaine de son équipe d’interclubs à quarante-deux ans, Maia anticipe les idées adverses, maintient la tension au centre et pousse ses adversaires à la faute par une pression naturelle et constante.',
    weakness: 'En position très fermée, elle accepte parfois de patienter trop longtemps avant d’ouvrir le jeu.',
    favoriteOpenings: ['Partie Espagnole', 'Défense Nimzo-Indienne'],
    metrics: { attack: 66, solidity: 84, complexity: 76, audacity: 54 },
  }),
  maia(1900, {
    name: 'Maia (54 ans)',
    epithet: 'La Vétérane du Grand Cercle',
    originLabel: 'Réseau humain Maia · 1900 Elo',
    league: 'tournoi',
    temperament: 'Maîtrisée et pénétrante',
    temperamentTag: 'universel',
    quote: '« La maturité aux échecs, c’est savoir exactement quand frapper et quand attendre. »',
    bio: 'À cinquante-quatre ans, Maia incarne la quintessence du jeu humain fort : compréhension stratégique profonde, sang-froid en défense, technique propre en finale et flair remarquable dans les moments critiques.',
    weakness: 'Ne calcule pas comme un moteur brut : dans les variantes tactiques forcées à 8 coups, une précision chirurgicale peut la surprendre.',
    favoriteOpenings: ['Gambit Dame', 'Défense Est-Indienne'],
    metrics: { attack: 72, solidity: 86, complexity: 82, audacity: 60 },
  }),
  {
    id: 'lc0-t1-distilled',
    fileName: 'lc0-t1-distilled.txt',
    dialect: 'lc0',
    collection: 'maia',
    elo: 2900,
    unboundedStrength: true,
    weightFileName: 't1-256x10-distilled-swa-2432500.pb.gz',
    portraitUrl: '/portraits/maia/leela-t1.webp',
    name: 'Leela T1 (Éclair)',
    epithet: 'L’Intuition Distillée',
    originLabel: 'Réseau Lc0 T1-256×10 · Transformer CPU',
    league: 'elite',
    temperament: 'Fluide et foudroyante',
    temperamentTag: 'tactique',
    quote: '« L’intuition pure voit en un battement de cils ce que la force brute cherche en vain. »',
    bio: 'Propulsée par le réseau Transformer distillé T1-256×10, Leela T1 combine une rapidité fulgurante sur CPU avec une compréhension positionnelle de niveau super-Grand Maître. Elle joue à recherche complète sans bridage et excelle dans les sacrifices positionnels à long terme.',
    weakness: 'Extrêmement redoutable : seules une défense tactique chirurgicale et une précision absolue en finale peuvent espérer la contenir.',
    favoriteOpenings: ['Ouverture Anglaise', 'Défense Sicilienne'],
    metrics: { attack: 90, solidity: 92, complexity: 94, audacity: 86 },
    uciOptions: {
      WeightsFile: 't1-256x10-distilled-swa-2432500.pb.gz',
      UCI_ShowWDL: true,
    },
  },
  {
    id: 'lc0-t3-transformer',
    fileName: 'lc0-t3-transformer.txt',
    dialect: 'lc0',
    collection: 'maia',
    elo: 3200,
    unboundedStrength: true,
    weightFileName: 't3-512x15x16h-distill-swa-2767500.pb.gz',
    portraitUrl: '/portraits/maia/leela-t3.webp',
    name: 'Leela T3 (Souveraine)',
    epithet: 'La Grande Architecte Transformer',
    originLabel: 'Réseau Lc0 T3-512×15×16h · Élite',
    league: 'elite',
    temperament: 'Impériale et visionnaire',
    temperamentTag: 'universel',
    quote: '« Chaque pièce parle à toutes les autres ; il suffit d’écouter l’architecture entière de l’échiquier. »',
    bio: 'Armée du grand réseau Transformer T3-512×15×16h à pleine recherche, Leela T3 incarne le sommet de l’école neuronale. Elle tisse des plans stratégiques d’une profondeur vertigineuse, sacrifie du matériel pour une domination silencieuse et convertit ses avantages avec une élégance implacable.',
    weakness: 'Quasi invulnérable : votre meilleure chance réside dans des lignes ultra-forcées où le calcul concret prime sur l’harmonie.',
    favoriteOpenings: ['Gambit Dame', 'Partie Espagnole'],
    metrics: { attack: 95, solidity: 98, complexity: 99, audacity: 90 },
    uciOptions: {
      WeightsFile: 't3-512x15x16h-distill-swa-2767500.pb.gz',
      UCI_ShowWDL: true,
    },
  },
];

/** Vérifie qu'un moteur Lc0 configuré pointe vers un binaire réellement existant et exécutable. */
export function isLc0EngineUp(cfg: EngineConfig): boolean {
  if (cfg.dialect !== 'lc0') return false;
  try {
    const st = fs.statSync(cfg.binaryPath);
    if (!st.isFile()) return false;
    fs.accessSync(cfg.binaryPath, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

/** Retourne les dossiers candidats où chercher les fichiers de poids Lc0 (`.pb` / `.pb.gz`). */
export function getMaiaSearchDirs(lc0Engine: EngineConfig, dataDir: string): string[] {
  const dirs: string[] = [];
  const push = (d: string | undefined) => {
    if (!d || /[\r\n\0]/.test(d)) return;
    const resolved = path.resolve(d);
    if (!dirs.includes(resolved)) dirs.push(resolved);
  };
  for (const extraDir of lc0Engine.weightsDirs ?? []) {
    if (path.isAbsolute(extraDir)) push(extraDir);
  }
  push(path.join(dataDir, 'engines', 'lc0', 'weights'));
  push(path.join(path.dirname(lc0Engine.binaryPath), 'weights'));
  const configuredWeights = lc0Engine.options?.WeightsFile;
  if (configuredWeights && configuredWeights !== '<autodiscover>' && path.isAbsolute(configuredWeights)) {
    push(path.dirname(configuredWeights));
  }
  push(path.join(os.homedir(), '.local', 'share', 'lc0'));
  return dirs;
}

export const LC0_WEIGHT_FILENAME_RE = /^[a-z0-9._-]+\.pb(?:\.gz)?$/i;

/** Résout le chemin absolu d'un poids Lc0 (`.pb` ou `.pb.gz`) s'il existe et est non vide (sans traversée de chemin). */
export function findMaiaWeightFile(weightFileName: string, searchDirs: readonly string[]): string | undefined {
  if (!LC0_WEIGHT_FILENAME_RE.test(weightFileName) || weightFileName.includes('..')) return undefined;
  const altName = /\.pb\.gz$/i.test(weightFileName)
    ? weightFileName.replace(/\.pb\.gz$/i, '.pb')
    : `${weightFileName}.gz`;
  const namesToTry = [weightFileName, altName];
  for (const dir of searchDirs) {
    for (const candidateName of namesToTry) {
      const candidate = path.join(dir, candidateName);
      try {
        const st = fs.statSync(candidate);
        if (st.isFile() && st.size > 0) return candidate;
      } catch { /* absent */ }
    }
  }
  return undefined;
}

/** Retourne uniquement les personnalités Lc0 (Maia, Leela, Gyal) dont Lc0 est exécutable ET dont le fichier de poids existe. */
export function listAvailableMaiaPersonalities(
  engines: readonly EngineConfig[],
  dataDir: string,
): OfficialPersonalityMeta[] {
  const lc0 = engines.find(isLc0EngineUp);
  if (!lc0) return [];
  const searchDirs = getMaiaSearchDirs(lc0, dataDir);
  const available: OfficialPersonalityMeta[] = [];
  for (const spec of [...MAIA_PERSONALITIES, ...GYAL_PERSONALITIES]) {
    if (!spec.weightFileName) continue;
    if (findMaiaWeightFile(spec.weightFileName, searchDirs)) {
      const { uciOptions: _omit, ...meta } = spec;
      available.push(meta);
    }
  }
  return available;
}
