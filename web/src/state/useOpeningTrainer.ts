import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  fenAt, gotoPly as gotoGamePly, legalTargets, needsPromotion, pvToSan, statusAt, turnAt,
  type GameState,
} from '../domain/chessGame';
import type { AdvisorHint } from './useChessApp';
import type { AppOpeningPrefs } from '../components/settings/SettingsModal';
import {
  getPositionContinuations,
  type OpeningContinuation,
  type OpeningEntry,
  type OpeningIndex,
} from '../domain/openings';
import {
  applyTrainerOpponentMove,
  createOpeningSession,
  defaultOpeningProgress,
  filterTrainerOpenings,
  getTrainerArrows,
  getTrainerHintSquare,
  loadOpeningProgress,
  openingId,
  pickRandomOpening,
  pivotToVariation,
  recordOpeningResult,
  requestTrainerHint,
  revealOpeningLine,
  saveOpeningProgress,
  submitTrainerMove,
  type OpeningProgress,
  type OpeningProgressFilter,
  type OpeningTrainerSession,
  type TrainerMode,
  type TrainerSide,
} from '../domain/openingTrainer';
import type { BoardMove } from '../components/board/boardTypes';

export interface OpeningTrainerFilter {
  query: string;
  volume: 'all' | 'A' | 'B' | 'C' | 'D' | 'E';
  status: OpeningProgressFilter;
}

export interface OpeningTrainerEngineOpts {
  prefs: AppOpeningPrefs;
  engineHint: AdvisorHint | null;
  engineHintLoading: boolean;
  hasAdvisorEngine: boolean;
  onRequestEngineAdvice: (g: GameState) => void;
}

export function useOpeningTrainer(active: boolean, index: OpeningIndex | null, engineOpts: OpeningTrainerEngineOpts) {
  const { prefs, engineHint, hasAdvisorEngine, onRequestEngineAdvice } = engineOpts;
  const [progress, setProgress] = useState<OpeningProgress>(() => loadOpeningProgress());
  const [filter, setFilter] = useState<OpeningTrainerFilter>({ query: '', volume: 'all', status: 'all' });
  const [side, setSide] = useState<TrainerSide>('w');
  // Guidé par défaut : accompagne sur les premiers coups avec flèches + variantes
  const [mode, setMode] = useState<TrainerMode>('guided');
  const [session, setSession] = useState<OpeningTrainerSession | null>(null);
  const [runId, setRunId] = useState(0);
  const recordedRunRef = useRef<number>(-1);
  const lastAdvisedFenRef = useRef<string | null>(null);

  const candidates = useMemo(
    () => filterTrainerOpenings(index, { ...filter, progress, limit: 120 }),
    [index, filter, progress],
  );

  const startOpening = useCallback((entry: OpeningEntry, nextSide = side, nextMode = mode) => {
    const created = createOpeningSession(entry, nextSide, nextMode);
    if (!created) return;
    setSession(created);
    setRunId((n) => n + 1);
  }, [side, mode]);

  const startRandom = useCallback(() => {
    if (!index) return;
    const pool = filterTrainerOpenings(index, { ...filter, progress, limit: index.list.length });
    const picked = pickRandomOpening(pool.length > 0 ? pool : index.list);
    if (picked) startOpening(picked);
  }, [index, filter, progress, startOpening]);

  // Démarrage automatique d'une ouverture classique à la première ouverture de l'onglet
  useEffect(() => {
    if (!active || session || !index || index.list.length === 0) return;
    const starter = index.list.find((o) => o.eco === 'C50' && o.name === 'Italian Game')
      ?? pickRandomOpening(index.list);
    if (starter) startOpening(starter);
  }, [active, session, index, startOpening]);

  // Réponse automatique de l'adversaire
  useEffect(() => {
    if (!active || !session || session.status !== 'replying') return;
    const timer = window.setTimeout(() => {
      setSession((s) => (s ? applyTrainerOpponentMove(s) : s));
    }, 320);
    return () => window.clearTimeout(timer);
  }, [active, session?.status, session?.moveIndex, runId]);

  // Enregistrement de la progression une fois par run terminé (mode Test uniquement)
  useEffect(() => {
    if (!session) return;
    if (session.mode !== 'test') return;
    if (session.status !== 'completed' && session.status !== 'revealed') return;
    if (recordedRunRef.current === runId) return;
    recordedRunRef.current = runId;

    const perfect = session.status === 'completed' && session.mistakes === 0 && !session.usedHint;
    setProgress((prev) => {
      const next = recordOpeningResult(prev, session.opening, perfect);
      saveOpeningProgress(next);
      return next;
    });
  }, [session?.status, session?.mode, session?.mistakes, session?.usedHint, session?.opening, runId]);

  const changeSide = useCallback((nextSide: TrainerSide) => {
    setSide(nextSide);
    setSession((cur) => {
      if (!cur) return cur;
      const restarted = createOpeningSession(cur.opening, nextSide, mode);
      if (restarted) setRunId((n) => n + 1);
      return restarted ?? cur;
    });
  }, [mode]);

  const changeMode = useCallback((nextMode: TrainerMode) => {
    setMode(nextMode);
    setSession((cur) => (cur ? { ...cur, mode: nextMode } : cur));
  }, []);

  const playMove = useCallback((m: BoardMove) => {
    const uci = `${m.from}${m.to}${m.promotion ?? ''}`;
    setSession((s) => (s ? submitTrainerMove(s, uci, index) : s));
  }, [index]);

  const selectContinuation = useCallback((cont: OpeningContinuation) => {
    setSession((cur) => {
      if (!cur) return cur;
      const pivoted = pivotToVariation(cur, cont.opening, true);
      if (pivoted) setRunId((n) => n + 1);
      return pivoted ?? cur;
    });
  }, []);

  const hint = useCallback(() => {
    setSession((s) => (s ? requestTrainerHint(s) : s));
  }, []);

  const reveal = useCallback(() => {
    setSession((s) => (s ? revealOpeningLine(s) : s));
  }, []);

  const retry = useCallback(() => {
    setSession((cur) => {
      if (!cur) return cur;
      const restarted = createOpeningSession(cur.opening, cur.side, cur.mode);
      if (restarted) setRunId((n) => n + 1);
      return restarted ?? cur;
    });
  }, []);

  const gotoPly = useCallback((ply: number) => {
    setSession((s) => (s ? { ...s, game: gotoGamePly(s.game, ply) } : s));
  }, []);

  const resetProgress = useCallback(() => {
    const empty = defaultOpeningProgress();
    saveOpeningProgress(empty);
    setProgress(empty);
  }, []);

  const continuations = useMemo<OpeningContinuation[]>(() => {
    if (!session || !index) return [];
    const playedUci = session.game.moves.slice(0, session.game.ply).map((m) => m.uci);
    return getPositionContinuations(index, playedUci, 12);
  }, [session, index]);

  // Au-delà du livre ECO (ou en exploration libre) : conseille automatiquement via le moteur UCI aussi loin que voulu
  const sessionFen = session ? fenAt(session.game) : null;
  useEffect(() => {
    if (!active || !session || !sessionFen) return;
    if (session.mode !== 'guided' || !prefs.continueWithEngine || !hasAdvisorEngine) return;
    const atLive = session.game.ply === session.game.moves.length;
    if (!atLive || statusAt(session.game).result !== '*') return;
    const outOfBook = continuations.length === 0 && (session.status === 'completed' || session.status === 'exploring');
    if (!outOfBook) return;
    if (lastAdvisedFenRef.current === sessionFen) return;
    lastAdvisedFenRef.current = sessionFen;
    onRequestEngineAdvice(session.game);
  }, [active, session, sessionFen, prefs.continueWithEngine, hasAdvisorEngine, continuations.length, onRequestEngineAdvice]);

  const activeEngineHint = useMemo(() => {
    if (!engineHint || !sessionFen || engineHint.fen !== sessionFen) return null;
    return engineHint;
  }, [engineHint, sessionFen]);

  const board = useMemo(() => {
    if (!session) return null;
    const g = session.game;
    const fen = fenAt(g);
    const turn = turnAt(g);
    const status = statusAt(g);
    const lastMove = g.ply > 0 ? { from: g.moves[g.ply - 1]!.from, to: g.moves[g.ply - 1]!.to } : null;
    const atLive = g.ply === g.moves.length;
    const canExploreMore = session.mode === 'guided' && (session.status === 'completed' || session.status === 'exploring') && status.result === '*';
    const canPlay = atLive && (session.status === 'playing' || session.status === 'wrong' || canExploreMore);
    const orientation: 'w' | 'b' = session.side === 'b' ? 'b' : 'w';
    const baseArrows = getTrainerArrows(session, continuations, prefs.showOpeningArrows);
    const arrows = [...baseArrows];
    if (activeEngineHint && activeEngineHint.move.length >= 4 && session.mode === 'guided') {
      const from = activeEngineHint.move.slice(0, 2);
      const to = activeEngineHint.move.slice(2, 4);
      if (!arrows.some((a) => a.from === from && a.to === to)) {
        const engineSan = pvToSan(fen, [activeEngineHint.move], 1)[0] ?? activeEngineHint.move;
        arrows.push({ from, to, rank: arrows.length === 0 ? 0 : 3, label: engineSan });
      }
    }
    return {
      fen,
      turn,
      status,
      orientation,
      lastMove,
      arrows,
      hintSquare: getTrainerHintSquare(session),
      interactive: canPlay,
      humanSide: canPlay ? turn : null,
      legalTargets: (from: string) => legalTargets(g, from),
      needsPromotion: (from: string, to: string) => needsPromotion(g, from, to),
    };
  }, [session, continuations, prefs.showOpeningArrows, activeEngineHint]);

  const currentOpeningId = session ? openingId(session.opening) : null;

  return {
    progress,
    filter,
    setFilter,
    side,
    mode,
    session,
    candidates,
    continuations,
    activeEngineHint,
    currentOpeningId,
    board,
    actions: {
      startOpening,
      startRandom,
      changeSide,
      changeMode,
      playMove,
      selectContinuation,
      hint,
      reveal,
      retry,
      gotoPly,
      resetProgress,
    },
  };
}
