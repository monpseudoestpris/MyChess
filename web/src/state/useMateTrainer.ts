import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameDbInfo, GameFilter, GameResultTag, RecentDatabase } from '@rcg/shared';
import { api } from '../services/apiClient';
import { buildGameTree, treeToGameState, type GameTree } from '../domain/gameTree';
import {
  EMPTY_GUESS_STATS,
  createSolveMateSession,
  getGuessBoardView,
  requestGuessHint,
  revealGuessMove,
  submitGuessMove,
  type GuessSession,
  type GuessStats,
} from '../domain/guessMoveSession';

const MOVES_PREF_KEY = 'mychess.mateMovesBefore.v1';

export interface MateFilterState {
  player: string;
  eco: string;
  result: '' | '1-0' | '0-1';
  minElo: string;
  minYear: string;
  maxYear: string;
}

export const EMPTY_MATE_FILTER: MateFilterState = {
  player: '',
  eco: '',
  result: '',
  minElo: '',
  minYear: '',
  maxYear: '',
};

function readMovesPref(): number {
  try {
    const raw = window.localStorage.getItem(MOVES_PREF_KEY);
    if (!raw) return 2;
    const n = Number.parseInt(raw, 10);
    if (Number.isFinite(n) && n >= 1 && n <= 10) return n;
  } catch {
    /* sandbox / CSP */
  }
  return 2;
}

function writeMovesPref(n: number): void {
  try {
    window.localStorage.setItem(MOVES_PREF_KEY, String(n));
  } catch {
    /* sandbox / CSP */
  }
}

function parsePositiveInt(raw: string): number | undefined {
  const n = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

function toGameFilter(f: MateFilterState, movesBeforeMate: number): GameFilter {
  const minElo = parsePositiveInt(f.minElo);
  const minYear = parsePositiveInt(f.minYear);
  const maxYear = parsePositiveInt(f.maxYear);
  return {
    endsInMate: true,
    minPlies: Math.max(2, movesBeforeMate * 2),
    ...(f.player.trim() ? { player: f.player.trim() } : {}),
    ...(f.eco.trim() ? { eco: f.eco.trim().toUpperCase() } : {}),
    ...(f.result ? { result: f.result as GameResultTag } : {}),
    ...(minElo !== undefined ? { minElo } : {}),
    ...(minYear !== undefined ? { minYear } : {}),
    ...(maxYear !== undefined ? { maxYear } : {}),
  };
}

export function useMateTrainer(active: boolean) {
  const [database, setDatabase] = useState<GameDbInfo>({ loaded: false, filePath: null, totalGames: 0 });
  const [recent, setRecent] = useState<RecentDatabase[]>([]);
  const [movesBeforeMate, setMovesBeforeMateState] = useState<number>(() => readMovesPref());
  const [filter, setFilter] = useState<MateFilterState>(EMPTY_MATE_FILTER);
  const [tree, setTree] = useState<GameTree | null>(null);
  const [session, setSession] = useState<GuessSession | null>(null);
  const [stats, setStats] = useState<GuessStats>(EMPTY_GUESS_STATS);
  const [matesSolved, setMatesSolved] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [loadingDb, setLoadingDb] = useState(false);
  const [loadingNext, setLoadingNext] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reqIdRef = useRef(0);
  const statsRef = useRef<GuessStats>(EMPTY_GUESS_STATS);
  statsRef.current = stats;

  const refreshStatus = useCallback(async () => {
    setLoadingDb(true);
    try {
      const res = await api.getDatabaseStatus();
      setDatabase(res.database);
      setRecent(res.recent);
      if (res.loadError) setError(res.loadError);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erreur lors du chargement de la base');
    } finally {
      setLoadingDb(false);
    }
  }, []);

  // Synchronise le statut de la base active à chaque ouverture de l'onglet Mats
  useEffect(() => {
    if (!active) return;
    void refreshStatus();
  }, [active, refreshStatus]);

  const openDatabase = useCallback(async (filePath: string) => {
    setLoadingDb(true);
    setError(null);
    try {
      const res = await api.openDatabase(filePath);
      setDatabase(res.database);
      setRecent(res.recent);
      setTree(null);
      setSession(null);
      setFlipped(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible d'ouvrir la base");
    } finally {
      setLoadingDb(false);
    }
  }, []);

  const setMovesBeforeMate = useCallback((nextRaw: number) => {
    const clamped = Math.max(1, Math.min(10, Math.floor(nextRaw || 1)));
    setMovesBeforeMateState(clamped);
    writeMovesPref(clamped);
    // Si une partie avec mat est déjà chargée, repositionne immédiatement à N coups avant le mat
    setTree((curTree) => {
      if (curTree) {
        const nextSess = createSolveMateSession(curTree, clamped, statsRef.current);
        if (nextSess) {
          setSession(nextSess);
          setFlipped(false);
        }
      }
      return curTree;
    });
  }, []);

  const nextMate = useCallback(async (overrideMoves?: number, overrideFilter?: MateFilterState) => {
    const reqId = ++reqIdRef.current;
    const n = overrideMoves ?? movesBeforeMate;
    const f = overrideFilter ?? filter;
    setLoadingNext(true);
    setError(null);
    setFlipped(false);
    try {
      const { game } = await api.pickRandomDatabaseGame(toGameFilter(f, n));
      if (reqId !== reqIdRef.current) return;
      const built = buildGameTree(game);
      const nextSess = createSolveMateSession(built, n, statsRef.current);
      if (!nextSess) {
        setError('La partie tirée ne se termine pas par un mat valide — réessayez.');
        return;
      }
      setTree(built);
      setSession(nextSess);
    } catch (e) {
      if (reqId === reqIdRef.current) {
        setError(e instanceof Error ? e.message : 'Aucune partie terminée par mat trouvée avec ces filtres');
      }
    } finally {
      if (reqId === reqIdRef.current) setLoadingNext(false);
    }
  }, [movesBeforeMate, filter]);

  const playMove = useCallback((move: { from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n' }) => {
    if (!tree || !session || session.status !== 'playing') return;
    const next = submitGuessMove(tree, session, move);
    setSession(next);
    setStats(next.stats);
    if (session.status === 'playing' && next.status === 'solved') {
      setMatesSolved((c) => c + 1);
    }
  }, [tree, session]);

  const hint = useCallback(() => {
    setSession((cur) => (cur ? requestGuessHint(cur) : cur));
  }, []);

  const reveal = useCallback(() => {
    if (!tree || !session) return;
    const next = revealGuessMove(tree, session);
    setSession(next);
    setStats(next.stats);
  }, [tree, session]);

  const retry = useCallback(() => {
    if (!tree) return;
    const next = createSolveMateSession(tree, movesBeforeMate, statsRef.current);
    if (next) {
      setSession(next);
      setFlipped(false);
    }
  }, [tree, movesBeforeMate]);

  const resetStats = useCallback(() => {
    setStats(EMPTY_GUESS_STATS);
    setMatesSolved(0);
    setSession((cur) => (cur ? { ...cur, stats: EMPTY_GUESS_STATS } : cur));
  }, []);

  const board = useMemo(
    () => (tree && session ? getGuessBoardView(tree, session) : null),
    [tree, session],
  );

  const orientation: 'w' | 'b' = board
    ? (flipped ? (board.orientation === 'w' ? 'b' : 'w') : board.orientation)
    : 'w';

  const currentGameState = useMemo(() => {
    if (!tree || !session) return null;
    return treeToGameState(tree, session.currentNodeId);
  }, [tree, session]);

  return {
    database,
    recent,
    movesBeforeMate,
    filter,
    setFilter,
    tree,
    session,
    stats,
    matesSolved,
    board,
    orientation,
    currentGameState,
    loadingDb,
    loadingNext,
    error,
    setError,
    actions: {
      openDatabase,
      setMovesBeforeMate,
      nextMate,
      playMove,
      hint,
      reveal,
      retry,
      resetStats,
      toggleFlip: () => setFlipped((v) => !v),
    },
  };
}
