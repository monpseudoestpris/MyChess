import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getCoachPersonaProfile,
  pickEngineForCoachPersona,
  type CoachPersonaProfile,
  type EngineConfig,
  type PieceColor,
  type PlyEval,
  type ServerMessage,
} from '@rcg/shared';
import {
  fenAt,
  legalTargets,
  needsPromotion,
  newGame,
  playUci,
  statusAt,
  turnAt,
  uciMoves,
  undo,
  type GameState,
} from '../domain/chessGame';
import { detectOpening, type OpeningIndex } from '../domain/openings';
import { buildCoachMoveFeedback, type CoachMoveFeedback } from '../domain/learn/coachAnalysis';
import { WsClient } from '../services/apiClient';
import { usePvPreview } from './usePvPreview';
import type { ArrowSpec, BoardMove, SquareHighlight } from '../components/board/boardTypes';

export type CoachStrength = 1000 | 1300 | 1600 | 1900 | 2200 | 'max';

interface PendingEval {
  reviewId: string;
  gmReviewId: string | null;
  ply: number;
  side: PieceColor;
  playedUci: string;
  playedSan: string;
  fenBefore: string;
  fenAfter: string;
  gameAfter: GameState;
  evalBefore: PlyEval | null;
  evalAfter: PlyEval | null;
  gmEvalBefore: PlyEval | null;
  objDone: boolean;
  gmDone: boolean;
  personaSnapshot: CoachPersonaProfile | null;
}

function pickAnalystEngineId(engines: readonly EngineConfig[]): string | null {
  const sf = engines.find(
    (e) => e.dialect === 'stockfish' || /stockfish/i.test(e.name) || /stockfish/i.test(e.binaryPath),
  );
  return sf?.id ?? engines[0]?.id ?? null;
}

export function useCoachMode(
  active: boolean,
  engines: readonly EngineConfig[],
  openingIndex: OpeningIndex | null,
  coachPersonaId: string | null = null,
) {
  const [playerColor, setPlayerColor] = useState<PieceColor>('w');
  const [coachStrength, setCoachStrength] = useState<CoachStrength>(1300);
  const [opponentEngineId, setOpponentEngineId] = useState<string | null>(null);
  const [pauseOnMistake, setPauseOnMistake] = useState(true);

  const [game, setGame] = useState<GameState>(() => newGame());
  const [feedbacks, setFeedbacks] = useState<CoachMoveFeedback[]>([]);
  const [selectedFeedbackPly, setSelectedFeedbackPly] = useState<number | null>(null);
  const [evaluating, setEvaluating] = useState(false);
  const [coachThinking, setCoachThinking] = useState(false);
  const [waitingToContinue, setWaitingToContinue] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sélection automatique des moteurs disponibles + profil Grand Maître actif
  const analystEngineId = useMemo(() => pickAnalystEngineId(engines), [engines]);
  const activePersona = useMemo(() => getCoachPersonaProfile(coachPersonaId), [coachPersonaId]);
  const personaEngine = useMemo(
    () => pickEngineForCoachPersona(activePersona, engines),
    [activePersona, engines],
  );
  useEffect(() => {
    setOpponentEngineId((cur) => {
      if (cur && engines.some((e) => e.id === cur)) return cur;
      return analystEngineId;
    });
  }, [engines, analystEngineId]);

  const wsRef = useRef<WsClient | null>(null);
  const pendingEvalRef = useRef<PendingEval | null>(null);
  const engineStartedKeyRef = useRef<string | null>(null);
  const awaitingCoachMoveRef = useRef(false);
  const gameRef = useRef(game);
  gameRef.current = game;
  const pauseOnMistakeRef = useRef(pauseOnMistake);
  pauseOnMistakeRef.current = pauseOnMistake;
  const openingIndexRef = useRef(openingIndex);
  openingIndexRef.current = openingIndex;
  const playerColorRef = useRef(playerColor);
  playerColorRef.current = playerColor;
  const coachStrengthRef = useRef(coachStrength);
  coachStrengthRef.current = coachStrength;
  const opponentEngineIdRef = useRef(opponentEngineId);
  opponentEngineIdRef.current = opponentEngineId;
  const activePersonaRef = useRef(activePersona);
  activePersonaRef.current = activePersona;
  const personaEngineRef = useRef(personaEngine);
  personaEngineRef.current = personaEngine;

  const gameKey = `${game.startFen}|${game.moves.map((m) => m.uci).join(' ')}`;
  const pvPreview = usePvPreview(gameKey, game.ply);

  const coachRole: 'white' | 'black' = playerColor === 'w' ? 'black' : 'white';

  const requestCoachReply = useCallback((targetGame: GameState) => {
    const ws = wsRef.current;
    const persona = activePersonaRef.current;
    const pEngine = personaEngineRef.current;
    const engId = persona && pEngine ? pEngine.id : opponentEngineIdRef.current;
    if (!ws || !engId) return;
    if (statusAt(targetGame).result !== '*') return;

    const role: 'white' | 'black' = playerColorRef.current === 'w' ? 'black' : 'white';
    const str = coachStrengthRef.current;
    const personaKey = persona && pEngine ? persona.id : 'default';
    const startKey = `${engId}|${role}|${str}|${personaKey}`;

    setCoachThinking(true);
    awaitingCoachMoveRef.current = true;
    setError(null);

    if (engineStartedKeyRef.current !== startKey) {
      engineStartedKeyRef.current = startKey;
      ws.send({
        type: 'engine.start',
        role,
        engineId: engId,
        options: {},
        ...(persona && pEngine ? { personality: persona.fileName, overrideOfficialElo: str !== 'max' } : {}),
        ...(str !== 'max' ? { targetElo: str } : {}),
      });
    }

    ws.send({
      type: 'engine.go',
      role,
      fen: targetGame.startFen,
      moves: uciMoves(targetGame),
      go: { movetime: 650 },
    });
  }, []);

  // Connexion WebSocket dédiée au Mode Coach (isolée de Partie & Finales)
  useEffect(() => {
    if (!active) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      engineStartedKeyRef.current = null;
      pendingEvalRef.current = null;
      awaitingCoachMoveRef.current = false;
      setEvaluating(false);
      setCoachThinking(false);
      return;
    }

    const ws = new WsClient();
    ws.connect();
    wsRef.current = ws;

    const finalizePendingIfReady = (pending: PendingEval) => {
      if (!pending.objDone || !pending.gmDone) return;
      if (pendingEvalRef.current !== pending) return;
      pendingEvalRef.current = null;
      setEvaluating(false);

      if (pending.evalBefore && pending.evalAfter) {
        const opening = detectOpening(openingIndexRef.current, pending.gameAfter);
        const fb = buildCoachMoveFeedback({
          ply: pending.ply,
          side: pending.side,
          playedUci: pending.playedUci,
          playedSan: pending.playedSan,
          fenBefore: pending.fenBefore,
          fenAfter: pending.fenAfter,
          evalBefore: pending.evalBefore,
          evalAfter: pending.evalAfter,
          opening,
          coachPersona: pending.personaSnapshot,
          gmEvalBefore: pending.gmEvalBefore,
        });
        setFeedbacks((prev) => [...prev.filter((f) => f.ply < fb.ply), fb]);
        setSelectedFeedbackPly(fb.ply);

        const isGameOver = statusAt(pending.gameAfter).result !== '*';
        if (!isGameOver) {
          if (pauseOnMistakeRef.current && fb.shouldPause) {
            setWaitingToContinue(true);
          } else {
            requestCoachReply(pending.gameAfter);
          }
        }
      } else if (statusAt(pending.gameAfter).result === '*') {
        requestCoachReply(pending.gameAfter);
      }
    };

    const unsub = ws.subscribe((msg: ServerMessage) => {
      if (msg.type === 'review.ply') {
        const pending = pendingEvalRef.current;
        if (!pending) return;
        if (pending.gmReviewId && msg.reviewId === pending.gmReviewId) {
          if (msg.plyEval.ply === 0) pending.gmEvalBefore = msg.plyEval;
          return;
        }
        if (pending.reviewId === msg.reviewId) {
          if (msg.plyEval.ply === 0) pending.evalBefore = msg.plyEval;
          else if (msg.plyEval.ply === 1) pending.evalAfter = msg.plyEval;
        }
        return;
      }

      if (msg.type === 'review.done') {
        const pending = pendingEvalRef.current;
        if (!pending) return;
        if (pending.gmReviewId && msg.reviewId === pending.gmReviewId) {
          pending.gmDone = true;
          finalizePendingIfReady(pending);
          return;
        }
        if (pending.reviewId === msg.reviewId) {
          if (msg.cancelled) {
            pendingEvalRef.current = null;
            setEvaluating(false);
            return;
          }
          pending.objDone = true;
          finalizePendingIfReady(pending);
        }
        return;
      }

      if (msg.type === 'review.error') {
        const pending = pendingEvalRef.current;
        if (!pending) return;
        if (pending.gmReviewId && msg.reviewId === pending.gmReviewId) {
          // La sonde de style est un enrichissement non bloquant : on poursuit avec Stockfish seul.
          pending.gmDone = true;
          finalizePendingIfReady(pending);
          return;
        }
        if (pending.reviewId === msg.reviewId) {
          pendingEvalRef.current = null;
          setEvaluating(false);
          setError(msg.message);
          if (statusAt(pending.gameAfter).result === '*') {
            requestCoachReply(pending.gameAfter);
          }
        }
        return;
      }

      if (msg.type === 'engine.bestmove') {
        if (!awaitingCoachMoveRef.current) return;
        awaitingCoachMoveRef.current = false;
        setCoachThinking(false);
        if (!msg.move || msg.move === '(none)') return;
        const next = playUci(gameRef.current, msg.move);
        if (next) {
          setGame(next);
        }
        return;
      }

      if (msg.type === 'engine.error') {
        awaitingCoachMoveRef.current = false;
        setCoachThinking(false);
        setError(msg.message);
      }
    });

    return () => {
      unsub();
      ws.close();
      if (wsRef.current === ws) wsRef.current = null;
      engineStartedKeyRef.current = null;
      pendingEvalRef.current = null;
      awaitingCoachMoveRef.current = false;
    };
  }, [active, requestCoachReply]);

  const cancelInFlight = useCallback(() => {
    const ws = wsRef.current;
    if (pendingEvalRef.current && ws) {
      ws.send({ type: 'review.stop', reviewId: pendingEvalRef.current.reviewId });
      if (pendingEvalRef.current.gmReviewId) {
        ws.send({ type: 'review.stop', reviewId: pendingEvalRef.current.gmReviewId });
      }
      pendingEvalRef.current = null;
    }
    if (awaitingCoachMoveRef.current && ws) {
      ws.send({ type: 'engine.halt', role: coachRole });
      awaitingCoachMoveRef.current = false;
    }
    setEvaluating(false);
    setCoachThinking(false);
    setWaitingToContinue(false);
  }, [coachRole]);

  const startNewSession = useCallback((overrideColor?: PieceColor, overrideStrength?: CoachStrength) => {
    cancelInFlight();
    pvPreview.actions.closePreview();
    const nextColor = overrideColor ?? playerColorRef.current;
    if (overrideColor) {
      setPlayerColor(overrideColor);
      playerColorRef.current = overrideColor;
    }
    if (overrideStrength !== undefined) {
      setCoachStrength(overrideStrength);
      coachStrengthRef.current = overrideStrength;
      engineStartedKeyRef.current = null;
    }
    const fresh = newGame();
    setGame(fresh);
    gameRef.current = fresh;
    setFeedbacks([]);
    setSelectedFeedbackPly(null);
    setFlipped(false);
    setError(null);

    if (nextColor === 'b') {
      requestCoachReply(fresh);
    }
  }, [cancelInFlight, pvPreview.actions, requestCoachReply]);

  const playPlayerMove = useCallback((move: BoardMove) => {
    if (!active || evaluating || coachThinking || waitingToContinue) return;
    if (pvPreview.preview) return;
    const curGame = gameRef.current;
    if (statusAt(curGame).result !== '*') return;
    if (turnAt(curGame) !== playerColorRef.current) return;

    const fenBefore = fenAt(curGame);
    const moveUci = `${move.from}${move.to}${move.promotion ?? ''}`;
    const nextGame = playUci(curGame, moveUci);
    if (!nextGame) return;

    const playedRec = nextGame.moves[nextGame.ply - 1];
    if (!playedRec) return;

    const fenAfter = fenAt(nextGame);
    setGame(nextGame);
    gameRef.current = nextGame;
    setError(null);

    const ws = wsRef.current;
    if (!ws || !analystEngineId) {
      if (statusAt(nextGame).result === '*') {
        requestCoachReply(nextGame);
      }
      return;
    }

    // Évalue simultanément fenBefore (MultiPV 3) et fenAfter (punitions/risques) dès le coup 1 !
    // Si un Coach Grand Maître Rodent est actif, lance en parallèle une sonde de style (MultiPV 2, 500 ms).
    const reviewId = `coach-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const persona = activePersonaRef.current;
    const pEngine = personaEngineRef.current;
    const gmReviewId = persona && pEngine
      ? `coach-gm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      : null;

    pendingEvalRef.current = {
      reviewId,
      gmReviewId,
      ply: nextGame.ply,
      side: playerColorRef.current,
      playedUci: playedRec.uci,
      playedSan: playedRec.san,
      fenBefore,
      fenAfter,
      gameAfter: nextGame,
      evalBefore: null,
      evalAfter: null,
      gmEvalBefore: null,
      objDone: false,
      gmDone: !gmReviewId,
      personaSnapshot: persona,
    };
    setEvaluating(true);

    ws.send({
      type: 'review.start',
      reviewId,
      slot: 'primary',
      engineId: analystEngineId,
      startFen: fenBefore,
      moves: [playedRec.uci],
      preset: 'balanced',
      timePerPlyMs: 800,
      multipv: 3,
    });
    if (gmReviewId && persona && pEngine) {
      ws.send({
        type: 'review.start',
        reviewId: gmReviewId,
        slot: 'style',
        engineId: pEngine.id,
        personality: persona.fileName,
        startFen: fenBefore,
        moves: [],
        preset: 'fast',
        timePerPlyMs: 500,
        multipv: 2,
      });
    }
  }, [active, analystEngineId, coachThinking, evaluating, pvPreview.preview, requestCoachReply, waitingToContinue]);

  const continueCoachTurn = useCallback(() => {
    if (!waitingToContinue) return;
    pvPreview.actions.closePreview();
    setWaitingToContinue(false);
    requestCoachReply(gameRef.current);
  }, [pvPreview.actions, requestCoachReply, waitingToContinue]);

  const undoLastPlayerMove = useCallback(() => {
    cancelInFlight();
    pvPreview.actions.closePreview();
    const cur = gameRef.current;
    if (cur.moves.length === 0) return;

    // Si c'est au tour du coach (ex. pause sur erreur), reculer d'1 demi-coup ; sinon de 2 demi-coups
    const stepsBack = turnAt(cur) !== playerColorRef.current ? 1 : (cur.moves.length >= 2 ? 2 : 1);
    let next = cur;
    for (let i = 0; i < stepsBack; i++) {
      next = undo(next);
    }
    setGame(next);
    gameRef.current = next;
    setFeedbacks((prev) => prev.filter((f) => f.ply <= next.ply));
    setSelectedFeedbackPly((prev) => (prev !== null && prev <= next.ply ? prev : null));
  }, [cancelInFlight, pvPreview.actions]);

  const activeFeedback: CoachMoveFeedback | null = useMemo(() => {
    if (feedbacks.length === 0) return null;
    if (selectedFeedbackPly !== null) {
      const found = feedbacks.find((f) => f.ply === selectedFeedbackPly);
      if (found) return found;
    }
    return feedbacks[feedbacks.length - 1] ?? null;
  }, [feedbacks, selectedFeedbackPly]);

  const currentOpening = useMemo(() => detectOpening(openingIndex, game), [openingIndex, game]);
  const status = useMemo(() => statusAt(game), [game]);

  const board = useMemo(() => {
    const overlay = pvPreview.boardOverlay;
    const orientation: PieceColor = flipped ? (playerColor === 'w' ? 'b' : 'w') : playerColor;

    if (overlay) {
      return {
        fen: overlay.fen,
        turn: overlay.turn,
        orientation,
        lastMove: overlay.lastMove,
        inCheck: overlay.inCheck,
        interactive: false,
        humanSide: null,
        arrows: overlay.arrows,
        squareHighlights: [] as SquareHighlight[],
        legalTargets: () => [] as string[],
        needsPromotion: () => false,
      };
    }

    const curFen = fenAt(game);
    const curTurn = turnAt(game);
    const lastRec = game.ply > 0 ? game.moves[game.ply - 1] : null;
    const interactive =
      status.result === '*' &&
      curTurn === playerColor &&
      !evaluating &&
      !coachThinking &&
      !waitingToContinue;

    const arrows: ArrowSpec[] = [];
    if (activeFeedback && activeFeedback.ply === game.ply) {
      const topRiskArrow = activeFeedback.risks[0]?.arrow;
      if (topRiskArrow) {
        arrows.push({
          from: topRiskArrow.from,
          to: topRiskArrow.to,
          rank: 0,
          tone: 'danger',
          ...(topRiskArrow.label ? { label: topRiskArrow.label } : {}),
        });
      }
    }

    return {
      fen: curFen,
      turn: curTurn,
      orientation,
      lastMove: lastRec ? { from: lastRec.from, to: lastRec.to } : null,
      inCheck: status.inCheck,
      interactive,
      humanSide: interactive ? playerColor : null,
      arrows,
      squareHighlights: [] as SquareHighlight[],
      legalTargets: (from: string) => legalTargets(game, from),
      needsPromotion: (from: string, to: string) => needsPromotion(game, from, to),
    };
  }, [activeFeedback, coachThinking, evaluating, flipped, game, playerColor, pvPreview.boardOverlay, status, waitingToContinue]);

  return {
    game,
    status,
    currentOpening,
    playerColor,
    coachStrength,
    opponentEngineId,
    analystEngineId,
    activePersona,
    isHybridEngineActive: Boolean(activePersona && personaEngine && analystEngineId),
    pauseOnMistake,
    feedbacks,
    activeFeedback,
    evaluating,
    coachThinking,
    waitingToContinue,
    error,
    pvPreview,
    board,
    actions: {
      setCoachStrength: (s: CoachStrength) => {
        setCoachStrength(s);
        coachStrengthRef.current = s;
        engineStartedKeyRef.current = null;
      },
      setOpponentEngineId: (id: string) => {
        setOpponentEngineId(id);
        opponentEngineIdRef.current = id;
        engineStartedKeyRef.current = null;
      },
      setPauseOnMistake,
      selectFeedbackPly: (ply: number) => {
        pvPreview.actions.closePreview();
        setSelectedFeedbackPly(ply);
      },
      startNewSession,
      playPlayerMove,
      continueCoachTurn,
      undoLastPlayerMove,
      toggleFlip: () => setFlipped((v) => !v),
      dismissError: () => setError(null),
    },
  };
}
