import type { OpeningBookInfo } from './books';
import type { OfficialPersonalityMeta } from './personality';

export type CompetitionOutcome = 'win' | 'draw' | 'loss';
export type MatchMode = 'standard' | 'mystery' | 'competition';

export interface PersonalityDuelRecord {
  wins: number;
  draws: number;
  losses: number;
  lastPlayedIso: string;
}

export interface CompetitionMatchRecord {
  id: string;
  dateIso: string;
  opponentName: string;
  opponentElo: number;
  engineId: string;
  personality?: string;
  playerColor: 'w' | 'b';
  result: '1-0' | '0-1' | '1/2-1/2';
  outcome: CompetitionOutcome;
  eloBefore: number;
  eloAfter: number;
  eloDelta: number;
  mode?: MatchMode;
  movesCount?: number;
  openingName?: string;
  pgn?: string;
}

export interface PlayerProfile {
  name: string;
  initialElo: number;
  elo: number;
  gamesPlayed: number;
  wins: number;
  draws: number;
  losses: number;
  history: CompetitionMatchRecord[];
  duels?: Record<string, PersonalityDuelRecord>;
}

export interface CompetitionOpponent {
  engineId: string;
  engineName: string;
  personality?: string;
  personalityMeta?: OfficialPersonalityMeta;
  book?: OpeningBookInfo;
  displayName: string;
  elo: number;
  playerColor: 'w' | 'b';
}

export interface EloUpdateInput {
  playerElo: number;
  opponentElo: number;
  outcome: CompetitionOutcome;
  gamesPlayed: number;
}

export interface EloUpdateResult {
  expected: number;
  kFactor: number;
  delta: number;
  newElo: number;
}

export const ELO_MIN = 400;
export const ELO_MAX = 2900;

/** Facteur K FIDE standard : 40 pour les 30 premières parties, 20 sous 2400, 10 au-dessus. */
export function fideKFactor(elo: number, gamesPlayed: number): number {
  if (gamesPlayed < 30) return 40;
  return elo < 2400 ? 20 : 10;
}

/** Calcule la mise à jour Elo FIDE après une partie. */
export function computeEloUpdate(input: EloUpdateInput): EloUpdateResult {
  const expected = 1 / (1 + 10 ** ((input.opponentElo - input.playerElo) / 400));
  const score = input.outcome === 'win' ? 1 : input.outcome === 'draw' ? 0.5 : 0;
  const kFactor = fideKFactor(input.playerElo, input.gamesPlayed);
  const rawNew = Math.round(input.playerElo + kFactor * (score - expected));
  const newElo = Math.max(ELO_MIN, Math.min(3000, rawNew));
  return { expected, kFactor, delta: newElo - input.playerElo, newElo };
}

/**
 * Tire un Elo cible pour l'adversaire : toujours légèrement supérieur à celui du joueur
 * (+25 à +110 Elo), borné par [minElo, maxElo].
 */
export function pickOpponentElo(
  playerElo: number,
  minElo = 800,
  maxElo = ELO_MAX,
  rng: () => number = Math.random,
): number {
  if (playerElo >= maxElo) return maxElo;
  const low = Math.max(minElo, Math.min(maxElo, playerElo + 25));
  const high = Math.max(low, Math.min(maxElo, playerElo + 110));
  return Math.round(low + rng() * (high - low));
}
