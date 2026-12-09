import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  buildWeaknessDashboard,
  isSrsCardDue,
  type CompetitionMatchRecord,
  type GameWeaknessSample,
  type GameWeaknessSampleInput,
  type PieceColor,
  type SrsCard,
  type SrsCardInput,
  type SrsReviewGrade,
  type SrsStatusResponse,
  type WeaknessDashboardReport,
} from '@rcg/shared';
import type { ArrowSpec, BoardMove, SquareHighlight } from '../components/board/boardTypes';
import {
  START_FEN,
  fenAt,
  legalTargets,
  needsPromotion,
  newGame,
  playUci,
  pvToSan,
  statusAt,
  turnAt,
} from '../domain/chessGame';
import { api } from '../services/apiClient';

export type SrsSubView = 'review' | 'weaknesses';
export type SrsDrillMode = 'both' | 'fix' | 'punish';
export type SrsQueueFilter = 'due' | 'all';
export type SrsStage = 'fix' | 'punish';
export type SrsStageStatus = 'playing' | 'solved' | 'revealed';

export interface SrsFeedbackBanner {
  readonly tone: 'ok' | 'warn' | 'err';
  readonly text: string;
}

export function useSrsTrainer(
  _active: boolean,
  playerHistory: readonly CompetitionMatchRecord[] = [],
) {
  const [subView, setSubView] = useState<SrsSubView>('review');
  const [drillMode, setDrillMode] = useState<SrsDrillMode>('both');
  const [queueFilter, setQueueFilter] = useState<SrsQueueFilter>('due');

  const [cards, setCards] = useState<SrsCard[]>([]);
  const [samples, setSamples] = useState<GameWeaknessSample[]>([]);
  const [dueCount, setDueCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const [stage, setStage] = useState<SrsStage>('fix');
  const [stageStatus, setStageStatus] = useState<SrsStageStatus>('playing');
  const [resolvedUci, setResolvedUci] = useState<string | null>(null);
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0);
  const [hadPenaltyOnCard, setHadPenaltyOnCard] = useState(false);
  const [feedback, setFeedback] = useState<SrsFeedbackBanner | null>(null);
  const [scheduledDaysResult, setScheduledDaysResult] = useState<number | null>(null);
  const [flipped, setFlipped] = useState(false);

  const applyServerStatus = useCallback((st: SrsStatusResponse) => {
    setCards(st.cards);
    setSamples(st.samples);
    setDueCount(st.dueCount);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .getSrsStatus()
      .then((st) => {
        if (!cancelled) applyServerStatus(st);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Impossible de charger les cartes SRS');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [applyServerStatus]);

  const queue = useMemo(() => {
    const base = queueFilter === 'due' ? cards.filter((c) => isSrsCardDue(c)) : cards;
    if (drillMode === 'punish') {
      return base.filter((c) => Boolean(c.punishmentUci));
    }
    return base;
  }, [cards, queueFilter, drillMode]);

  const currentCard: SrsCard | null = useMemo(() => {
    if (activeCardId) {
      const existing = cards.find((c) => c.id === activeCardId);
      // Garde la carte affichée tant que son exercice n'est pas quitté vers "Carte suivante"
      if (existing && (stageStatus !== 'playing' || queue.some((q) => q.id === existing.id))) {
        return existing;
      }
    }
    return queue[0] ?? null;
  }, [activeCardId, cards, queue, stageStatus]);

  const initialStageForCard = useCallback(
    (card: SrsCard | null, mode: SrsDrillMode): SrsStage => {
      if (mode === 'punish' && card?.punishmentUci) return 'punish';
      return 'fix';
    },
    [],
  );

  const startCard = useCallback(
    (card: SrsCard | null, mode = drillMode) => {
      setActiveCardId(card?.id ?? null);
      setStage(initialStageForCard(card, mode));
      setStageStatus('playing');
      setResolvedUci(null);
      setHintLevel(0);
      setHadPenaltyOnCard(false);
      setFeedback(null);
      setScheduledDaysResult(null);
      setFlipped(false);
    },
    [drillMode, initialStageForCard],
  );

  const changeDrillMode = useCallback(
    (nextMode: SrsDrillMode) => {
      setDrillMode(nextMode);
      const nextQueue = (queueFilter === 'due' ? cards.filter((c) => isSrsCardDue(c)) : cards).filter(
        (c) => nextMode !== 'punish' || Boolean(c.punishmentUci),
      );
      startCard(nextQueue[0] ?? null, nextMode);
    },
    [cards, queueFilter, startCard],
  );

  const changeQueueFilter = useCallback(
    (nextFilter: SrsQueueFilter) => {
      setQueueFilter(nextFilter);
      const nextQueue = (nextFilter === 'due' ? cards.filter((c) => isSrsCardDue(c)) : cards).filter(
        (c) => drillMode !== 'punish' || Boolean(c.punishmentUci),
      );
      startCard(nextQueue[0] ?? null, drillMode);
    },
    [cards, drillMode, startCard],
  );

  const effectiveStage: SrsStage =
    currentCard && drillMode === 'punish' && currentCard.punishmentUci && stage === 'fix' && stageStatus === 'playing'
      ? 'punish'
      : stage;

  const finalizeCardReview = useCallback(
    async (card: SrsCard, grade: SrsReviewGrade) => {
      try {
        const res = await api.reviewSrsCard(card.id, grade);
        applyServerStatus(res.status);
        setScheduledDaysResult(res.card.intervalDays);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Échec de l’enregistrement SRS');
      }
    },
    [applyServerStatus],
  );

  const baseFen = useMemo(() => {
    if (!currentCard) return START_FEN;
    return effectiveStage === 'fix' ? currentCard.fenBefore : currentCard.fenAfterMistake;
  }, [currentCard, effectiveStage]);

  const activeSide: PieceColor = useMemo(() => {
    if (!currentCard) return 'w';
    return effectiveStage === 'fix'
      ? currentCard.playerColor
      : currentCard.playerColor === 'w'
        ? 'b'
        : 'w';
  }, [currentCard, effectiveStage]);

  const targetMoveUci = useMemo(() => {
    if (!currentCard) return null;
    return effectiveStage === 'fix'
      ? currentCard.bestMoveUci
      : currentCard.punishmentUci ?? null;
  }, [currentCard, effectiveStage]);

  const acceptedMoves = useMemo(() => {
    if (!currentCard) return [];
    if (effectiveStage === 'fix') return currentCard.acceptedMovesUci;
    return currentCard.acceptedPunishmentsUci ?? (currentCard.punishmentUci ? [currentCard.punishmentUci] : []);
  }, [currentCard, effectiveStage]);

  const boardGame = useMemo(() => {
    const g0 = newGame(baseFen);
    if ((stageStatus === 'solved' || stageStatus === 'revealed') && resolvedUci) {
      return playUci(g0, resolvedUci) ?? g0;
    }
    return g0;
  }, [baseFen, stageStatus, resolvedUci]);

  const playDrillMove = useCallback(
    (m: BoardMove) => {
      if (!currentCard || stageStatus !== 'playing') return;
      const uci = `${m.from}${m.to}${m.promotion ?? ''}`;
      const attempted = playUci(newGame(baseFen), uci);
      if (!attempted) return;

      if (acceptedMoves.includes(uci)) {
        setResolvedUci(uci);
        setStageStatus('solved');
        const playedSan = attempted.moves[0]?.san ?? uci;

        const needsPunishFollowUp =
          effectiveStage === 'fix' && drillMode === 'both' && Boolean(currentCard.punishmentUci);

        if (needsPunishFollowUp) {
          setFeedback({
            tone: 'ok',
            text: `Bien vu (${playedSan}) ! Passez maintenant de l’autre côté de l’échiquier pour punir votre gaffe historique (${currentCard.mistakeSan}).`,
          });
        } else {
          const grade: SrsReviewGrade = hadPenaltyOnCard ? 'hard' : 'good';
          setFeedback({
            tone: 'ok',
            text:
              effectiveStage === 'punish'
                ? `Punition exacte (${playedSan}) ! Vous savez désormais à la fois éviter et réfuter ${currentCard.mistakeSan}.`
                : `Exact (${playedSan}) ! Meilleure suite : ${pvToSan(currentCard.fenBefore, currentCard.bestPvUci, 5).join(' ')}.`,
          });
          void finalizeCardReview(currentCard, grade);
        }
        return;
      }

      setHadPenaltyOnCard(true);
      const wrongSan = attempted.moves[0]?.san ?? uci;
      if (effectiveStage === 'fix' && uci === currentCard.mistakeUci) {
        setFeedback({
          tone: 'err',
          text: `Attention : ${wrongSan} est exactement la gaffe commise lors de votre partie (−${currentCard.winLoss}% Win) ! Cherchez une autre piste.`,
        });
      } else {
        setFeedback({
          tone: 'warn',
          text: `${wrongSan} ne résout pas le problème ici. Réessayez ou débloquez un indice.`,
        });
      }
    },
    [
      currentCard,
      stageStatus,
      baseFen,
      acceptedMoves,
      effectiveStage,
      drillMode,
      hadPenaltyOnCard,
      finalizeCardReview,
    ],
  );

  const proceedToPunishStage = useCallback(() => {
    if (!currentCard?.punishmentUci) return;
    setActiveCardId(currentCard.id);
    setStage('punish');
    setStageStatus('playing');
    setResolvedUci(null);
    setHintLevel(0);
    setFlipped(false);
    setFeedback({
      tone: 'warn',
      text: `Plateau inversé : votre adversaire vient de jouer la gaffe ${currentCard.mistakeSan}. Trouvez la réfutation !`,
    });
  }, [currentCard]);

  const requestHint = useCallback(() => {
    if (!currentCard || stageStatus !== 'playing') return;
    setHadPenaltyOnCard(true);
    setHintLevel((cur) => (cur < 2 ? ((cur + 1) as 1 | 2) : 2));
  }, [currentCard, stageStatus]);

  const revealAnswer = useCallback(() => {
    if (!currentCard || !targetMoveUci || stageStatus !== 'playing') return;
    setHadPenaltyOnCard(true);
    setResolvedUci(targetMoveUci);
    setStageStatus('revealed');
    const san =
      effectiveStage === 'fix'
        ? currentCard.bestMoveSan
        : currentCard.punishmentSan ?? targetMoveUci;
    setFeedback({
      tone: 'err',
      text: `Solution : ${san}. La carte est replanifiée à J+1 pour consolider le réflexe.`,
    });
    void finalizeCardReview(currentCard, 'again');
  }, [currentCard, targetMoveUci, stageStatus, effectiveStage, finalizeCardReview]);

  const nextCard = useCallback(() => {
    const remaining = queue.filter((c) => c.id !== currentCard?.id);
    startCard(remaining[0] ?? queue[0] ?? null, drillMode);
  }, [queue, currentCard, startCard, drillMode]);

  const addCards = useCallback(
    async (inputs: readonly SrsCardInput[]) => {
      if (inputs.length === 0) return { addedCount: 0, skippedCount: 0 };
      const res = await api.addSrsCards(inputs);
      applyServerStatus(res.status);
      return { addedCount: res.addedCount, skippedCount: res.skippedCount };
    },
    [applyServerStatus],
  );

  const removeCard = useCallback(
    async (cardId: string) => {
      try {
        const st = await api.deleteSrsCard(cardId);
        applyServerStatus(st);
        if (currentCard?.id === cardId) {
          startCard(null, drillMode);
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Impossible de supprimer la carte');
      }
    },
    [applyServerStatus, currentCard, startCard, drillMode],
  );

  const recordSample = useCallback(
    async (sample: GameWeaknessSampleInput) => {
      try {
        const st = await api.recordSrsWeaknessSample(sample);
        applyServerStatus(st);
      } catch {
        /* non bloquant en tâche de fond */
      }
    },
    [applyServerStatus],
  );

  const dashboard: WeaknessDashboardReport = useMemo(
    () =>
      buildWeaknessDashboard({
        samples,
        cards,
        history: playerHistory,
      }),
    [samples, cards, playerHistory],
  );

  const boardArrows: ArrowSpec[] = useMemo(() => {
    if (!currentCard || !targetMoveUci || targetMoveUci.length < 4) return [];
    const from = targetMoveUci.slice(0, 2);
    const to = targetMoveUci.slice(2, 4);
    const san =
      effectiveStage === 'fix'
        ? currentCard.bestMoveSan
        : currentCard.punishmentSan ?? targetMoveUci;

    if (stageStatus === 'solved' || stageStatus === 'revealed') {
      const out: ArrowSpec[] = [{ from, to, rank: 0, tone: 'best', label: san }];
      if (effectiveStage === 'fix' && currentCard.mistakeUci.length >= 4) {
        out.push({
          from: currentCard.mistakeUci.slice(0, 2),
          to: currentCard.mistakeUci.slice(2, 4),
          rank: 2,
          tone: 'danger',
          label: currentCard.mistakeSan,
        });
      }
      return out;
    }
    if (hintLevel === 2) {
      return [{ from, to, rank: 0, tone: 'best', label: san }];
    }
    return [];
  }, [currentCard, targetMoveUci, effectiveStage, stageStatus, hintLevel]);

  const squareHighlights: SquareHighlight[] = useMemo(() => {
    if (!currentCard || !targetMoveUci || targetMoveUci.length < 4) return [];
    if (stageStatus === 'playing' && hintLevel >= 1) {
      return [{ square: targetMoveUci.slice(0, 2), color: '#e5c481', opacity: 0.45, badge: '?' }];
    }
    return [];
  }, [currentCard, targetMoveUci, stageStatus, hintLevel]);

  const orientation: PieceColor = flipped
    ? activeSide === 'w'
      ? 'b'
      : 'w'
    : activeSide;

  const lastMove = useMemo(() => {
    if ((stageStatus === 'solved' || stageStatus === 'revealed') && boardGame.moves[0]) {
      return { from: boardGame.moves[0].from, to: boardGame.moves[0].to };
    }
    if (effectiveStage === 'punish' && currentCard && currentCard.mistakeUci.length >= 4) {
      return {
        from: currentCard.mistakeUci.slice(0, 2),
        to: currentCard.mistakeUci.slice(2, 4),
      };
    }
    return null;
  }, [stageStatus, boardGame, effectiveStage, currentCard]);

  const waitingForPunishStep =
    stageStatus === 'solved' &&
    effectiveStage === 'fix' &&
    drillMode === 'both' &&
    Boolean(currentCard?.punishmentUci);

  const board = {
    fen: fenAt(boardGame),
    turn: turnAt(boardGame),
    orientation,
    lastMove,
    inCheck: statusAt(boardGame).inCheck,
    interactive: Boolean(currentCard && stageStatus === 'playing' && subView === 'review'),
    humanSide: currentCard && stageStatus === 'playing' && subView === 'review' ? activeSide : null,
    arrows: subView === 'review' ? boardArrows : [],
    squareHighlights: subView === 'review' ? squareHighlights : [],
    legalTargets: (from: string) => legalTargets(boardGame, from),
    needsPromotion: (from: string, to: string) => needsPromotion(boardGame, from, to),
  };

  return {
    subView,
    setSubView,
    drillMode,
    queueFilter,
    cards,
    samples,
    queue,
    dueCount,
    loading,
    error,
    currentCard,
    stage: effectiveStage,
    stageStatus,
    hintLevel,
    feedback,
    scheduledDaysResult,
    waitingForPunishStep,
    dashboard,
    board,
    actions: {
      changeDrillMode,
      changeQueueFilter,
      selectCard: (c: SrsCard) => startCard(c, drillMode),
      playDrillMove,
      proceedToPunishStage,
      requestHint,
      revealAnswer,
      nextCard,
      addCards,
      removeCard,
      recordSample,
      toggleFlip: useCallback(() => setFlipped((v) => !v), []),
      dismissError: useCallback(() => setError(null), []),
    },
  };
}
