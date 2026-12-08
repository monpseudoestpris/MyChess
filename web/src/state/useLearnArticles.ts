import { useCallback, useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { ARTICLES_PART_1 } from '../domain/learn/articlesContentPart1';
import { ARTICLES_PART_2 } from '../domain/learn/articlesContentPart2';
import type { ArticleTopic, LearnArticle } from '../domain/learn/articlesTypes';
import type { ArrowSpec, BoardMove, SquareHighlight } from '../components/board/boardTypes';

export const ALL_LEARN_ARTICLES: readonly LearnArticle[] = [
  ...ARTICLES_PART_1,
  ...ARTICLES_PART_2,
];

const COMPLETED_STORAGE = 'mychess.learn.articlesDone.v1';

function loadDone(): string[] {
  try {
    const raw = window.localStorage.getItem(COMPLETED_STORAGE);
    if (!raw) return [];
    const p = JSON.parse(raw);
    return Array.isArray(p) ? p.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveDone(ids: string[]): void {
  try {
    window.localStorage.setItem(COMPLETED_STORAGE, JSON.stringify(ids));
  } catch { /* sandbox / CSP */ }
}

export type ArticleBoardMode = 'diagram' | 'challenge';
export type ChallengeStatus = 'playing' | 'wrong' | 'solved' | 'revealed';

function applyUci(chess: Chess, uci: string) {
  return chess.move({
    from: uci.slice(0, 2),
    to: uci.slice(2, 4),
    ...(uci[4] ? { promotion: uci[4] as 'q' | 'r' | 'b' | 'n' } : {}),
  });
}

export function useLearnArticles(active: boolean) {
  const [topicFilter, setTopicFilter] = useState<'all' | ArticleTopic>('all');
  const [articleId, setArticleId] = useState<string | null>(ALL_LEARN_ARTICLES[0]?.id ?? null);
  const [boardMode, setBoardMode] = useState<ArticleBoardMode>('diagram');
  const [diagramStep, setDiagramStep] = useState(0);
  const [challengeFen, setChallengeFen] = useState<string>(ALL_LEARN_ARTICLES[0]?.challenge.fen ?? '');
  const [challengeLastMove, setChallengeLastMove] = useState<{ from: string; to: string } | null>(null);
  const [challengeStatus, setChallengeStatus] = useState<ChallengeStatus>('playing');
  const [showHint, setShowHint] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [doneIds, setDoneIds] = useState<string[]>(() => loadDone());

  const filtered = useMemo(
    () =>
      topicFilter === 'all'
        ? ALL_LEARN_ARTICLES
        : ALL_LEARN_ARTICLES.filter((a) => a.topic === topicFilter),
    [topicFilter],
  );

  const article: LearnArticle = useMemo(
    () =>
      ALL_LEARN_ARTICLES.find((a) => a.id === articleId)
      ?? (ALL_LEARN_ARTICLES[0] as LearnArticle),
    [articleId],
  );

  const openArticle = useCallback((id: string) => {
    const found = ALL_LEARN_ARTICLES.find((a) => a.id === id);
    if (!found) return;
    setArticleId(found.id);
    setBoardMode('diagram');
    setDiagramStep(0);
    setChallengeFen(found.challenge.fen);
    setChallengeLastMove(null);
    setChallengeStatus('playing');
    setShowHint(false);
    setFlipped(false);
  }, []);

  const switchBoardMode = useCallback((mode: ArticleBoardMode) => {
    setBoardMode(mode);
    setFlipped(false);
    if (mode === 'challenge') {
      setChallengeFen(article.challenge.fen);
      setChallengeLastMove(null);
      setChallengeStatus('playing');
      setShowHint(false);
    } else {
      setDiagramStep(0);
    }
  }, [article]);

  const diagramState = useMemo(() => {
    const chess = new Chess(article.diagram.fen);
    let lastMove: { from: string; to: string } | null = null;
    for (let i = 0; i < diagramStep && i < article.diagram.lineUci.length; i++) {
      const m = applyUci(chess, article.diagram.lineUci[i] as string);
      if (m) lastMove = { from: m.from, to: m.to };
    }
    return { chess, lastMove };
  }, [article.diagram, diagramStep]);

  const playChallengeMove = useCallback((move: BoardMove) => {
    if (!active || boardMode !== 'challenge') return;
    if (challengeStatus === 'solved' || challengeStatus === 'revealed') return;
    const chess = new Chess(challengeFen);
    const played = chess.move({
      from: move.from,
      to: move.to,
      ...(move.promotion ? { promotion: move.promotion } : {}),
    });
    if (!played) return;
    const uci = `${played.from}${played.to}${played.promotion ?? ''}`;
    if (article.challenge.acceptedUci.includes(uci)) {
      setChallengeFen(chess.fen());
      setChallengeLastMove({ from: played.from, to: played.to });
      setChallengeStatus('solved');
      setDoneIds((prev) => {
        if (prev.includes(article.id)) return prev;
        const next = [...prev, article.id];
        saveDone(next);
        return next;
      });
    } else {
      setChallengeStatus('wrong');
    }
  }, [active, article, boardMode, challengeFen, challengeStatus]);

  const revealChallenge = useCallback(() => {
    const best = article.challenge.acceptedUci[0];
    if (best) {
      const chess = new Chess(article.challenge.fen);
      const played = applyUci(chess, best);
      if (played) {
        setChallengeFen(chess.fen());
        setChallengeLastMove({ from: played.from, to: played.to });
      }
    }
    setChallengeStatus('revealed');
  }, [article]);

  const retryChallenge = useCallback(() => {
    setChallengeFen(article.challenge.fen);
    setChallengeLastMove(null);
    setChallengeStatus('playing');
    setShowHint(false);
  }, [article]);

  const board = useMemo(() => {
    if (boardMode === 'diagram') {
      const { chess, lastMove } = diagramState;
      const baseOrient = article.diagram.orientation;
      const orientation: 'w' | 'b' = flipped ? (baseOrient === 'w' ? 'b' : 'w') : baseOrient;
      const arrows: ArrowSpec[] = [];
      if (diagramStep < article.diagram.lineUci.length) {
        const next = article.diagram.lineUci[diagramStep] as string;
        arrows.push({ from: next.slice(0, 2), to: next.slice(2, 4), rank: 0, tone: 'best' });
      }
      const squareHighlights: SquareHighlight[] = (article.diagram.focusSquares ?? []).map((sq) => ({
        square: sq,
        color: '#cfa861',
        opacity: 0.3,
      }));
      return {
        fen: chess.fen(),
        turn: chess.turn(),
        orientation,
        lastMove,
        inCheck: chess.inCheck(),
        interactive: false,
        humanSide: null,
        arrows,
        squareHighlights,
        legalTargets: () => [] as string[],
        needsPromotion: () => false,
      };
    }

    const chess = new Chess(challengeFen);
    const turn = chess.turn();
    const baseOrient = article.challenge.orientation;
    const orientation: 'w' | 'b' = flipped ? (baseOrient === 'w' ? 'b' : 'w') : baseOrient;
    const interactive = challengeStatus === 'playing' || challengeStatus === 'wrong';
    const arrows: ArrowSpec[] = [];
    if (showHint || challengeStatus === 'solved' || challengeStatus === 'revealed') {
      const best = article.challenge.acceptedUci[0];
      if (best && best.length >= 4) {
        arrows.push({
          from: best.slice(0, 2),
          to: best.slice(2, 4),
          rank: 0,
          tone: challengeStatus === 'solved' || challengeStatus === 'revealed' ? 'best' : 'alt',
        });
      }
    }
    return {
      fen: challengeFen,
      turn,
      orientation,
      lastMove: challengeLastMove,
      inCheck: chess.inCheck(),
      interactive,
      humanSide: interactive ? turn : null,
      arrows,
      squareHighlights: [] as SquareHighlight[],
      legalTargets: (from: string) =>
        chess.moves({ square: from as Square, verbose: true }).map((m) => m.to),
      needsPromotion: (from: string, to: string) =>
        chess.moves({ square: from as Square, verbose: true }).some((m) => m.to === to && Boolean(m.promotion)),
    };
  }, [article, boardMode, challengeFen, challengeLastMove, challengeStatus, diagramState, diagramStep, flipped, showHint]);

  return {
    topicFilter,
    filtered,
    article,
    boardMode,
    diagramStep,
    challengeStatus,
    showHint,
    doneIds,
    board,
    actions: {
      setTopicFilter,
      openArticle,
      switchBoardMode,
      playChallengeMove,
      revealChallenge,
      retryChallenge,
      stepDiagramPrev: () => setDiagramStep((s) => Math.max(0, s - 1)),
      stepDiagramNext: () => setDiagramStep((s) => Math.min(article.diagram.lineUci.length, s + 1)),
      resetDiagram: () => setDiagramStep(0),
      toggleHint: () => setShowHint((v) => !v),
      toggleFlip: () => setFlipped((v) => !v),
    },
  };
}
