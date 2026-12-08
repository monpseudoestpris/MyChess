import { useCallback, useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { START_FEN } from '../domain/chessGame';
import {
  analyzeCenterControl,
  analyzePositionFactors,
  buildCenterHighlights,
  type CenterOverlayScope,
} from '../domain/learn/positionFeatures';
import { CENTER_EXERCISES, type CenterExercise } from '../domain/learn/centerExercises';
import type { ArrowSpec, BoardMove, SquareHighlight } from '../components/board/boardTypes';

const STORAGE_KEY = 'mychess.learn.centerSolved.v1';

function loadSolved(): string[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveSolved(ids: string[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
  } catch { /* sandbox / CSP */ }
}

export type CenterLabMode = 'exercises' | 'sandbox';
export type CenterExerciseStatus = 'playing' | 'wrong' | 'solved' | 'revealed';

export function useCenterLab(active: boolean) {
  const [mode, setMode] = useState<CenterLabMode>('exercises');
  const [scope, setScope] = useState<CenterOverlayScope>('core');
  const [exerciseIdx, setExerciseIdx] = useState(0);
  const [status, setStatus] = useState<CenterExerciseStatus>('playing');
  const [showHint, setShowHint] = useState(false);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [currentFen, setCurrentFen] = useState<string>(() => CENTER_EXERCISES[0]?.fen ?? START_FEN);
  const [sandboxFen, setSandboxFen] = useState<string>(START_FEN);
  const [sandboxLastMove, setSandboxLastMove] = useState<{ from: string; to: string } | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [solvedIds, setSolvedIds] = useState<string[]>(() => loadSolved());

  const exercise: CenterExercise = CENTER_EXERCISES[exerciseIdx] ?? (CENTER_EXERCISES[0] as CenterExercise);
  const activeFen = mode === 'exercises' ? currentFen : sandboxFen;
  const activeLastMove = mode === 'exercises' ? lastMove : sandboxLastMove;

  const factors = useMemo(() => analyzePositionFactors(activeFen), [activeFen]);
  const highlights: SquareHighlight[] = useMemo(
    () => buildCenterHighlights(factors.center, scope),
    [factors.center, scope],
  );

  const selectExercise = useCallback((idx: number) => {
    const next = CENTER_EXERCISES[idx];
    if (!next) return;
    setMode('exercises');
    setExerciseIdx(idx);
    setCurrentFen(next.fen);
    setLastMove(null);
    setStatus('playing');
    setShowHint(false);
    setFlipped(false);
  }, []);

  const loadSandboxFen = useCallback((fen: string) => {
    try {
      const c = new Chess(fen);
      setMode('sandbox');
      setSandboxFen(c.fen());
      setSandboxLastMove(null);
      setFlipped(false);
    } catch { /* ignore invalid FEN */ }
  }, []);

  const playMove = useCallback((move: BoardMove) => {
    if (!active) return;
    const chess = new Chess(activeFen);
    const played = chess.move({
      from: move.from,
      to: move.to,
      ...(move.promotion ? { promotion: move.promotion } : {}),
    });
    if (!played) return;

    if (mode === 'sandbox') {
      setSandboxFen(chess.fen());
      setSandboxLastMove({ from: played.from, to: played.to });
      return;
    }

    if (status === 'solved' || status === 'revealed') return;
    const uci = `${played.from}${played.to}${played.promotion ?? ''}`;
    if (exercise.acceptedUci.includes(uci)) {
      setCurrentFen(chess.fen());
      setLastMove({ from: played.from, to: played.to });
      setStatus('solved');
      setSolvedIds((prev) => {
        if (prev.includes(exercise.id)) return prev;
        const next = [...prev, exercise.id];
        saveSolved(next);
        return next;
      });
    } else {
      setStatus('wrong');
    }
  }, [active, activeFen, mode, status, exercise]);

  const reveal = useCallback(() => {
    const best = exercise.acceptedUci[0];
    if (!best) return;
    const chess = new Chess(exercise.fen);
    const played = chess.move({
      from: best.slice(0, 2),
      to: best.slice(2, 4),
      ...(best[4] ? { promotion: best[4] as 'q' | 'r' | 'b' | 'n' } : {}),
    });
    if (played) {
      setCurrentFen(chess.fen());
      setLastMove({ from: played.from, to: played.to });
    }
    setStatus('revealed');
  }, [exercise]);

  const retry = useCallback(() => {
    setCurrentFen(exercise.fen);
    setLastMove(null);
    setStatus('playing');
    setShowHint(false);
  }, [exercise]);

  const nextExercise = useCallback(() => {
    selectExercise((exerciseIdx + 1) % CENTER_EXERCISES.length);
  }, [exerciseIdx, selectExercise]);

  const board = useMemo(() => {
    const chess = new Chess(activeFen);
    const turn = chess.turn();
    const baseOrientation = mode === 'exercises' ? exercise.orientation : 'w';
    const orientation: 'w' | 'b' = flipped ? (baseOrientation === 'w' ? 'b' : 'w') : baseOrientation;
    const interactive = mode === 'sandbox' || status === 'playing' || status === 'wrong';

    const arrows: ArrowSpec[] = [];
    if (mode === 'exercises' && (showHint || status === 'solved' || status === 'revealed')) {
      const best = exercise.acceptedUci[0];
      if (best && best.length >= 4) {
        arrows.push({
          from: best.slice(0, 2),
          to: best.slice(2, 4),
          rank: 0,
          tone: status === 'solved' || status === 'revealed' ? 'best' : 'alt',
        });
      }
    }

    return {
      fen: activeFen,
      turn,
      orientation,
      lastMove: activeLastMove,
      inCheck: chess.inCheck(),
      interactive,
      humanSide: interactive ? turn : null,
      arrows,
      squareHighlights: highlights,
      legalTargets: (from: string) =>
        chess.moves({ square: from as Square, verbose: true }).map((m) => m.to),
      needsPromotion: (from: string, to: string) =>
        chess.moves({ square: from as Square, verbose: true }).some((m) => m.to === to && Boolean(m.promotion)),
    };
  }, [activeFen, activeLastMove, exercise, flipped, highlights, mode, showHint, status]);

  return {
    mode,
    scope,
    exercise,
    exerciseIdx,
    status,
    showHint,
    solvedIds,
    factors,
    centerReport: analyzeCenterControl(activeFen),
    board,
    actions: {
      setMode,
      setScope,
      selectExercise,
      loadSandboxFen,
      playMove,
      reveal,
      retry,
      nextExercise,
      toggleHint: () => setShowHint((v) => !v),
      toggleFlip: () => setFlipped((v) => !v),
      resetSandbox: () => loadSandboxFen(START_FEN),
    },
  };
}
