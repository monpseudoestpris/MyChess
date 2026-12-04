import type { EngineDialect } from '@rcg/shared';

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
  'le Flibustier', "l'Alchimiste", 'le Sentinelle', 'le Tourbillon',
];

const pick = <T,>(rng: () => number, list: readonly T[]): T => list[Math.floor(rng() * list.length)] as T;
const int = (rng: () => number, lo: number, hi: number): number => Math.round(lo + rng() * (hi - lo));
const gauss = (rng: () => number): number => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const to5 = (v: number): number => Math.round(v / 5) * 5;

/** Nom de fichier sûr : ASCII minuscule, chiffres, tirets (compatible avec la création d'une personnalité). */
export function slugify(name: string): string {
  const s = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return (s || 'perso').slice(0, 40);
}

type Line = [string, number];

function rodent4Lines(rng: () => number, s: RandomStyle): Line[] {
  const jit = (v: number, lo = 0.7, hi = 1.3) => to5(clamp(v * (lo + rng() * (hi - lo)), 20, 450));
  return [
    ['OwnAttack', s.aggressivity], ['PawnStorm', jit(s.aggressivity)], ['KingTropism', jit(s.aggressivity)],
    ['OppAttack', s.solidity], ['PawnShield', jit(s.solidity)],
    ['OwnMobility', s.activity], ['OppMobility', jit(s.activity, 0.6, 1.2)],
    ['PiecePressure', to5(int(rng, 60, 200))], ['PassedPawns', to5(int(rng, 70, 160))], ['PawnStructure', to5(int(rng, 70, 150))],
    ['Space', to5(int(rng, 60, 160))], ['Lines', to5(int(rng, 70, 140))], ['Outposts', to5(int(rng, 70, 140))],
    ['BishopPairMg', int(rng, 30, 80)], ['KeepPawn', int(rng, 0, 15)], ['KeepKnight', int(rng, 0, 15)],
    ['KeepBishop', int(rng, 0, 15)], ['KeepRook', int(rng, 0, 10)], ['KeepQueen', int(rng, 0, 20)],
    ['Contempt', int(rng, -15, 25)],
  ];
}

function rodent5Lines(rng: () => number, s: RandomStyle): Line[] {
  const jit = (v: number, lo = 0.75, hi = 1.25) => to5(clamp(v * (lo + rng() * (hi - lo)), 20, 450));
  // Rodent V : les poids « classiques » ne comptent que si hceWeight > 0 (cf. personnalités fournies, ex. Ampere 80/20).
  const hce = int(rng, 55, 95);
  return [
    ['hceWeight', hce], ['nnueWeight', 100 - hce],
    ['OppSafety', s.aggressivity], ['OwnThreats', jit(s.aggressivity)],
    ['OwnSafety', s.solidity], ['OppThreats', jit(s.solidity)],
    ['OwnMobility', s.activity], ['OppMobility', jit(s.activity, 0.6, 1.2)],
    ['OwnPawns', to5(int(rng, 70, 160))], ['OwnPassers', to5(int(rng, 70, 170))], ['OwnPST', to5(int(rng, 80, 130))],
    ['kingTropism', clamp(Math.round((s.aggressivity - 100) / 3 + int(rng, -15, 15)), -60, 90)],
    ['forwardness', int(rng, -30, 50)], ['likesClosed', int(rng, -60, 60)],
  ];
}

/**
 * Génère un adversaire aléatoire (nom, moteur Rodent, personnalité). Déterministe pour une graine donnée.
 * Retourne null s'il n'y a aucun moteur Rodent configuré.
 */
export function generateOpponent(seed: number, engines: readonly EngineRef[]): RandomOpponent | null {
  const eligible = engines.filter((e): e is EngineRef & { dialect: 'rodent4' | 'rodent5' } => e.dialect === 'rodent4' || e.dialect === 'rodent5');
  if (eligible.length === 0) return null;
  const rng = makeRng(seed);
  const engine = pick(rng, eligible);
  const name = `${pick(rng, FIRST)} ${pick(rng, EPITHET)}`;
  const style: RandomStyle = {
    aggressivity: to5(clamp(100 * Math.exp(gauss(rng) * 0.45), 40, 320)),
    solidity: to5(clamp(100 * Math.exp(gauss(rng) * 0.45), 40, 320)),
    activity: to5(clamp(100 * Math.exp(gauss(rng) * 0.4), 50, 300)),
  };
  const lines = engine.dialect === 'rodent5' ? rodent5Lines(rng, style) : rodent4Lines(rng, style);
  const text = [
    `; Personnalité aléatoire « ${name} » (graine ${seed >>> 0})`,
    `; Moteur : ${engine.dialect === 'rodent5' ? 'Rodent V' : 'Rodent IV'} — générée par MyChess`,
    ...lines.map(([n, v]) => `setoption name ${n} value ${v}`),
  ].join('\n') + '\n';
  return { seed: seed >>> 0, name, slug: slugify(name), dialect: engine.dialect, engineId: engine.id, text, style };
}
