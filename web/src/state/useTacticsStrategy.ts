import { useCallback, useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import {
  TACTICS_STRATEGY_LESSONS,
  type LessonCategory,
  type TacticsStrategyLesson,
} from '../domain/learn/tacticsStrategyCatalog';
import type { ArrowSpec, BoardMove, SquareHighlight } from '../components/board/boardTypes';

const DONE_STORAGE = 'mychess.learn.tacticsStrategyDone.v1';

function loadDone(): string[] {
  try {
    const raw = window.localStorage.getItem(DONE_STORAGE);
    if (!raw) return [];
    const p = JSON.parse(raw);
    return Array.isArray(p) ? p.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveDone(ids: string[]): void {
  try {
    window.localStorage.setItem(DONE_STORAGE, JSON.stringify(ids));
  } catch { /* sandbox / CSP */ }
}

export type LessonAttemptStatus = 'playing' | 'wrong' | 'solved' | 'revealed';

export function useTacticsStrategy(active: boolean) {
  const [category, setCategory] = useState<'all' | LessonCategory>('all');
  const [lessonId, setLessonId] = useState<string>(TACTICS_STRATEGY_LESSONS[0]?.id ?? 'tac-fork');
  const [currentFen, setCurrentFen] = useState<string>(TACTICS_STRATEGY_LESSONS[0]?.fen ?? '');
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [status, setStatus] = useState<LessonAttemptStatus>('playing');
  const [showHint, setShowHint] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [doneIds, setDoneIds] = useState<string[]>(() => loadDone());

  const filtered = useMemo(
    () =>
      category === 'all'
        ? TACTICS_STRATEGY_LESSONS
        : TACTICS_STRATEGY_LESSONS.filter((l) => l.category === category),
    [category],
  );

  const lesson: TacticsStrategyLesson = useMemo(
    () =>
      TACTICS_STRATEGY_LESSONS.find((l) => l.id === lessonId)
      ?? (TACTICS_STRATEGY_LESSONS[0] as TacticsStrategyLesson),
    [lessonId],
  );

  const selectLesson = useCallback((id: string) => {
    const found = TACTICS_STRATEGY_LESSONS.find((l) => l.id === id);
    if (!found) return;
    setLessonId(found.id);
    setCurrentFen(found.fen);
    setLastMove(null);
    setStatus('playing');
    setShowHint(false);
    setFlipped(false);
  }, []);

  const changeCategory = useCallback((cat: 'all' | LessonCategory) => {
    setCategory(cat);
    const list = cat === 'all'
      ? TACTICS_STRATEGY_LESSONS
      : TACTICS_STRATEGY_LESSONS.filter((l) => l.category === cat);
    if (list.length > 0 && !list.some((l) => l.id === lessonId)) {
      selectLesson((list[0] as TacticsStrategyLesson).id);
    }
  }, [lessonId, selectLesson]);

  const playMove = useCallback((move: BoardMove) => {
    if (!active || status === 'solved' || status === 'revealed') return;
    const chess = new Chess(currentFen);
    const played = chess.move({
      from: move.from,
      to: move.to,
      ...(move.promotion ? { promotion: move.promotion } : {}),
    });
    if (!played) return;
    const uci = `${played.from}${played.to}${played.promotion ?? ''}`;
    if (lesson.acceptedUci.includes(uci)) {
      setCurrentFen(chess.fen());
      setLastMove({ from: played.from, to: played.to });
      setStatus('solved');
      setDoneIds((prev) => {
        if (prev.includes(lesson.id)) return prev;
        const next = [...prev, lesson.id];
        saveDone(next);
        return next;
      });
    } else {
      setStatus('wrong');
    }
  }, [active, currentFen, lesson, status]);

  const reveal = useCallback(() => {
    const best = lesson.acceptedUci[0];
    if (best) {
      const chess = new Chess(lesson.fen);
      const played = chess.move({
        from: best.slice(0, 2),
        to: best.slice(2, 4),
        ...(best[4] ? { promotion: best[4] as 'q' | 'r' | 'b' | 'n' } : {}),
      });
      if (played) {
        setCurrentFen(chess.fen());
        setLastMove({ from: played.from, to: played.to });
      }
    }
    setStatus('revealed');
  }, [lesson]);

  const retry = useCallback(() => {
    setCurrentFen(lesson.fen);
    setLastMove(null);
    setStatus('playing');
    setShowHint(false);
  }, [lesson]);

  const nextLesson = useCallback(() => {
    const idx = filtered.findIndex((l) => l.id === lesson.id);
    const next = filtered[(idx + 1) % filtered.length];
    if (next) selectLesson(next.id);
  }, [filtered, lesson.id, selectLesson]);

  const board = useMemo(() => {
    const chess = new Chess(currentFen);
    const turn = chess.turn();
    const orientation: 'w' | 'b' = flipped
      ? (lesson.orientation === 'w' ? 'b' : 'w')
      : lesson.orientation;
    const interactive = status === 'playing' || status === 'wrong';

    const arrows: ArrowSpec[] = [];
    if (showHint || status === 'solved' || status === 'revealed') {
      const best = lesson.acceptedUci[0];
      if (best && best.length >= 4) {
        arrows.push({
          from: best.slice(0, 2),
          to: best.slice(2, 4),
          rank: 0,
          tone: status === 'solved' || status === 'revealed' ? 'best' : 'alt',
        });
      }
    }

    const squareHighlights: SquareHighlight[] =
      status === 'solved' || status === 'revealed'
        ? lesson.focusSquares.map((sq) => ({ square: sq, color: '#cfa861', opacity: 0.3 }))
        : [];

    return {
      fen: currentFen,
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
  }, [currentFen, flipped, lastMove, lesson, showHint, status]);

  return {
    category,
    filtered,
    lesson,
    status,
    showHint,
    doneIds,
    board,
    actions: {
      changeCategory,
      selectLesson,
      playMove,
      reveal,
      retry,
      nextLesson,
      toggleHint: () => setShowHint((v) => !v),
      toggleFlip: () => setFlipped((v) => !v),
    },
  };
}
