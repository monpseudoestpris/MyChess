import {
  fromPgn, gotoPly, newGame, playUci, turnAt,
  type GameState,
} from './chessGame';
import {
  getPositionContinuations, searchOpenings,
  type OpeningContinuation, type OpeningEntry, type OpeningIndex,
} from './openings';
import type { ArrowSpec } from '../components/board/boardTypes';

export type TrainerSide = 'w' | 'b' | 'both';
export type TrainerMode = 'test' | 'guided';
export type TrainerStatus = 'playing' | 'replying' | 'wrong' | 'completed' | 'revealed' | 'exploring';

export interface OpeningTrainerSession {
  readonly opening: OpeningEntry;
  /** Séquence complète de coups UCI de la ligne d'ouverture. */
  readonly lineUci: readonly string[];
  /** Séquence complète de coups SAN correspondante. */
  readonly lineSan: readonly string[];
  readonly side: TrainerSide;
  readonly mode: TrainerMode;
  readonly game: GameState;
  /** Index du prochain coup attendu dans `lineUci`. */
  readonly moveIndex: number;
  readonly status: TrainerStatus;
  readonly mistakes: number;
  /** 0 = aucun indice, 1 = case de départ, 2 = flèche du coup complet. */
  readonly hintLevel: 0 | 1 | 2;
  readonly usedHint: boolean;
  readonly lastWrongSan?: string;
}

export interface OpeningMasteryRecord {
  attempts: number;
  perfect: number;
  streak: number;
  lastPracticedAt: number;
}

export interface OpeningProgress {
  records: Record<string, OpeningMasteryRecord>;
  totalCompleted: number;
  totalPerfect: number;
  streak: number;
  bestStreak: number;
}

export type OpeningProgressFilter = 'all' | 'to-review' | 'mastered';

export function openingId({ eco, key: fenId }: OpeningEntry): string {
  return `${eco}:${fenId}`;
}

export function isOpeningMastered(rec?: OpeningMasteryRecord): boolean {
  return Boolean(rec && rec.perfect >= 1);
}

export function defaultOpeningProgress(): OpeningProgress {
  return { records: {}, totalCompleted: 0, totalPerfect: 0, streak: 0, bestStreak: 0 };
}

function isPlayerTurn(side: TrainerSide, turn: 'w' | 'b'): boolean {
  return side === 'both' || side === turn;
}

/** Crée une session d'apprentissage à partir d'une entrée ECO. Retourne null si le PGN est vide/invalide. */
export function createOpeningSession(
  opening: OpeningEntry,
  side: TrainerSide = 'w',
  mode: TrainerMode = 'guided',
): OpeningTrainerSession | null {
  const parsed = fromPgn(opening.pgn);
  if (!parsed || parsed.moves.length === 0) return null;
  const lineUci = parsed.moves.map((m) => m.uci);
  const lineSan = parsed.moves.map((m) => m.san);
  const game = newGame();
  const status: TrainerStatus = isPlayerTurn(side, turnAt(game)) ? 'playing' : 'replying';
  return {
    opening,
    lineUci,
    lineSan,
    side,
    mode,
    game,
    moveIndex: 0,
    status,
    mistakes: 0,
    hintLevel: 0,
    usedHint: false,
  };
}

/**
 * Bascule la session vers une variante qui prolonge (ou partage un préfixe avec) la position courante,
 * en conservant les coups déjà joués jusqu'au point de divergence + éventuellement 1 coup avancé.
 */
export function pivotToVariation(
  session: OpeningTrainerSession,
  nextOpening: OpeningEntry,
  advanceOneMove = false,
): OpeningTrainerSession | null {
  const fresh = createOpeningSession(nextOpening, session.side, session.mode);
  if (!fresh) return null;

  const currentPlayed = session.game.moves.slice(0, session.game.ply).map((m) => m.uci);
  let common = 0;
  while (common < currentPlayed.length && common < fresh.lineUci.length && currentPlayed[common] === fresh.lineUci[common]) {
    common += 1;
  }
  const targetPly = advanceOneMove ? Math.min(fresh.lineUci.length, common + 1) : common;

  let g = newGame();
  for (let i = 0; i < targetPly; i++) {
    const next = playUci(g, fresh.lineUci[i] as string);
    if (!next) break;
    g = next;
  }
  const moveIndex = g.moves.length;
  const status: TrainerStatus = moveIndex >= fresh.lineUci.length
    ? 'completed'
    : (isPlayerTurn(fresh.side, turnAt(g)) ? 'playing' : 'replying');

  return {
    ...fresh,
    game: g,
    moveIndex,
    status,
  };
}

/** Joue le coup automatique de l'adversaire lorsque ce n'est pas au joueur de jouer. */
export function applyTrainerOpponentMove(session: OpeningTrainerSession): OpeningTrainerSession {
  if (session.status !== 'replying') return session;
  const nextUci = session.lineUci[session.moveIndex];
  if (!nextUci) return { ...session, status: 'completed' };
  const nextGame = playUci(gotoPly(session.game, session.game.moves.length), nextUci);
  if (!nextGame) return { ...session, status: 'completed' };
  const nextIndex = session.moveIndex + 1;
  if (nextIndex >= session.lineUci.length) {
    return { ...session, game: nextGame, moveIndex: nextIndex, status: 'completed', hintLevel: 0 };
  }
  const nextStatus: TrainerStatus = isPlayerTurn(session.side, turnAt(nextGame)) ? 'playing' : 'replying';
  return {
    ...session,
    game: nextGame,
    moveIndex: nextIndex,
    status: nextStatus,
    hintLevel: 0,
  };
}

/**
 * Valide un coup joué par l'utilisateur contre le prochain coup attendu de l'ouverture.
 * En mode Guidé, si l'utilisateur joue une autre continuation théorique connue dans `index`,
 * la session pivote directement dans cette variante pour permettre l'exploration libre.
 */
export function submitTrainerMove(
  session: OpeningTrainerSession,
  uci: string,
  index: OpeningIndex | null = null,
): OpeningTrainerSession {
  const canContinueGuided = session.mode === 'guided' && (session.status === 'completed' || session.status === 'exploring');
  if (session.status !== 'playing' && session.status !== 'wrong' && !canContinueGuided) {
    return session;
  }
  const liveGame = gotoPly(session.game, session.game.moves.length);
  const expected = session.lineUci[session.moveIndex];

  const candidate = playUci(liveGame, uci);
  if (!candidate) return session;

  if (expected && uci === expected) {
    const nextIndex = session.moveIndex + 1;
    if (nextIndex >= session.lineUci.length) {
      return {
        ...session,
        game: candidate,
        moveIndex: nextIndex,
        status: 'completed',
        hintLevel: 0,
        lastWrongSan: undefined,
      };
    }
    const nextStatus: TrainerStatus = isPlayerTurn(session.side, turnAt(candidate)) ? 'playing' : 'replying';
    return {
      ...session,
      game: candidate,
      moveIndex: nextIndex,
      status: nextStatus,
      hintLevel: 0,
      lastWrongSan: undefined,
    };
  }

  // En mode Guidé : autorise de bifurquer vers une autre variante ECO connue ou de continuer librement au-delà du livre
  if (session.mode === 'guided') {
    if (index) {
      const playedUci = liveGame.moves.map((m) => m.uci);
      const alt = getPositionContinuations(index, playedUci, 30).find((c) => c.uci === uci);
      if (alt) {
        const pivoted = pivotToVariation(
          { ...session, game: liveGame },
          alt.opening,
          true,
        );
        if (pivoted) return pivoted;
      }
    }
    return {
      ...session,
      game: candidate,
      moveIndex: candidate.moves.length,
      status: 'exploring',
      hintLevel: 0,
      lastWrongSan: undefined,
    };
  }

  if (!expected) return session;

  const playedSan = candidate.moves[candidate.moves.length - 1]?.san ?? uci;
  return {
    ...session,
    game: liveGame,
    status: 'wrong',
    mistakes: session.mistakes + 1,
    lastWrongSan: playedSan,
  };
}

/** Incrémente l'indice : 1 = case source, 2 = flèche du coup attendu. */
export function requestTrainerHint(session: OpeningTrainerSession): OpeningTrainerSession {
  if (session.status !== 'playing' && session.status !== 'wrong') return session;
  const nextLevel: 0 | 1 | 2 = session.hintLevel === 0 ? 1 : 2;
  return { ...session, hintLevel: nextLevel, usedHint: true };
}

/** Révèle le reste de la ligne d'ouverture sur le plateau. */
export function revealOpeningLine(session: OpeningTrainerSession): OpeningTrainerSession {
  if (session.status === 'completed' || session.status === 'revealed') return session;
  let g = gotoPly(session.game, session.game.moves.length);
  let idx = session.moveIndex;
  while (idx < session.lineUci.length) {
    const next = playUci(g, session.lineUci[idx] as string);
    if (!next) break;
    g = next;
    idx += 1;
  }
  return {
    ...session,
    game: g,
    moveIndex: idx,
    status: 'revealed',
    hintLevel: 0,
    usedHint: true,
    lastWrongSan: undefined,
  };
}

/**
 * Flèches affichées sur le plateau :
 * - En mode Test : uniquement la flèche principale (rank 0) si l'indice niveau 2 est demandé.
 * - En mode Guidé : flèche principale verte (rank 0) pour le prochain coup de la ligne active,
 *   plus jusqu'à 3 flèches secondaires (rank 1..3) pour les principales variantes alternatives.
 */
export function getTrainerArrows(
  session: OpeningTrainerSession,
  continuations: readonly OpeningContinuation[] = [],
  showVariantArrows = true,
): ArrowSpec[] {
  const arrows: ArrowSpec[] = [];
  const seen = new Set<string>();
  const atLive = session.game.ply === session.game.moves.length;

  const pushArrow = (uci: string, rank: number, label?: string) => {
    if (uci.length < 4) return;
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const id = `${from}${to}`;
    if (seen.has(id)) return;
    seen.add(id);
    arrows.push(label ? { from, to, rank, label } : { from, to, rank });
  };

  if (session.mode === 'test') {
    if ((session.status === 'playing' || session.status === 'wrong') && atLive && session.hintLevel >= 2) {
      const expected = session.lineUci[session.moveIndex];
      const expectedSan = session.lineSan[session.moveIndex];
      if (expected) pushArrow(expected, 0, expectedSan);
    }
    return arrows;
  }

  // Mode Guidé
  const mainNext = session.lineUci[session.game.ply];
  const mainNextSan = session.lineSan[session.game.ply];
  if (mainNext) pushArrow(mainNext, 0, mainNextSan);

  if (showVariantArrows) {
    let rank = mainNext ? 1 : 0;
    for (const c of continuations) {
      if (rank > 3) break;
      const before = arrows.length;
      pushArrow(c.uci, rank, c.san);
      if (arrows.length > before) rank += 1;
    }
  }
  return arrows;
}

export function getTrainerHintSquare(session: OpeningTrainerSession): string | null {
  if (session.status !== 'playing' && session.status !== 'wrong') return null;
  if (session.mode !== 'guided' && session.hintLevel < 1) return null;
  const expected = session.lineUci[session.moveIndex];
  return expected && expected.length >= 2 ? expected.slice(0, 2) : null;
}

/** Enregistre le résultat d'une session terminée (uniquement en mode Test). */
export function recordOpeningResult(
  progress: OpeningProgress,
  opening: OpeningEntry,
  perfect: boolean,
  now = Date.now(),
): OpeningProgress {
  const id = openingId(opening);
  const prev = progress.records[id] ?? { attempts: 0, perfect: 0, streak: 0, lastPracticedAt: 0 };
  const nextRecord: OpeningMasteryRecord = {
    attempts: prev.attempts + 1,
    perfect: prev.perfect + (perfect ? 1 : 0),
    streak: perfect ? prev.streak + 1 : 0,
    lastPracticedAt: now,
  };
  const nextStreak = perfect ? progress.streak + 1 : 0;
  return {
    records: { ...progress.records, [id]: nextRecord },
    totalCompleted: progress.totalCompleted + 1,
    totalPerfect: progress.totalPerfect + (perfect ? 1 : 0),
    streak: nextStreak,
    bestStreak: Math.max(progress.bestStreak, nextStreak),
  };
}

export function filterTrainerOpenings(
  index: OpeningIndex | null,
  opts: {
    query: string;
    volume: 'all' | 'A' | 'B' | 'C' | 'D' | 'E';
    status: OpeningProgressFilter;
    progress: OpeningProgress;
    limit?: number;
  },
): OpeningEntry[] {
  if (!index) return [];
  const base = opts.query.trim() ? searchOpenings(index, opts.query, index.list.length) : index.list;
  const out: OpeningEntry[] = [];
  const cap = opts.limit ?? 80;
  for (const entry of base) {
    if (opts.volume !== 'all' && entry.eco[0] !== opts.volume) continue;
    const rec = opts.progress.records[openingId(entry)];
    if (opts.status === 'mastered' && !isOpeningMastered(rec)) continue;
    if (opts.status === 'to-review' && (!rec || isOpeningMastered(rec))) continue;
    out.push(entry);
    if (out.length >= cap) break;
  }
  return out;
}

/** Choisit une ouverture aléatoire non triviale (au moins 4 demi-coups si possible). */
export function pickRandomOpening(
  candidates: readonly OpeningEntry[],
  rng: () => number = Math.random,
): OpeningEntry | null {
  if (candidates.length === 0) return null;
  const substantive = candidates.filter((o) => o.pgn.split(/\s+/).filter((t) => !/^\d+\.$/.test(t)).length >= 4);
  const pool = substantive.length > 0 ? substantive : candidates;
  return pool[Math.floor(rng() * pool.length)] ?? null;
}

const STORAGE_KEY = 'mychess.openingProgress.v1';

export function loadOpeningProgress(): OpeningProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultOpeningProgress();
    const parsed = JSON.parse(raw) as Partial<OpeningProgress>;
    return {
      records: parsed.records && typeof parsed.records === 'object' ? parsed.records : {},
      totalCompleted: typeof parsed.totalCompleted === 'number' ? parsed.totalCompleted : 0,
      totalPerfect: typeof parsed.totalPerfect === 'number' ? parsed.totalPerfect : 0,
      streak: typeof parsed.streak === 'number' ? parsed.streak : 0,
      bestStreak: typeof parsed.bestStreak === 'number' ? parsed.bestStreak : 0,
    };
  } catch {
    return defaultOpeningProgress();
  }
}

export function saveOpeningProgress(progress: OpeningProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch { /* sandbox / CSP */ }
}
