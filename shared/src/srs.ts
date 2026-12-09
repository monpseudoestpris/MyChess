import type { CompetitionMatchRecord } from './competition';
import { scoreToWinPercent, type PlyLineEval } from './review';
import type { PieceColor } from './themes';
import type { UciScore } from './uci';

export type GamePhaseId = 'opening' | 'middlegame' | 'endgame';
export type MistakeNature = 'vigilance' | 'calculation' | 'only-defense';
export type SrsReviewGrade = 'again' | 'hard' | 'good' | 'easy';
export type SrsCardSource = 'review' | 'coach';

export const DAY_MS = 24 * 60 * 60 * 1000;
export const MAX_SRS_INTERVAL_DAYS = 180;
export const DEFAULT_SRS_EASE = 2.5;
export const MIN_SRS_EASE = 1.3;
export const MAX_SRS_EASE = 3.0;

export const GAME_PHASE_LABELS: Readonly<Record<GamePhaseId, string>> = {
  opening: 'Ouverture',
  middlegame: 'Milieu de jeu',
  endgame: 'Finale',
};

export const MISTAKE_NATURE_LABELS: Readonly<Record<MistakeNature, string>> = {
  vigilance: 'Vigilance (position calme)',
  calculation: 'Calcul (chaos tactique)',
  'only-defense': 'Défense unique manquée',
};

export interface SrsCardInput {
  readonly playerColor: PieceColor;
  readonly fenBefore: string;
  readonly fenAfterMistake: string;
  readonly mistakeUci: string;
  readonly mistakeSan: string;
  readonly bestMoveUci: string;
  readonly bestMoveSan: string;
  readonly acceptedMovesUci: string[];
  readonly bestPvUci: string[];
  readonly punishmentUci?: string;
  readonly punishmentSan?: string;
  readonly punishmentPvUci?: string[];
  readonly acceptedPunishmentsUci?: string[];
  readonly phase: GamePhaseId;
  readonly nature: MistakeNature;
  readonly winLoss: number;
  readonly cpLoss: number;
  readonly moveNumber: number;
  readonly openingEco?: string;
  readonly openingName?: string;
  readonly opponentName?: string;
  readonly source: SrsCardSource;
}

export interface SrsCard extends SrsCardInput {
  readonly id: string;
  readonly fingerprint: string;
  readonly createdAtIso: string;
  readonly reps: number;
  readonly lapses: number;
  readonly intervalDays: number;
  readonly easeFactor: number;
  readonly dueAtIso: string;
  readonly lastReviewedAtIso?: string;
}

export interface PhaseAccumulator {
  readonly moves: number;
  readonly totalCpLoss: number;
  readonly totalWinLoss: number;
  readonly errors: number;
  readonly blunders: number;
}

export interface GameWeaknessSampleInput {
  readonly sampleFingerprint: string;
  readonly playerColor: PieceColor;
  readonly outcome: 'win' | 'draw' | 'loss' | 'unknown';
  readonly openingEco?: string;
  readonly openingName?: string;
  readonly opponentName?: string;
  readonly phases: Readonly<Record<GamePhaseId, PhaseAccumulator>>;
  readonly hadWinningAdvantage: boolean;
  readonly convertedWinningAdvantage: boolean;
  readonly hadLostPosition: boolean;
  readonly savedLostPosition: boolean;
  readonly natures: Readonly<Record<MistakeNature, number>>;
}

export interface GameWeaknessSample extends GameWeaknessSampleInput {
  readonly id: string;
  readonly recordedAtIso: string;
}

export interface SrsStoreData {
  readonly cards: SrsCard[];
  readonly samples: GameWeaknessSample[];
}

export interface SrsStatusResponse {
  readonly cards: SrsCard[];
  readonly samples: GameWeaknessSample[];
  readonly dueCount: number;
}

export interface PhaseWeaknessStat {
  readonly phase: GamePhaseId;
  readonly label: string;
  readonly moveCount: number;
  readonly acpl: number;
  readonly avgWinLoss: number;
  readonly errorRatePct: number;
}

export interface WeakOpeningStat {
  readonly openingName: string;
  readonly eco?: string;
  readonly games: number;
  readonly winRatePct: number | null;
  readonly acpl: number | null;
  readonly errorCount: number;
}

export interface WeaknessDashboardReport {
  readonly analyzedGamesCount: number;
  readonly historyGamesCount: number;
  readonly deckSummary: {
    readonly totalCards: number;
    readonly dueNow: number;
    readonly learningCards: number;
    readonly masteredCards: number;
  };
  readonly phaseStats: readonly PhaseWeaknessStat[];
  readonly weakestPhase: GamePhaseId | null;
  readonly conversion: {
    readonly winningGames: number;
    readonly convertedWins: number;
    readonly conversionRatePct: number | null;
    readonly difficultGames: number;
    readonly savedGames: number;
    readonly saveRatePct: number | null;
  };
  readonly natureBreakdown: {
    readonly vigilance: number;
    readonly calculation: number;
    readonly onlyDefense: number;
    readonly total: number;
    readonly dominantNature: MistakeNature | null;
  };
  readonly weakOpenings: readonly WeakOpeningStat[];
  readonly headlineAdvice: string;
}

const PIECE_WEIGHTS: Readonly<Record<string, number>> = {
  n: 3,
  b: 3,
  r: 5,
  q: 9,
};

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

/** Empreinte canonique sans horloges d'une position + coup fautif pour dédupliquer les cartes. */
export function computeSrsFingerprint(fenBefore: string, mistakeUci: string): string {
  const fenCore = fenBefore.trim().split(/\s+/).slice(0, 4).join(' ');
  return `${fenCore}|${mistakeUci.trim().toLowerCase()}`;
}

/** Détecte la phase de jeu (Ouverture / Milieu / Finale) à partir du FEN et du numéro de demi-coup. */
export function detectGamePhaseFromFen(fen: string, ply: number): GamePhaseId {
  const placement = fen.trim().split(/\s+/)[0] ?? '';
  let nonKingPieces = 0;
  let officerWeight = 0;
  for (const ch of placement) {
    const lower = ch.toLowerCase();
    if (lower === 'p' || lower === 'n' || lower === 'b' || lower === 'r' || lower === 'q') {
      nonKingPieces += 1;
      officerWeight += PIECE_WEIGHTS[lower] ?? 0;
    }
  }
  if (officerWeight <= 26 || nonKingPieces <= 12) {
    return 'endgame';
  }
  if (ply <= 20) {
    return 'opening';
  }
  return 'middlegame';
}

/**
 * Distingue une faute de vigilance en position calme, une erreur de calcul en chaos tactique,
 * et une défense unique manquée (Only-Move Defense).
 */
export function classifyMistakeNature(params: {
  turn: PieceColor;
  evalBefore: UciScore | null;
  candidateLines?: readonly PlyLineEval[];
  wdl?: readonly [number, number, number];
}): MistakeNature {
  const lines = params.candidateLines
    ? [...params.candidateLines].sort((a, b) => a.rank - b.rank)
    : [];
  const line1 = lines[0];
  const line2 = lines[1];
  const bestScore = line1?.score ?? params.evalBefore;

  const win1 = bestScore ? scoreToWinPercent(bestScore, params.turn, params.turn) : 50;
  const win2 = line2 ? scoreToWinPercent(line2.score, params.turn, params.turn) : undefined;
  const winGap = win2 !== undefined ? Math.max(0, win1 - win2) : 0;

  // Défense unique : le seul bon coup maintient à flot (~36%..65%) alors que le 2e coup s'écroule
  if (win2 !== undefined && win1 >= 36 && win1 <= 65 && winGap >= 18 && win2 <= 32) {
    return 'only-defense';
  }

  const effectiveWdl = params.wdl ?? line1?.wdl;
  if (effectiveWdl) {
    const sum = effectiveWdl[0] + effectiveWdl[1] + effectiveWdl[2];
    if (sum > 0) {
      const pW = effectiveWdl[0] / sum;
      const pD = effectiveWdl[1] / sum;
      const pL = effectiveWdl[2] / sum;
      if (4 * pW * pL >= 0.44 || (pD < 0.34 && Math.abs(pW - pL) < 0.42)) {
        return 'calculation';
      }
    }
  }

  if (winGap >= 16) {
    return 'calculation';
  }
  if (lines.length >= 3) {
    const win3 = scoreToWinPercent(lines[2]!.score, params.turn, params.turn);
    if (win1 - win3 >= 24) return 'calculation';
  }

  return 'vigilance';
}

/** Vrai si une carte SRS est arrivée à échéance à l'instant `nowMs`. */
export function isSrsCardDue(card: Pick<SrsCard, 'dueAtIso'>, nowMs = Date.now()): boolean {
  const dueMs = Date.parse(card.dueAtIso);
  if (!Number.isFinite(dueMs)) return true;
  return dueMs <= nowMs;
}

/**
 * Planifie la prochaine révision d'une carte selon la qualité de la réponse (SM-2 adaptatif) :
 * - `again` : échec / réponse révélée -> retour à J+1, baisse de facilité
 * - `hard`  : réussi après erreur ou indice -> intervalle × 1.2 (min J+1)
 * - `good`  : réussi du 1er coup sans indice -> J+1 -> J+3 -> J+7 -> round(interval × ease)
 * - `easy`  : maîtrise immédiate -> J+3 -> J+7 -> boost de facilité
 */
export function scheduleSrsCard(
  card: SrsCard,
  grade: SrsReviewGrade,
  nowMs = Date.now(),
): SrsCard {
  const nowIso = new Date(nowMs).toISOString();

  if (grade === 'again') {
    const nextEase = clamp(round2(card.easeFactor - 0.2), MIN_SRS_EASE, MAX_SRS_EASE);
    return {
      ...card,
      reps: 0,
      lapses: card.lapses + 1,
      intervalDays: 1,
      easeFactor: nextEase,
      dueAtIso: new Date(nowMs + DAY_MS).toISOString(),
      lastReviewedAtIso: nowIso,
    };
  }

  if (grade === 'hard') {
    const nextInterval =
      card.intervalDays <= 1
        ? 1
        : clamp(Math.max(2, Math.round(card.intervalDays * 1.2)), 1, MAX_SRS_INTERVAL_DAYS);
    const nextEase = clamp(round2(card.easeFactor - 0.15), MIN_SRS_EASE, MAX_SRS_EASE);
    return {
      ...card,
      reps: Math.max(1, card.reps),
      intervalDays: nextInterval,
      easeFactor: nextEase,
      dueAtIso: new Date(nowMs + nextInterval * DAY_MS).toISOString(),
      lastReviewedAtIso: nowIso,
    };
  }

  if (grade === 'good') {
    const nextReps = card.reps + 1;
    const rawInterval =
      nextReps === 1
        ? 1
        : nextReps === 2
          ? 3
          : nextReps === 3
            ? 7
            : Math.round(Math.max(7, card.intervalDays) * card.easeFactor);
    const nextInterval = clamp(rawInterval, 1, MAX_SRS_INTERVAL_DAYS);
    return {
      ...card,
      reps: nextReps,
      intervalDays: nextInterval,
      dueAtIso: new Date(nowMs + nextInterval * DAY_MS).toISOString(),
      lastReviewedAtIso: nowIso,
    };
  }

  // grade === 'easy'
  const nextReps = card.reps + 1;
  const nextEase = clamp(round2(card.easeFactor + 0.1), MIN_SRS_EASE, MAX_SRS_EASE);
  const rawInterval =
    nextReps === 1
      ? 3
      : nextReps === 2
        ? 7
        : Math.round(Math.max(7, card.intervalDays) * nextEase);
  const nextInterval = clamp(rawInterval, 1, MAX_SRS_INTERVAL_DAYS);
  return {
    ...card,
    reps: nextReps,
    intervalDays: nextInterval,
    easeFactor: nextEase,
    dueAtIso: new Date(nowMs + nextInterval * DAY_MS).toISOString(),
    lastReviewedAtIso: nowIso,
  };
}

/** Agrège les bilans analysés, le deck SRS et l'historique des parties en un tableau de bord factuel. */
export function buildWeaknessDashboard(params: {
  samples: readonly GameWeaknessSample[];
  cards: readonly SrsCard[];
  history?: readonly CompetitionMatchRecord[];
  nowMs?: number;
}): WeaknessDashboardReport {
  const nowMs = params.nowMs ?? Date.now();
  const history = params.history ?? [];

  const dueNow = params.cards.filter((c) => isSrsCardDue(c, nowMs)).length;
  const masteredCards = params.cards.filter((c) => c.intervalDays >= 14 && c.reps >= 3).length;
  const learningCards = params.cards.length - masteredCards;

  const phaseTotals: Record<GamePhaseId, { moves: number; cp: number; win: number; errors: number }> = {
    opening: { moves: 0, cp: 0, win: 0, errors: 0 },
    middlegame: { moves: 0, cp: 0, win: 0, errors: 0 },
    endgame: { moves: 0, cp: 0, win: 0, errors: 0 },
  };

  let winningGames = 0;
  let convertedWins = 0;
  let difficultGames = 0;
  let savedGames = 0;
  let vigCount = 0;
  let calcCount = 0;
  let defCount = 0;

  const openingAgg = new Map<
    string,
    {
      name: string;
      eco?: string;
      sampleGames: number;
      historyGames: number;
      points: number;
      scoredGames: number;
      totalCp: number;
      totalMoves: number;
      errors: number;
    }
  >();

  const ensureOpening = (nameRaw: string | undefined, eco?: string) => {
    const clean = nameRaw?.trim();
    if (!clean) return null;
    const norm = clean.toLowerCase();
    let entry = openingAgg.get(norm);
    if (!entry) {
      entry = {
        name: clean,
        ...(eco ? { eco } : {}),
        sampleGames: 0,
        historyGames: 0,
        points: 0,
        scoredGames: 0,
        totalCp: 0,
        totalMoves: 0,
        errors: 0,
      };
      openingAgg.set(norm, entry);
    } else if (eco && !entry.eco) {
      entry.eco = eco;
    }
    return entry;
  };

  for (const s of params.samples) {
    for (const ph of ['opening', 'middlegame', 'endgame'] as const) {
      const acc = s.phases[ph];
      if (!acc) continue;
      phaseTotals[ph].moves += acc.moves;
      phaseTotals[ph].cp += acc.totalCpLoss;
      phaseTotals[ph].win += acc.totalWinLoss;
      phaseTotals[ph].errors += acc.errors;
    }
    if (s.hadWinningAdvantage && s.outcome !== 'unknown') {
      winningGames += 1;
      if (s.convertedWinningAdvantage) convertedWins += 1;
    }
    if (s.hadLostPosition && s.outcome !== 'unknown') {
      difficultGames += 1;
      if (s.savedLostPosition) savedGames += 1;
    }
    vigCount += s.natures.vigilance ?? 0;
    calcCount += s.natures.calculation ?? 0;
    defCount += s.natures['only-defense'] ?? 0;

    const op = ensureOpening(s.openingName, s.openingEco);
    if (op) {
      op.sampleGames += 1;
      const sampleMoves = s.phases.opening.moves + s.phases.middlegame.moves + s.phases.endgame.moves;
      const sampleCp =
        s.phases.opening.totalCpLoss + s.phases.middlegame.totalCpLoss + s.phases.endgame.totalCpLoss;
      const sampleErr = s.phases.opening.errors + s.phases.middlegame.errors + s.phases.endgame.errors;
      op.totalMoves += sampleMoves;
      op.totalCp += sampleCp;
      op.errors += sampleErr;
      if (s.outcome !== 'unknown' && history.length === 0) {
        op.scoredGames += 1;
        op.points += s.outcome === 'win' ? 1 : s.outcome === 'draw' ? 0.5 : 0;
      }
    }
  }

  // Si aucun bilan complet n'a encore alimenté les compteurs de nature, replier sur les cartes SRS présentes
  if (vigCount + calcCount + defCount === 0 && params.cards.length > 0) {
    for (const c of params.cards) {
      if (c.nature === 'vigilance') vigCount += 1;
      else if (c.nature === 'calculation') calcCount += 1;
      else defCount += 1;
    }
  }

  for (const h of history) {
    const op = ensureOpening(h.openingName);
    if (!op) continue;
    op.historyGames += 1;
    op.scoredGames += 1;
    op.points += h.outcome === 'win' ? 1 : h.outcome === 'draw' ? 0.5 : 0;
  }

  const phaseStats: PhaseWeaknessStat[] = (['opening', 'middlegame', 'endgame'] as const).map((phase) => {
    const t = phaseTotals[phase];
    return {
      phase,
      label: GAME_PHASE_LABELS[phase],
      moveCount: t.moves,
      acpl: t.moves > 0 ? Math.round(t.cp / t.moves) : 0,
      avgWinLoss: t.moves > 0 ? round1(t.win / t.moves) : 0,
      errorRatePct: t.moves > 0 ? round1((t.errors / t.moves) * 100) : 0,
    };
  });

  const eligiblePhases = phaseStats.filter((p) => p.moveCount >= 3);
  const weakestPhase =
    eligiblePhases.length > 0
      ? [...eligiblePhases].sort((a, b) => b.avgWinLoss - a.avgWinLoss || b.acpl - a.acpl)[0]!.phase
      : null;

  const conversionRatePct =
    winningGames > 0 ? Math.round((convertedWins / winningGames) * 100) : null;
  const saveRatePct =
    difficultGames > 0 ? Math.round((savedGames / difficultGames) * 100) : null;

  const totalNatures = vigCount + calcCount + defCount;
  let dominantNature: MistakeNature | null = null;
  if (totalNatures > 0) {
    if (vigCount >= calcCount && vigCount >= defCount) dominantNature = 'vigilance';
    else if (calcCount >= defCount) dominantNature = 'calculation';
    else dominantNature = 'only-defense';
  }

  const weakOpenings: WeakOpeningStat[] = Array.from(openingAgg.values())
    .map((o) => {
      const games = Math.max(o.historyGames, o.sampleGames);
      const winRatePct = o.scoredGames > 0 ? Math.round((o.points / o.scoredGames) * 100) : null;
      const acpl = o.totalMoves > 0 ? Math.round(o.totalCp / o.totalMoves) : null;
      return {
        openingName: o.name,
        ...(o.eco ? { eco: o.eco } : {}),
        games,
        winRatePct,
        acpl,
        errorCount: o.errors,
      };
    })
    .filter((o) => o.games >= 1)
    .sort((a, b) => {
      // Trie en premier les ouvertures à faible taux de réussite ou à fort ACPL
      const scoreA = (a.winRatePct ?? 50) - (a.acpl ?? 30) * 0.45 - a.errorCount * 3;
      const scoreB = (b.winRatePct ?? 50) - (b.acpl ?? 30) * 0.45 - b.errorCount * 3;
      return scoreA - scoreB || b.games - a.games;
    })
    .slice(0, 5);

  let headlineAdvice =
    'Analysez vos parties dans l’onglet Bilan ou jouez en Mode Coach pour alimenter votre cartographie et vos cartes SRS.';
  if (weakestPhase || dominantNature) {
    const parts: string[] = [];
    if (weakestPhase) {
      const phStat = phaseStats.find((p) => p.phase === weakestPhase)!;
      parts.push(
        `Phase prioritaire : ${phStat.label} (ACPL ${phStat.acpl}, ${phStat.errorRatePct}% de coups fautifs)`,
      );
    }
    if (dominantNature === 'vigilance') {
      parts.push('vos erreurs surviennent surtout en position calme (utilisez le Scan visuel Alt avant de lâcher la pièce)');
    } else if (dominantNature === 'calculation') {
      parts.push('vos fautes se concentrent dans le chaos tactique (prenez votre temps sur le voyant Position critique)');
    } else if (dominantNature === 'only-defense') {
      parts.push('travaillez la défense de sang-froid sur les positions à coup unique');
    }
    if (conversionRatePct !== null && conversionRatePct < 65 && winningGames >= 2) {
      parts.push(`soignez la conversion de vos avantages gagnants (${conversionRatePct}% convertis)`);
    }
    headlineAdvice = parts.join(' · ') + '.';
  } else if (weakOpenings.length > 0) {
    const worst = weakOpenings[0]!;
    headlineAdvice = `Ouverture à consolider en priorité : ${worst.openingName} (${worst.winRatePct ?? 0}% de score sur ${worst.games} partie${worst.games > 1 ? 's' : ''}).`;
  }

  return {
    analyzedGamesCount: params.samples.length,
    historyGamesCount: history.length,
    deckSummary: {
      totalCards: params.cards.length,
      dueNow,
      learningCards,
      masteredCards,
    },
    phaseStats,
    weakestPhase,
    conversion: {
      winningGames,
      convertedWins,
      conversionRatePct,
      difficultGames,
      savedGames,
      saveRatePct,
    },
    natureBreakdown: {
      vigilance: vigCount,
      calculation: calcCount,
      onlyDefense: defCount,
      total: totalNatures,
      dominantNature,
    },
    weakOpenings,
    headlineAdvice,
  };
}
