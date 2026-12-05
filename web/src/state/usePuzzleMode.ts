import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  EloUpdateResult, PuzzleDatasetStatus, PuzzleFilter, PuzzleProgress,
} from '@rcg/shared';
import { api } from '../services/apiClient';
import {
  fenAt, gotoPly as gotoGamePly, legalTargets, needsPromotion, statusAt, turnAt,
} from '../domain/chessGame';
import {
  applyIntroMove,
  applyOpponentReply,
  createPuzzleSession,
  getPuzzleHintArrows,
  getPuzzleHintSquare,
  requestPuzzleHint,
  revealPuzzleSolution,
  submitPuzzleMove,
  type PuzzleSessionState,
} from '../domain/puzzleSession';
import type { BoardMove } from '../components/board/boardTypes';

const EMPTY_DATASET: PuzzleDatasetStatus = {
  loaded: false,
  filePath: null,
  indexedCount: 0,
  minRating: 0,
  maxRating: 0,
  themes: [],
};

const DEFAULT_PROGRESS: PuzzleProgress = {
  filePath: null,
  rating: 1200,
  solved: 0,
  failed: 0,
  streak: 0,
  bestStreak: 0,
  recentIds: [],
};

export interface PuzzleFilterState {
  adaptive: boolean;
  minRating: number;
  maxRating: number;
  theme: string;
}

export function usePuzzleMode(active: boolean) {
  const [dataset, setDataset] = useState<PuzzleDatasetStatus>(EMPTY_DATASET);
  const [progress, setProgress] = useState<PuzzleProgress>(DEFAULT_PROGRESS);
  const [initialized, setInitialized] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [loadingFile, setLoadingFile] = useState(false);
  const [loadingNext, setLoadingNext] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<PuzzleFilterState>({
    adaptive: true,
    minRating: 800,
    maxRating: 2200,
    theme: '',
  });
  const [session, setSession] = useState<PuzzleSessionState | null>(null);
  const [lastUpdate, setLastUpdate] = useState<EloUpdateResult | null>(null);

  const reqIdRef = useRef(0);
  const recordedPuzzleRef = useRef<string | null>(null);
  const filterRef = useRef(filter);
  filterRef.current = filter;

  const buildFilter = useCallback((f: PuzzleFilterState): PuzzleFilter => ({
    adaptive: f.adaptive,
    ...(!f.adaptive ? { minRating: f.minRating, maxRating: f.maxRating } : {}),
    ...(f.theme ? { theme: f.theme } : {}),
  }), []);

  const fetchNext = useCallback(async (overrideFilter?: PuzzleFilterState) => {
    const reqId = ++reqIdRef.current;
    setLoadingNext(true);
    setError(null);
    setLastUpdate(null);
    try {
      const { puzzle } = await api.nextPuzzle(buildFilter(overrideFilter ?? filterRef.current));
      if (reqId !== reqIdRef.current) return;
      recordedPuzzleRef.current = null;
      setSession(createPuzzleSession(puzzle));
    } catch (e) {
      if (reqId !== reqIdRef.current) return;
      setError(e instanceof Error ? e.message : 'Impossible de charger un problème');
    } finally {
      if (reqId === reqIdRef.current) setLoadingNext(false);
    }
  }, [buildFilter]);

  // Chargement paresseux du statut au premier passage sur l'onglet Problèmes
  useEffect(() => {
    if (!active || initialized) return;
    let cancelled = false;
    setLoadingStatus(true);
    setError(null);
    api.getPuzzleStatus()
      .then((res) => {
        if (cancelled) return;
        setDataset(res.dataset);
        setProgress(res.progress);
        setInitialized(true);
        if (res.loadError) setError(res.loadError);
        if (res.dataset.loaded) {
          void fetchNext();
        }
      })
      .catch((e) => {
        if (cancelled) return;
        setInitialized(true);
        setError(e instanceof Error ? e.message : 'Erreur chargement statut puzzles');
      })
      .finally(() => {
        if (!cancelled) setLoadingStatus(false);
      });
    return () => { cancelled = true; };
  }, [active, initialized, fetchNext]);

  // Animation du coup d'amorce (moves[0]) et des réponses adverses
  useEffect(() => {
    if (!session) return;
    if (session.status === 'intro') {
      const t = window.setTimeout(() => setSession((s) => (s ? applyIntroMove(s) : s)), 320);
      return () => window.clearTimeout(t);
    }
    if (session.status === 'replying') {
      const t = window.setTimeout(() => setSession((s) => (s ? applyOpponentReply(s) : s)), 350);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [session?.status, session?.moveIndex, session?.puzzle.id]);

  // Enregistrement automatique du résultat (une seule fois par puzzle)
  useEffect(() => {
    if (!session) return;
    if (session.status !== 'solved' && session.status !== 'failed') return;
    if (recordedPuzzleRef.current === session.puzzle.id) return;
    recordedPuzzleRef.current = session.puzzle.id;

    const solved = session.status === 'solved';
    const usedHint = session.usedHint || session.mistakes > 0;
    api.recordPuzzleResult({
      puzzleId: session.puzzle.id,
      puzzleRating: session.puzzle.rating,
      solved,
      usedHint,
    })
      .then((res) => {
        setProgress(res.progress);
        setLastUpdate(res.update);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Erreur sauvegarde progression'));
  }, [session?.status, session?.puzzle.id, session?.puzzle.rating, session?.usedHint, session?.mistakes]);

  const loadFile = useCallback(async (filePath: string) => {
    const trimmed = filePath.trim();
    if (!trimmed) return;
    setLoadingFile(true);
    setError(null);
    try {
      const res = await api.loadPuzzleFile(trimmed);
      setDataset(res.dataset);
      setProgress(res.progress);
      setInitialized(true);
      await fetchNext();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Impossible de charger ce fichier');
    } finally {
      setLoadingFile(false);
    }
  }, [fetchNext]);

  const playMove = useCallback((m: BoardMove) => {
    const uci = `${m.from}${m.to}${m.promotion ?? ''}`;
    setSession((s) => (s ? submitPuzzleMove(s, uci) : s));
  }, []);

  const hint = useCallback(() => {
    setSession((s) => (s ? requestPuzzleHint(s) : s));
  }, []);

  const reveal = useCallback(() => {
    setSession((s) => (s ? revealPuzzleSolution(s) : s));
  }, []);

  const retry = useCallback(() => {
    setSession((s) => (s ? createPuzzleSession(s.puzzle) : s));
  }, []);

  const gotoPly = useCallback((ply: number) => {
    setSession((s) => (s ? { ...s, game: gotoGamePly(s.game, ply) } : s));
  }, []);

  const updateProgress = useCallback(async (patch: { rating?: number; resetStats?: boolean }) => {
    setError(null);
    try {
      const next = await api.updatePuzzleProgress(patch);
      setProgress(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erreur mise à jour progression');
    }
  }, []);

  const board = useMemo(() => {
    if (!session) return null;
    const g = session.game;
    const fen = fenAt(g);
    const turn = turnAt(g);
    const status = statusAt(g);
    const lastMove = g.ply > 0 ? { from: g.moves[g.ply - 1]!.from, to: g.moves[g.ply - 1]!.to } : null;
    const canPlay = (session.status === 'playing' || session.status === 'wrong') && g.ply === g.moves.length;
    return {
      fen,
      turn,
      status,
      orientation: session.playerColor,
      lastMove,
      arrows: getPuzzleHintArrows(session),
      hintSquare: getPuzzleHintSquare(session),
      interactive: canPlay,
      humanSide: canPlay ? session.playerColor : null,
      legalTargets: (from: string) => legalTargets(g, from),
      needsPromotion: (from: string, to: string) => needsPromotion(g, from, to),
    };
  }, [session]);

  return {
    dataset,
    progress,
    loadingStatus,
    loadingFile,
    loadingNext,
    error,
    setError,
    filter,
    setFilter,
    session,
    lastUpdate,
    board,
    actions: {
      loadFile,
      fetchNext,
      playMove,
      hint,
      reveal,
      retry,
      gotoPly,
      updateProgress,
    },
  };
}
