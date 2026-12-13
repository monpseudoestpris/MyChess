import type { EngineDialect, OpeningBookInfo } from '@rcg/shared';
import { ARCHETYPES, archetypeById, supports, type ArchetypeId } from './randomArchetypes';

export interface RandomStyle { aggressivity: number; solidity: number; activity: number }

export interface RandomOpponent {
  seed: number;
  name: string;
  /** Nom de fichier sûr (sans extension) pour la sauvegarde */
  slug: string;
  dialect: 'rodent4' | 'rodent5';
  engineId: string;
  /** Contenu du fichier de personnalité (suite de `setoption`) */
  text: string;
  style: RandomStyle;
  archetype: { id: ArchetypeId; label: string; blurb: string };
  /** Livre d'ouvertures Polyglot tiré au hasard dans le dossier configuré */
  book?: OpeningBookInfo;
}

export interface EngineRef { id: string; dialect: EngineDialect }

/** PRNG déterministe (mulberry32). */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = [
  'Anatole', 'Basile', 'Casimir', 'Dorian', 'Evariste', 'Fabrice', 'Gaspard', 'Hector', 'Ignace', 'Jules', 'Konrad', 'Lazare',
  'Maxence', 'Narcisse', 'Octave', 'Prosper', 'Quentin', 'Raoul', 'Sacha', 'Tancrède', 'Ulysse', 'Valère', 'Wilfried', 'Xavier',
  'Yvan', 'Zéphyr', 'Aurore', 'Colette', 'Dahlia', 'Estelle', 'Garance', 'Iris', 'Judith', 'Léonie', 'Mireille', 'Ondine',
];
const EPITHET = [
  "l'Intrépide", 'le Téméraire', 'le Patient', "l'Opportuniste", 'le Fantasque', 'le Stratège', "l'Acrobate", 'le Taciturne',
  'le Funambule', "l'Impitoyable", 'le Rêveur', 'le Bâtisseur', "l'Insaisissable", 'le Corsaire', 'le Mécanicien', "l'Orfèvre",
  'le Provocateur', 'le Rusé', 'le Cérébral', "l'Aventurier", 'le Gardien', 'le Dompteur', "l'Étourdi", 'le Minutieux',
  'le Flibustier', "l'Alchimiste", 'la Sentinelle', 'le Tourbillon',
];

const pick = <T,>(rng: () => number, list: readonly T[]): T => list[Math.floor(rng() * list.length)] as T;
const gauss = (rng: () => number): number => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const to5 = (v: number): number => Math.round(v / 5) * 5;

/** Nom de fichier sûr : ASCII minuscule, chiffres, tirets (compatible avec la création d'une personnalité). */
export function slugify(name: string): string {
  const s = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return (s || 'perso').slice(0, 40);
}

/**
 * Plages « raisonnables » : relevées sur les ~40 personnalités fournies avec Rodent IV et V.
 * [nom, min observé, p10, p90, max observé]. On tire 70 % du temps dans [p10, p90] (le typique)
 * et 30 % dans [min, max] (les extrêmes réels), donc jamais hors de ce que l'auteur a lui-même utilisé.
 */
type Spec = readonly [name: string, min: number, p10: number, p90: number, max: number];

export const RODENT4_SPECS: readonly Spec[] = [
  // valeurs de pièces et matériel
  ['PawnValueMg', 80, 90, 105, 108], ['PawnValueEg', 95, 100, 110, 110],
  ['KnightValueMg', 310, 320, 380, 385], ['KnightValueEg', 305, 305, 360, 365],
  ['BishopValueMg', 322, 322, 390, 400], ['BishopValueEg', 320, 320, 370, 380],
  ['RookValueMg', 450, 500, 530, 530], ['RookValueEg', 450, 500, 650, 650],
  ['QueenValueMg', 760, 980, 1160, 1160], ['QueenValueEg', 972, 990, 1190, 1190],
  ['Material', 75, 90, 105, 110],
  // garder / échanger les pièces
  ['KeepPawn', -2, 0, 2, 8], ['KeepKnight', -6, 0, 5, 10], ['KeepBishop', -7, 0, 8, 12],
  ['KeepRook', -10, -3, 3, 10], ['KeepQueen', -18, -5, 20, 50],
  // paires et déséquilibres
  ['BishopPairMg', 30, 41, 60, 75], ['BishopPairEg', 40, 50, 60, 75], ['KnightPair', -10, -10, -1, 0], ['RookPair', -11, -11, -9, 0],
  ['KnightLikesClosed', 0, 5, 8, 10], ['RookLikesOpen', 0, 0, 3, 6], ['ExchangeImbalance', 0, 10, 25, 30], ['MinorVsQueen', 0, 4, 10, 10],
  // activité, pions, espace
  ['OppMobility', 0, 50, 120, 150], ['FlatMobility', 0, 0, 50, 100], ['PiecePressure', 100, 100, 150, 190],
  ['PassedPawns', 85, 100, 127, 190], ['PawnStructure', 75, 90, 130, 180], ['PawnMass', 0, 100, 125, 150], ['PawnChains', 100, 100, 120, 150],
  ['Lines', 100, 100, 120, 180], ['Outposts', 0, 75, 120, 125], ['Space', 0, 0, 100, 100],
  // malus de pions
  ['DoubledPawnMg', -23, -12, -8, -5], ['DoubledPawnEg', -28, -24, -21, -20], ['IsolatedPawnMg', -12, -10, -7, -7],
  ['IsolatedPawnEg', -24, -20, -7, -7], ['IsolatedOnOpenMg', -20, -13, -10, -10], ['BackwardPawnMg', -8, -8, -2, -2],
  ['BackwardPawnEg', -10, -10, -1, -1], ['BackwardOnOpenMg', -10, -10, -8, -8],
  // placement et fianchetto
  ['FianchBase', 0, 0, 13, 50], ['FianchKing', 0, 0, 20, 50], ['ReturningB', 0, 0, 10, 20],
  ['PrimaryPstStyle', 0, 0, 2, 4], ['SecondaryPstStyle', 0, 0, 2, 4], ['PrimaryPstWeight', 50, 50, 58, 60], ['SecondaryPstWeight', 40, 40, 50, 50],
  // recherche (SearchSkill reste à 10 : la force est réglée par l'Elo)
  ['Contempt', -20, -5, 20, 25], ['SlowMover', 80, 100, 100, 130], ['Selectivity', 125, 160, 175, 175], ['BookFilter', 0, 10, 20, 20],
];

export const RODENT5_SPECS: readonly Spec[] = [
  ['OwnMaterial', 90, 95, 105, 115], ['OppMaterial', 90, 95, 105, 110],
  ['OwnPawns', 70, 85, 130, 150], ['OppPawns', 80, 90, 130, 130],
  ['OwnPassers', 70, 85, 110, 130], ['OppPassers', 80, 90, 105, 110],
  ['OwnPST', 80, 90, 110, 120], ['OppPST', 90, 95, 105, 110],
  ['OwnOther', 85, 95, 110, 115], ['OppOther', 90, 95, 105, 110],
  ['OppThreats', 75, 75, 100, 140], ['OppMobility', 70, 100, 125, 140],
  ['likesClosed', -100, -60, 60, 100], ['forwardness', -30, 0, 40, 60], ['hceWeight', 40, 55, 90, 95],
];

type Line = [string, number];

function sample(rng: () => number, [, min, p10, p90, max]: Spec): number {
  const [lo, hi] = rng() < 0.7 ? [p10, p90] : [min, max];
  return Math.round(lo + rng() * (hi - lo));
}

function fromSpecs(rng: () => number, specs: readonly Spec[]): Line[] {
  return specs.map((s): Line => [s[0], sample(rng, s)]);
}

/** Valeur liée au style, avec un léger bruit et bornée à la plage réelle. */
const near = (rng: () => number, v: number, lo: number, hi: number, spread = 0.25): number =>
  to5(clamp(v * (1 - spread + rng() * 2 * spread), lo, hi));

function rodent4Lines(rng: () => number, s: RandomStyle): Line[] {
  const linked: Line[] = [
    ['OwnAttack', s.aggressivity], ['PawnStorm', near(rng, s.aggressivity, 60, 260)], ['KingTropism', near(rng, s.aggressivity * 0.4, 0, 85)],
    ['OppAttack', s.solidity], ['PawnShield', near(rng, s.solidity * 1.2, 100, 250)],
    ['OwnMobility', s.activity],
  ];
  // L'ordre Pion < Cavalier/Fou < Tour < Dame est garanti par les plages (test d'invariant dans randomPersonality.test.ts).
  return [...linked, ...fromSpecs(rng, RODENT4_SPECS)];
}

function rodent5Lines(rng: () => number, s: RandomStyle): Line[] {
  const linked: Line[] = [
    ['OppSafety', s.aggressivity], ['OwnThreats', near(rng, s.aggressivity, 75, 140)],
    ['OwnSafety', s.solidity], ['OwnMobility', s.activity],
    ['kingTropism', clamp(Math.round((s.aggressivity - 100) / 2 + (rng() - 0.5) * 30), -20, 100)],
  ];
  const rest = fromSpecs(rng, RODENT5_SPECS);
  return [...linked, ...rest];
}

function sampleStyle(rng: () => number, dialect: 'rodent4' | 'rodent5'): RandomStyle {
  const ln = (spread: number, lo: number, hi: number) => to5(clamp(100 * Math.exp(gauss(rng) * spread), lo, hi));
  return dialect === 'rodent4'
    ? { aggressivity: ln(0.5, 60, 420), solidity: ln(0.25, 70, 180), activity: ln(0.4, 40, 220) }
    : { aggressivity: ln(0.3, 70, 220), solidity: ln(0.3, 50, 180), activity: ln(0.3, 60, 200) };
}

/** Applique les plages d'un archétype : une « intensité » commune rend les paramètres cohérents entre eux. */
function applyArchetype(rng: () => number, lines: Line[], ranges: Readonly<Record<string, readonly [number, number]>>): Line[] {
  const t = 0.25 + 0.75 * rng();
  const out = new Map<string, number>(lines);
  for (const [name, [lo, hi]] of Object.entries(ranges)) {
    out.set(name, Math.round(lo + (hi - lo) * clamp(t + (rng() - 0.5) * 0.35, 0, 1)));
  }
  return [...out];
}

/**
 * Génère un adversaire aléatoire (nom, moteur Rodent, personnalité, livre d'ouvertures). Déterministe pour une graine donnée.
 * `archetype` : 'any' = tirage libre (environ 1 chance sur 5 d'un style équilibré), sinon un style imposé.
 * `books` : liste d'opening books (.bin) parmi lesquels en tirer un au hasard si non vide.
 * Retourne null s'il n'y a aucun moteur Rodent (compatible avec l'archétype) configuré.
 */
export function generateOpponent(
  seed: number,
  engines: readonly EngineRef[],
  archetypeChoice: ArchetypeId | 'any' = 'any',
  books: readonly OpeningBookInfo[] = [],
): RandomOpponent | null {
  const wanted = archetypeChoice === 'any' ? null : archetypeById(archetypeChoice);
  const eligible = engines.filter((e): e is EngineRef & { dialect: 'rodent4' | 'rodent5' } =>
    (e.dialect === 'rodent4' || e.dialect === 'rodent5') && (!wanted || supports(wanted, e.dialect)));
  if (eligible.length === 0) return null;
  const rng = makeRng(seed);
  const engine = pick(rng, eligible);
  const dialect = engine.dialect;
  const arch = wanted ?? (rng() < 0.2 ? archetypeById('equilibre') : pick(rng, ARCHETYPES.filter((a) => a.id !== 'equilibre' && supports(a, dialect))));
  const epithets = arch.epithets.length ? arch.epithets : EPITHET;
  const name = `${pick(rng, FIRST)} ${pick(rng, epithets)}`;
  const base = sampleStyle(rng, dialect);
  let lines = dialect === 'rodent5' ? rodent5Lines(rng, base) : rodent4Lines(rng, base);
  const ranges = arch[dialect];
  if (ranges) lines = applyArchetype(rng, lines, ranges);
  const value = new Map<string, number>(lines);
  if (dialect === 'rodent5') {
    // les poids classiques ne comptent que si hceWeight > 0 (cf. Ampere 80/20) ; nnue = complément à 100
    lines = [...lines.filter(([n]) => n !== 'nnueWeight'), ['nnueWeight', 100 - (value.get('hceWeight') ?? 80)]];
  }
  // le style affiché est relu sur les paramètres réellement écrits (donc fidèle à l'archétype)
  const style: RandomStyle = dialect === 'rodent5'
    ? { aggressivity: value.get('OppSafety') ?? 100, solidity: value.get('OwnSafety') ?? 100, activity: value.get('OwnMobility') ?? 100 }
    : { aggressivity: value.get('OwnAttack') ?? 100, solidity: value.get('OppAttack') ?? 100, activity: value.get('OwnMobility') ?? 100 };
  const book = books.length > 0 ? pick(rng, books) : undefined;
  const bookOptions: Array<[string, string]> = book
    ? (dialect === 'rodent5'
        ? [['GuideBook', book.path], ['MainBook', book.path]]
        : [['GuideBookFile', book.path], ['MainBookFile', book.path]])
    : [];
  const text = [
    `; Personnalité aléatoire « ${name} » (graine ${seed >>> 0}) — style : ${arch.label}`,
    `; Moteur : ${dialect === 'rodent5' ? 'Rodent V' : 'Rodent IV'} — générée par SquareOne`,
    ...(book ? [`; Livre d'ouvertures : ${book.fileName}`] : []),
    ...lines.map(([n, v]) => `setoption name ${n} value ${v}`),
    ...bookOptions.map(([n, v]) => `setoption name ${n} value ${v}`),
  ].join('\n') + '\n';
  return {
    seed: seed >>> 0, name, slug: slugify(name), dialect, engineId: engine.id, text, style,
    archetype: { id: arch.id, label: arch.label, blurb: arch.blurb },
    ...(book ? { book } : {}),
  };
}
