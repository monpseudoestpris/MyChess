import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { EngineConfig, EngineRole, ServerMessage, UciScore } from '@rcg/shared';
import { WsClient, api } from '../services/apiClient';
import {
  fenAt, gotoPly as gotoGamePly, isAtLive, legalTargets, needsPromotion, newGame, playUci, pvToSan,
  statusAt, turnAt, uciMoves, undo,
  type GameState,
} from '../domain/chessGame';
import type { ArrowSpec, BoardMove } from '../components/board/boardTypes';
import {
  createCustomPreset,
  ENDGAME_PRESETS,
  getEndgamePreset,
  type EndgameGoal,
  type EndgameGroupId,
  type EndgamePreset,
  type MaterialSpec,
} from '../domain/endgameCatalog';
import { generateEndgameFen, matchesGoalScore } from '../domain/endgameGenerator';
import {
  buildDatabaseEndgamePreset,
  detectStrictVerdictFlip,
  inferDatabaseEndgameContract,
  rewindGameBeforePly,
} from '../domain/endgameDrill';
import {
  checkDecisiveClaim,
  defaultEndgameProgress,
  detectEndgameBlunder,
  evaluateTerminalOutcome,
  halfMoveClockFromFen,
  loadEndgameProgress,
  recordEndgameResult,
  saveEndgameProgress,
  type EndgameAssistMode,
  type EndgameBlunder,
  type EndgameOutcome,
  type EndgameProgress,
  type EvalSnapshot,
} from '../domain/endgameSession';

export type EndgameStrength = 'max' | 2200 | 1800 | 1400 | 1000;

export interface EndgameHint {
  readonly fen: string;
  readonly turn: 'w' | 'b';
  readonly move: string;
  readonly san: string;
  readonly score?: UciScore;
  readonly pv?: readonly string[];
}

export interface EndgameSession {
  readonly id: number;
  readonly preset: EndgamePreset;
  readonly startFen: string;
  readonly playerColor: 'w' | 'b';
  readonly goal: EndgameGoal;
  readonly source: 'random' | 'classic' | 'database';
  readonly game: GameState;
  readonly outcome: EndgameOutcome;
  readonly usedHelp: boolean;
  readonly playerMoves: number;
}

const DEFAULT_CUSTOM_MATERIAL: MaterialSpec = { white: ['r', 'p'], black: ['r'] };

interface AdvisorJob {
  readonly kind: 'verify' | 'hint' | 'post-move' | 'pre-move';
  readonly sessionId: number;
  readonly fen: string;
  readonly turn: 'w' | 'b';
  score?: UciScore;
  wdl?: [number, number, number];
  pv?: string[];
  /** Pour post-move : méta du coup joué afin de détecter une gaffe */
  readonly playedSan?: string;
  readonly playedPly?: number;
  readonly fenBefore?: string;
  /** Pour verify : callback de résolution */
  readonly resolveVerify?: (snap: EvalSnapshot | null) => void;
}

export function useEndgameTrainer(active: boolean, engines: readonly EngineConfig[]) {
  const [group, setGroup] = useState<EndgameGroupId>('mates');
  const [presetId, setPresetId] = useState<string>('krr-k');
  const [customMaterial, setCustomMaterial] = useState<MaterialSpec>(DEFAULT_CUSTOM_MATERIAL);
  const [defend, setDefend] = useState(false);
  const [assistMode, setAssistMode] = useState<EndgameAssistMode>('on-demand');
  const [blunderAlerts, setBlunderAlerts] = useState(true);
  const [strictSurvival, setStrictSurvival] = useState(false);
  const [dbMaxPieces, setDbMaxPieces] = useState<5 | 7>(5);
  const [strength, setStrength] = useState<EndgameStrength>('max');
  const [engineId, setEngineId] = useState<string | null>(null);
  const [progress, setProgress] = useState<EndgameProgress>(() => loadEndgameProgress());

  const [session, setSession] = useState<EndgameSession | null>(null);
  const [generating, setGenerating] = useState(false);
  const [opponentThinking, setOpponentThinking] = useState(false);
  const [hintLoading, setHintLoading] = useState(false);
  const [hint, setHint] = useState<EndgameHint | null>(null);
  const [hintVisible, setHintVisible] = useState(false);
  const [lastEval, setLastEval] = useState<EvalSnapshot | null>(null);
  const [blunder, setBlunder] = useState<EndgameBlunder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [readyRoles, setReadyRoles] = useState<ReadonlySet<EngineRole>>(new Set());

  // Sélection automatique du meilleur moteur disponible (Stockfish en priorité)
  useEffect(() => {
    setEngineId((cur) => {
      if (cur && engines.some((e) => e.id === cur)) return cur;
      const sf = engines.find((e) => e.dialect === 'stockfish' || /stockfish/i.test(e.name));
      return sf?.id ?? engines[0]?.id ?? null;
    });
  }, [engines]);

  const activePreset = useMemo<EndgamePreset>(() => {
    if (group === 'custom') return createCustomPreset(customMaterial);
    return getEndgamePreset(presetId) ?? ENDGAME_PRESETS[0]!;
  }, [group, presetId, customMaterial]);

  // Refs pour éviter les closures obsolètes dans les callbacks WS
  const wsRef = useRef<WsClient | null>(null);
  const sessionRef = useRef<EndgameSession | null>(null);
  sessionRef.current = session;
  const sessionSeqRef = useRef(0);
  const recordedSessionRef = useRef(-1);
  const advisorJobRef = useRef<AdvisorJob | null>(null);
  const advisorQueueRef = useRef<AdvisorJob[]>([]);
  const preMoveEvalRef = useRef<Map<string, EvalSnapshot>>(new Map());
  const opponentThinkingRef = useRef(false);
  const startedOppKeyRef = useRef<string | null>(null);
  const startedAdvIdRef = useRef<string | null>(null);
  const readyRef = useRef<ReadonlySet<EngineRole>>(new Set());
  readyRef.current = readyRoles;
  const blunderAlertsRef = useRef(blunderAlerts);
  blunderAlertsRef.current = blunderAlerts;
  const strictSurvivalRef = useRef(strictSurvival);
  strictSurvivalRef.current = strictSurvival;
  const assistModeRef = useRef(assistMode);
  assistModeRef.current = assistMode;

  const dispatchNextAdvisorJob = useCallback(() => {
    const ws = wsRef.current;
    if (!ws || advisorJobRef.current || !readyRef.current.has('advisor')) return;
    const next = advisorQueueRef.current.shift();
    if (!next) return;
    advisorJobRef.current = next;
    const movetime = next.kind === 'verify' ? 180 : next.kind === 'hint' ? 600 : 240;
    if (next.kind === 'hint') setHintLoading(true);
    ws.send({ type: 'engine.go', role: 'advisor', fen: next.fen, moves: [], go: { movetime } });
  }, []);

  const enqueueAdvisorJob = useCallback((job: AdvisorJob, priority = false) => {
    if (!engineId || !wsRef.current) {
      if (job.resolveVerify) job.resolveVerify(null);
      return;
    }
    if (priority) {
      advisorQueueRef.current = advisorQueueRef.current.filter((j) => j.kind !== job.kind);
      advisorQueueRef.current.unshift(job);
    } else {
      advisorQueueRef.current.push(job);
    }
    if (readyRef.current.has('advisor')) {
      dispatchNextAdvisorJob();
    }
  }, [engineId, dispatchNextAdvisorJob]);

  // Connexion WebSocket dédiée uniquement lorsque l'onglet Finales a été ouvert
  useEffect(() => {
    if (!active || wsRef.current) return;
    const ws = new WsClient();
    wsRef.current = ws;
    ws.connect();
    const off = ws.subscribe((m: ServerMessage) => {
      switch (m.type) {
        case 'engine.ready':
          setReadyRoles((prev) => {
            const next = new Set(prev);
            next.add(m.role);
            readyRef.current = next;
            return next;
          });
          if (m.role === 'advisor') dispatchNextAdvisorJob();
          break;
        case 'engine.exit':
          setReadyRoles((prev) => {
            const next = new Set(prev);
            next.delete(m.role);
            readyRef.current = next;
            return next;
          });
          if (m.role === 'black') {
            startedOppKeyRef.current = null;
            opponentThinkingRef.current = false;
            setOpponentThinking(false);
          }
          if (m.role === 'advisor') {
            startedAdvIdRef.current = null;
            const job = advisorJobRef.current;
            advisorJobRef.current = null;
            setHintLoading(false);
            if (job?.resolveVerify) job.resolveVerify(null);
          }
          break;
        case 'engine.error':
          if (m.role === 'black') {
            opponentThinkingRef.current = false;
            setOpponentThinking(false);
          }
          if (m.role === 'advisor') {
            const job = advisorJobRef.current;
            advisorJobRef.current = null;
            setHintLoading(false);
            if (job?.resolveVerify) job.resolveVerify(null);
          }
          setError(`Moteur Finales (${m.role}) : ${m.message}`);
          break;
        case 'engine.info':
          if (m.role === 'advisor' && advisorJobRef.current && (m.info.multipv ?? 1) === 1) {
            if (m.info.score) advisorJobRef.current.score = m.info.score;
            if (m.info.wdl) advisorJobRef.current.wdl = m.info.wdl;
            if (m.info.pv) advisorJobRef.current.pv = m.info.pv;
          }
          break;
        case 'engine.bestmove':
          if (m.role === 'black') {
            if (!opponentThinkingRef.current) break;
            opponentThinkingRef.current = false;
            setOpponentThinking(false);
            const cur = sessionRef.current;
            if (!cur || cur.outcome !== 'in-progress' || !isAtLive(cur.game)) break;
            if (turnAt(cur.game) === cur.playerColor) break;
            const nextGame = playUci(cur.game, m.move);
            if (!nextGame) {
              setError(`Coup illégal du moteur : ${m.move}`);
              break;
            }
            const nextStatus = statusAt(nextGame);
            const nextOutcome = evaluateTerminalOutcome(nextStatus, cur.playerColor, cur.goal);
            setSession({ ...cur, game: nextGame, outcome: nextOutcome });
            break;
          }
          if (m.role === 'advisor') {
            const job = advisorJobRef.current;
            advisorJobRef.current = null;
            setHintLoading(false);
            if (job) {
              const best = m.move && m.move !== '0000' ? m.move : undefined;
              const snap: EvalSnapshot | null = job.score
                ? {
                    score: job.score,
                    turn: job.turn,
                    ...(best ? { bestMove: best } : {}),
                    ...(job.wdl ? { wdl: job.wdl } : {}),
                  }
                : null;
              if (job.kind === 'verify') {
                job.resolveVerify?.(snap);
              } else if (sessionRef.current?.id === job.sessionId) {
                if (snap) {
                  preMoveEvalRef.current.set(job.fen, snap);
                  setLastEval(snap);
                }
                if ((job.kind === 'hint' || job.kind === 'pre-move') && best) {
                  const san = pvToSan(job.fen, [best], 1)[0] ?? best;
                  const computedHint: EndgameHint = {
                    fen: job.fen,
                    turn: job.turn,
                    move: best,
                    san,
                    ...(job.score ? { score: job.score } : {}),
                    ...(job.pv ? { pv: job.pv } : { pv: [best] }),
                  };
                  setHint(computedHint);
                  if (job.kind === 'hint' || assistModeRef.current === 'guided') {
                    setHintVisible(true);
                  }
                }
                if (
                  job.kind === 'post-move' &&
                  (blunderAlertsRef.current || strictSurvivalRef.current) &&
                  job.fenBefore &&
                  job.playedSan &&
                  job.playedPly !== undefined
                ) {
                  const cur = sessionRef.current;
                  if (cur) {
                    const before = preMoveEvalRef.current.get(job.fenBefore) ?? null;
                    const found =
                      detectStrictVerdictFlip(
                        before,
                        snap,
                        cur.playerColor,
                        cur.goal,
                        job.playedSan,
                        job.playedPly,
                        job.fenBefore,
                      ) ??
                      detectEndgameBlunder(
                        before,
                        snap,
                        cur.playerColor,
                        cur.goal,
                        job.playedSan,
                        job.playedPly,
                        job.fenBefore,
                      );
                    if (found) {
                      if (strictSurvivalRef.current) {
                        if (opponentThinkingRef.current && wsRef.current) {
                          wsRef.current.send({ type: 'engine.halt', role: 'black' });
                          opponentThinkingRef.current = false;
                          setOpponentThinking(false);
                        }
                        const rewound = rewindGameBeforePly(cur.game, job.playedPly);
                        setSession({
                          ...cur,
                          game: rewound,
                          outcome: 'in-progress',
                          playerMoves: Math.max(0, cur.playerMoves - 1),
                        });
                        setBlunder({ ...found, autoRewound: true });
                      } else if (blunderAlertsRef.current) {
                        setBlunder(found);
                      }
                    }
                  }
                }
              }
            }
            dispatchNextAdvisorJob();
          }
          break;
      }
    });
    return () => {
      off();
      ws.close();
      wsRef.current = null;
      startedOppKeyRef.current = null;
      startedAdvIdRef.current = null;
      opponentThinkingRef.current = false;
      advisorJobRef.current = null;
      advisorQueueRef.current = [];
    };
  }, [active, dispatchNextAdvisorJob]);

  // Démarrage/redémarrage des moteurs quand l'engineId ou le niveau change
  useEffect(() => {
    const ws = wsRef.current;
    if (!active || !ws || !engineId) return;
    if (startedAdvIdRef.current !== engineId) {
      startedAdvIdRef.current = engineId;
      ws.send({ type: 'engine.start', role: 'advisor', engineId, options: { UCI_ShowWDL: 'true' } });
    }
    const oppKey = `${engineId}:${strength}`;
    if (startedOppKeyRef.current !== oppKey) {
      startedOppKeyRef.current = oppKey;
      ws.send({
        type: 'engine.start',
        role: 'black',
        engineId,
        options: {},
        ...(strength !== 'max' ? { targetElo: strength } : {}),
      });
    }
  }, [active, engineId, strength]);

  // Pré-vérification asynchrone d'une FEN par le moteur advisor (avec timeout de sécurité)
  const evaluateFenOnce = useCallback((fen: string, sid: number): Promise<EvalSnapshot | null> => {
    if (!engineId || !wsRef.current || !readyRef.current.has('advisor')) return Promise.resolve(null);
    return new Promise((resolve) => {
      let settled = false;
      const done = (snap: EvalSnapshot | null) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(snap);
      };
      const timer = window.setTimeout(() => done(null), 900);
      const turn: 'w' | 'b' = fen.split(' ')[1] === 'b' ? 'b' : 'w';
      enqueueAdvisorJob({ kind: 'verify', sessionId: sid, fen, turn, resolveVerify: done });
    });
  }, [engineId, enqueueAdvisorJob]);

  const startNewPosition = useCallback(async (
    overridePreset?: EndgamePreset,
    overrideDefend?: boolean,
  ) => {
    const preset = overridePreset ?? activePreset;
    const useDefend = (overrideDefend ?? defend) && preset.canDefend;
    const sid = ++sessionSeqRef.current;
    setError(null);
    setBlunder(null);
    setHint(null);
    setHintVisible(false);
    setLastEval(null);
    preMoveEvalRef.current.clear();
    advisorQueueRef.current = [];
    if (opponentThinkingRef.current && wsRef.current) {
      wsRef.current.send({ type: 'engine.halt', role: 'black' });
      opponentThinkingRef.current = false;
      setOpponentThinking(false);
    }

    let picked = generateEndgameFen(preset, { defend: useDefend });

    // Si la finale nécessite une vérification de solvabilité et qu'un moteur est prêt, on valide (max 5 essais)
    if (preset.verifyWithEngine && engineId && readyRef.current.has('advisor')) {
      setGenerating(true);
      try {
        for (let attempt = 0; attempt < 5; attempt++) {
          if (sessionSeqRef.current !== sid) return;
          const snap = await evaluateFenOnce(picked.fen, sid);
          if (sessionSeqRef.current !== sid) return;
          if (!snap) break;
          if (matchesGoalScore(snap.score, snap.turn, picked.playerColor, picked.goal)) {
            preMoveEvalRef.current.set(picked.fen, snap);
            setLastEval(snap);
            break;
          }
          picked = generateEndgameFen(preset, { defend: useDefend });
        }
      } finally {
        if (sessionSeqRef.current === sid) setGenerating(false);
      }
    }

    if (sessionSeqRef.current !== sid) return;
    setSession({
      id: sid,
      preset,
      startFen: picked.fen,
      playerColor: picked.playerColor,
      goal: picked.goal,
      source: picked.source,
      game: newGame(picked.fen),
      outcome: 'in-progress',
      usedHelp: assistModeRef.current === 'guided',
      playerMoves: 0,
    });
  }, [activePreset, defend, engineId, evaluateFenOnce]);

  // Démarrage automatique à la première ouverture de l'onglet Finales
  useEffect(() => {
    if (!active || session || generating) return;
    void startNewPosition();
  }, [active, session, generating, startNewPosition]);

  // Coup automatique de l'adversaire (moteur UCI) quand c'est son tour
  useEffect(() => {
    const ws = wsRef.current;
    if (!active || !session || !ws || !engineId || !readyRoles.has('black')) return;
    if (session.outcome !== 'in-progress' || !isAtLive(session.game) || opponentThinkingRef.current) return;
    const turn = turnAt(session.game);
    if (turn === session.playerColor) return;
    opponentThinkingRef.current = true;
    setOpponentThinking(true);
    const movetime = strength === 'max' ? 500 : 300;
    ws.send({
      type: 'engine.go',
      role: 'black',
      fen: session.game.startFen,
      moves: uciMoves(session.game),
      go: { movetime },
    });
  }, [active, session, engineId, readyRoles, strength]);

  // Pré-évaluation / conseil guidé sur le tour du joueur
  const currentFen = session ? fenAt(session.game) : null;
  useEffect(() => {
    if (!active || !session || !currentFen || !engineId || !readyRoles.has('advisor')) return;
    if (session.outcome !== 'in-progress' || !isAtLive(session.game)) return;
    const turn = turnAt(session.game);
    if (turn !== session.playerColor) return;
    if (assistMode !== 'guided' && !blunderAlerts && !strictSurvival) return;
    if (preMoveEvalRef.current.has(currentFen)) {
      if (assistMode === 'guided' && hint?.fen === currentFen) setHintVisible(true);
      return;
    }
    enqueueAdvisorJob({
      kind: assistMode === 'guided' ? 'hint' : 'pre-move',
      sessionId: session.id,
      fen: currentFen,
      turn,
    });
  }, [active, session, currentFen, engineId, readyRoles, assistMode, blunderAlerts, strictSurvival, hint?.fen, enqueueAdvisorJob]);

  // Enregistrement de la progression une fois par exercice terminé
  useEffect(() => {
    if (!session || session.outcome === 'in-progress') return;
    if (recordedSessionRef.current === session.id) return;
    recordedSessionRef.current = session.id;
    const solved = session.outcome === 'won' || session.outcome === 'claimed';
    setProgress((prev) => {
      const next = recordEndgameResult(prev, session.preset.id, solved, session.usedHelp, session.playerMoves);
      saveEndgameProgress(next);
      return next;
    });
  }, [session]);

  const playMove = useCallback((m: BoardMove) => {
    const cur = sessionRef.current;
    if (!cur || cur.outcome !== 'in-progress' || !isAtLive(cur.game)) return;
    const turn = turnAt(cur.game);
    // Sans moteur configuré, on autorise le joueur à bouger les deux camps pour s'entraîner librement
    if (engineId && turn !== cur.playerColor) return;
    const fenBefore = fenAt(cur.game);
    const uci = `${m.from}${m.to}${m.promotion ?? ''}`;
    const nextGame = playUci(cur.game, uci);
    if (!nextGame) return;
    const playedSan = nextGame.moves[nextGame.moves.length - 1]!.san;
    const nextStatus = statusAt(nextGame);
    const nextOutcome = evaluateTerminalOutcome(nextStatus, cur.playerColor, cur.goal);

    setBlunder(null);
    setHintVisible(false);
    const isPlayerMove = turn === cur.playerColor;
    const updated: EndgameSession = {
      ...cur,
      game: nextGame,
      outcome: nextOutcome,
      playerMoves: cur.playerMoves + (isPlayerMove ? 1 : 0),
    };
    setSession(updated);

    if (isPlayerMove && nextOutcome === 'in-progress' && engineId && readyRef.current.has('advisor')) {
      const nextFen = fenAt(nextGame);
      enqueueAdvisorJob({
        kind: 'post-move',
        sessionId: cur.id,
        fen: nextFen,
        turn: turnAt(nextGame),
        playedSan,
        playedPly: nextGame.ply,
        fenBefore,
      });
    }
  }, [engineId, enqueueAdvisorJob]);

  const requestHint = useCallback(() => {
    const cur = sessionRef.current;
    if (!cur || cur.outcome !== 'in-progress' || !isAtLive(cur.game) || !engineId) return;
    const fen = fenAt(cur.game);
    setSession((s) => (s ? { ...s, usedHelp: true } : s));
    if (hint && hint.fen === fen) {
      setHintVisible(true);
      return;
    }
    enqueueAdvisorJob({
      kind: 'hint',
      sessionId: cur.id,
      fen,
      turn: turnAt(cur.game),
    }, true);
  }, [engineId, hint, enqueueAdvisorJob]);

  const undoMove = useCallback(() => {
    const cur = sessionRef.current;
    if (!cur || cur.game.moves.length === 0) return;
    if (opponentThinkingRef.current && wsRef.current) {
      wsRef.current.send({ type: 'engine.halt', role: 'black' });
      opponentThinkingRef.current = false;
      setOpponentThinking(false);
    }
    const turn = turnAt(cur.game);
    const pair = Boolean(engineId) && turn === cur.playerColor && cur.game.moves.length >= 2;
    const nextGame = undo(cur.game, pair);
    setBlunder(null);
    setHintVisible(false);
    setSession({
      ...cur,
      game: nextGame,
      outcome: 'in-progress',
      playerMoves: Math.max(0, cur.playerMoves - 1),
    });
  }, [engineId]);

  const retrySamePosition = useCallback(() => {
    const cur = sessionRef.current;
    if (!cur) return;
    if (opponentThinkingRef.current && wsRef.current) {
      wsRef.current.send({ type: 'engine.halt', role: 'black' });
      opponentThinkingRef.current = false;
      setOpponentThinking(false);
    }
    const sid = ++sessionSeqRef.current;
    setBlunder(null);
    setHint(null);
    setHintVisible(false);
    setSession({
      ...cur,
      id: sid,
      game: newGame(cur.startFen),
      outcome: 'in-progress',
      usedHelp: assistModeRef.current === 'guided',
      playerMoves: 0,
    });
  }, []);

  const claimObjective = useCallback(() => {
    setSession((cur) => (cur && cur.outcome === 'in-progress' ? { ...cur, outcome: 'claimed' } : cur));
  }, []);

  const gotoPly = useCallback((ply: number) => {
    setSession((cur) => (cur ? { ...cur, game: gotoGamePly(cur.game, ply) } : cur));
  }, []);

  const selectGroup = useCallback((nextGroup: EndgameGroupId) => {
    setGroup(nextGroup);
    if (nextGroup === 'custom') {
      const custom = createCustomPreset(customMaterial);
      void startNewPosition(custom, defend && custom.canDefend);
      return;
    }
    const first = ENDGAME_PRESETS.find((p) => p.group === nextGroup);
    if (first) {
      setPresetId(first.id);
      const nextDefend = defend && first.canDefend;
      if (!first.canDefend && defend) setDefend(false);
      void startNewPosition(first, nextDefend);
    }
  }, [customMaterial, defend, startNewPosition]);

  const selectPreset = useCallback((id: string) => {
    const found = getEndgamePreset(id);
    if (!found) return;
    setGroup(found.group);
    setPresetId(found.id);
    const nextDefend = defend && found.canDefend;
    if (!found.canDefend && defend) setDefend(false);
    void startNewPosition(found, nextDefend);
  }, [defend, startNewPosition]);

  const changeDefend = useCallback((nextDefend: boolean) => {
    setDefend(nextDefend);
    void startNewPosition(activePreset, nextDefend);
  }, [activePreset, startNewPosition]);

  const changeAssistMode = useCallback((next: EndgameAssistMode) => {
    setAssistMode(next);
    if (next === 'none') {
      setHintVisible(false);
    } else if (next === 'guided') {
      setSession((s) => (s ? { ...s, usedHelp: true } : s));
    }
  }, []);

  const drawFromDatabase = useCallback(
    async (maxPieces: 5 | 7 = dbMaxPieces) => {
      const sid = ++sessionSeqRef.current;
      setGenerating(true);
      setError(null);
      setBlunder(null);
      setHint(null);
      setHintVisible(false);
      setLastEval(null);
      preMoveEvalRef.current.clear();
      advisorQueueRef.current = [];
      if (opponentThinkingRef.current && wsRef.current) {
        wsRef.current.send({ type: 'engine.halt', role: 'black' });
        opponentThinkingRef.current = false;
        setOpponentThinking(false);
      }

      try {
        const extracted = await api.extractRandomDatabaseEndgame({ maxPieces });
        if (sessionSeqRef.current !== sid) return;
        let snap: EvalSnapshot | null = null;
        if (engineId && readyRef.current.has('advisor')) {
          snap = await evaluateFenOnce(extracted.fen, sid);
          if (sessionSeqRef.current !== sid) return;
          if (snap) {
            preMoveEvalRef.current.set(extracted.fen, snap);
            setLastEval(snap);
          }
        }
        const contract = inferDatabaseEndgameContract(extracted.turn, snap);
        const dbPreset = buildDatabaseEndgamePreset(extracted, contract.verdictLabel);
        setStrictSurvival(true);
        strictSurvivalRef.current = true;
        setSession({
          id: sid,
          preset: dbPreset,
          startFen: extracted.fen,
          playerColor: contract.playerColor,
          goal: contract.goal,
          source: 'database',
          game: newGame(extracted.fen),
          outcome: 'in-progress',
          usedHelp: assistModeRef.current === 'guided',
          playerMoves: 0,
        });
      } catch (e) {
        if (sessionSeqRef.current === sid) {
          setError(
            e instanceof Error
              ? e.message
              : 'Ouvrez d’abord une base (.si5/.si4/.pgn) dans l’onglet Bases.',
          );
        }
      } finally {
        if (sessionSeqRef.current === sid) setGenerating(false);
      }
    },
    [dbMaxPieces, engineId, evaluateFenOnce],
  );

  const hasSyzygyConfigured = useMemo(() => {
    const activeEng = engines.find((e) => e.id === engineId);
    if (activeEng?.options?.SyzygyPath?.trim()) return true;
    return engines.some((e) => Boolean(e.options?.SyzygyPath?.trim()));
  }, [engines, engineId]);

  const resetProgress = useCallback(() => {
    const empty = defaultEndgameProgress();
    saveEndgameProgress(empty);
    setProgress(empty);
  }, []);

  const activeHint = useMemo(() => {
    if (!hintVisible || !hint || !currentFen || hint.fen !== currentFen) return null;
    return hint;
  }, [hintVisible, hint, currentFen]);

  const claimState = useMemo(() => {
    if (!session || session.outcome !== 'in-progress') return { available: false, label: '' };
    return checkDecisiveClaim(
      lastEval,
      session.playerColor,
      session.goal,
      session.game.moves.length,
      Boolean(session.preset.isElementaryMate),
    );
  }, [session, lastEval]);

  const board = useMemo(() => {
    if (!session) return null;
    const g = session.game;
    const fen = fenAt(g);
    const turn = turnAt(g);
    const status = statusAt(g);
    const lastMove = g.ply > 0 ? { from: g.moves[g.ply - 1]!.from, to: g.moves[g.ply - 1]!.to } : null;
    const atLive = isAtLive(g);
    const canPlay = atLive && session.outcome === 'in-progress' && (!engineId || turn === session.playerColor) && !opponentThinking;
    const arrows: ArrowSpec[] = [];
    if (activeHint && activeHint.move.length >= 4 && assistMode !== 'none') {
      arrows.push({
        from: activeHint.move.slice(0, 2),
        to: activeHint.move.slice(2, 4),
        rank: 0,
        label: activeHint.san,
      });
    }
    return {
      fen,
      turn,
      status,
      orientation: session.playerColor,
      lastMove,
      arrows,
      interactive: canPlay,
      humanSide: canPlay ? turn : null,
      halfMoveClock: halfMoveClockFromFen(fen),
      legalTargets: (from: string) => legalTargets(g, from),
      needsPromotion: (from: string, to: string) => needsPromotion(g, from, to),
    };
  }, [session, engineId, opponentThinking, activeHint, assistMode]);

  return {
    group,
    presetId,
    activePreset,
    customMaterial,
    defend,
    assistMode,
    blunderAlerts,
    strictSurvival,
    dbMaxPieces,
    hasSyzygyConfigured,
    strength,
    engineId,
    progress,
    session,
    generating,
    opponentThinking,
    hintLoading,
    activeHint,
    lastEval,
    blunder,
    claimState,
    error,
    setError,
    board,
    actions: {
      selectGroup,
      selectPreset,
      setCustomMaterial,
      startNewPosition,
      changeDefend,
      changeAssistMode,
      setBlunderAlerts,
      setStrictSurvival,
      setDbMaxPieces,
      drawFromDatabase,
      setStrength,
      setEngineId,
      playMove,
      requestHint,
      undoMove,
      retrySamePosition,
      claimObjective,
      gotoPly,
      resetProgress,
    },
  };
}
