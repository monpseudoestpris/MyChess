import { useCallback, useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { MATING_PATTERNS, type MatingPattern } from '../domain/learn/matingPatterns';
import type { ArrowSpec, BoardMove, SquareHighlight } from '../components/board/boardTypes';

const PROGRESS_STORAGE = 'mychess.learn.matingDone.v1';

function loadCompleted(): string[] {
  try {
    const raw = window.localStorage.getItem(PROGRESS_STORAGE);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveCompleted(ids: string[]): void {
  try {
    window.localStorage.setItem(PROGRESS_STORAGE, JSON.stringify(ids));
  } catch { /* sandbox / CSP */ }
}

export type MatingPatternMode = 'demo' | 'practice';
export type MatingPracticeStatus = 'playing' | 'wrong' | 'solved' | 'revealed';

function applyUci(chess: Chess, uci: string) {
  return chess.move({
    from: uci.slice(0, 2),
    to: uci.slice(2, 4),
    ...(uci[4] ? { promotion: uci[4] as 'q' | 'r' | 'b' | 'n' } : {}),
  });
}

export function useMatingPatterns(active: boolean) {
  const [patternIdx, setPatternIdx] = useState(0);
  const [mode, setMode] = useState<MatingPatternMode>('demo');
  const [demoStep, setDemoStep] = useState(0);
  const [practiceStep, setPracticeStep] = useState(0);
  const [status, setStatus] = useState<MatingPracticeStatus>('playing');
  const [showHint, setShowHint] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [masteredIds, setMasteredIds] = useState<string[]>(() => loadCompleted());

  const pattern: MatingPattern = MATING_PATTERNS[patternIdx] ?? (MATING_PATTERNS[0] as MatingPattern);

  const selectPattern = useCallback((idx: number) => {
    if (!MATING_PATTERNS[idx]) return;
    setPatternIdx(idx);
    setDemoStep(0);
    setPracticeStep(0);
    setStatus('playing');
    setShowHint(false);
    setFlipped(false);
  }, []);

  const changeMode = useCallback((nextMode: MatingPatternMode) => {
    setMode(nextMode);
    setDemoStep(0);
    setPracticeStep(0);
    setStatus('playing');
    setShowHint(false);
  }, []);

  const activeStepsCount = mode === 'demo' ? demoStep : practiceStep;

  const positionState = useMemo(() => {
    const chess = new Chess(pattern.fen);
    let lastMove: { from: string; to: string } | null = null;
    for (let i = 0; i < activeStepsCount && i < pattern.solutionUci.length; i++) {
      const m = applyUci(chess, pattern.solutionUci[i] as string);
      if (m) lastMove = { from: m.from, to: m.to };
    }
    return { chess, lastMove };
  }, [pattern, activeStepsCount]);

  const playMove = useCallback((move: BoardMove) => {
    if (!active || mode !== 'practice') return;
    if (status === 'solved' || status === 'revealed') return;

    const chess = new Chess(positionState.chess.fen());
    const played = chess.move({
      from: move.from,
      to: move.to,
      ...(move.promotion ? { promotion: move.promotion } : {}),
    });
    if (!played) return;

    const expectedUci = pattern.solutionUci[practiceStep];
    const playedUci = `${played.from}${played.to}${played.promotion ?? ''}`;
    const isAltImmediateMate = practiceStep === pattern.solutionUci.length - 1 && chess.isCheckmate();

    if (playedUci === expectedUci || isAltImmediateMate) {
      let nextStep = practiceStep + 1;
      if (nextStep < pattern.solutionUci.length) {
        nextStep += 1;
      }
      setPracticeStep(Math.min(nextStep, pattern.solutionUci.length));
      if (nextStep >= pattern.solutionUci.length || isAltImmediateMate) {
        setStatus('solved');
        setMasteredIds((prev) => {
          if (prev.includes(pattern.id)) return prev;
          const next = [...prev, pattern.id];
          saveCompleted(next);
          return next;
        });
      } else {
        setStatus('playing');
      }
    } else {
      setStatus('wrong');
    }
  }, [active, mode, status, positionState.chess, pattern, practiceStep]);

  const reveal = useCallback(() => {
    setPracticeStep(pattern.solutionUci.length);
    setStatus('revealed');
  }, [pattern]);

  const retry = useCallback(() => {
    setPracticeStep(0);
    setStatus('playing');
    setShowHint(false);
  }, []);

  const nextPattern = useCallback(() => {
    selectPattern((patternIdx + 1) % MATING_PATTERNS.length);
  }, [patternIdx, selectPattern]);

  const board = useMemo(() => {
    const { chess, lastMove } = positionState;
    const turn = chess.turn();
    const orientation: 'w' | 'b' = flipped
      ? (pattern.orientation === 'w' ? 'b' : 'w')
      : pattern.orientation;
    const interactive = mode === 'practice' && (status === 'playing' || status === 'wrong');

    const arrows: ArrowSpec[] = [];
    if (mode === 'demo' && demoStep < pattern.solutionUci.length) {
      const nextUci = pattern.solutionUci[demoStep] as string;
      arrows.push({ from: nextUci.slice(0, 2), to: nextUci.slice(2, 4), rank: 0, tone: 'best' });
    } else if (mode === 'practice' && showHint && practiceStep < pattern.solutionUci.length && status !== 'solved') {
      const nextUci = pattern.solutionUci[practiceStep] as string;
      arrows.push({ from: nextUci.slice(0, 2), to: nextUci.slice(2, 4), rank: 0, tone: 'alt' });
    }

    const squareHighlights: SquareHighlight[] =
      mode === 'demo' || status === 'solved' || status === 'revealed'
        ? pattern.focusSquares.map((sq) => ({ square: sq, color: '#cfa861', opacity: 0.3 }))
        : [];

    return {
      fen: chess.fen(),
      turn,
      orientation,
      lastMove,
      inCheck: chess.inCheck(),
      interactive,
      humanSide: interactive ? turn : null,
      arrows,
      squareHighlights,
      legalTargets: (from: string) =>
        chess.moves({ square: from as Square, verbose: true }).map((m) => m.to),
      needsPromotion: (from: string, to: string) =>
        chess.moves({ square: from as Square, verbose: true }).some((m) => m.to === to && Boolean(m.promotion)),
    };
  }, [positionState, flipped, pattern, mode, status, demoStep, showHint, practiceStep]);

  return {
    pattern,
    patternIdx,
    mode,
    demoStep,
    status,
    showHint,
    masteredIds,
    board,
    actions: {
      selectPattern,
      changeMode,
      playMove,
      reveal,
      retry,
      nextPattern,
      stepDemoPrev: () => setDemoStep((s) => Math.max(0, s - 1)),
      stepDemoNext: () => setDemoStep((s) => Math.min(pattern.solutionUci.length, s + 1)),
      resetDemo: () => setDemoStep(0),
      toggleHint: () => setShowHint((v) => !v),
      toggleFlip: () => setFlipped((v) => !v),
    },
  };
}
