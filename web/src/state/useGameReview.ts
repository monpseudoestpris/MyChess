import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildGameReviewReport,
  type EngineConfig,
  type GameReviewReport,
  type PieceColor,
  type PlyEval,
  type ReviewedMove,
  type ReviewPresetId,
  type ServerMessage,
} from '@rcg/shared';
import { fenAt, pvToSan, START_FEN, type GameState } from '../domain/chessGame';
import { fenToOpeningKey, type OpeningIndex } from '../domain/openings';
import type { WsClient } from '../services/apiClient';

export type ReviewRunStatus = 'idle' | 'running' | 'done' | 'cancelled' | 'error';

interface ReviewRunState {
  status: ReviewRunStatus;
  reviewId: string | null;
  reviewFingerprint: string | null;
  engineName: string;
  preset: ReviewPresetId;
  totalPlies: number;
  completed: number;
  plies: Array<PlyEval | null>;
  error: string | null;
}

interface ReviewSnapshot {
  fingerprint: string;
  game: GameState;
  bookPlies: number;
}

function gameFingerprint(g: GameState): string {
  return `${g.startFen}|${g.moves.map((m) => m.uci).join(' ')}`;
}

function computeBookPlies(g: GameState, openingIndex: OpeningIndex | null): number {
  if (!openingIndex || g.moves.length === 0) return 0;
  const limit = Math.min(g.moves.length, 24);
  let lastBookPly = 0;
  for (let p = 1; p <= limit; p++) {
    if (openingIndex.byKey.has(fenToOpeningKey(fenAt(g, p)))) {
      lastBookPly = p;
    }
  }
  return lastBookPly;
}

function pickDefaultStockfishId(engines: readonly EngineConfig[]): string | null {
  const sf = engines.find(
    (e) => e.dialect === 'stockfish' || /stockfish/i.test(e.name) || /stockfish/i.test(e.binaryPath),
  );
  return sf?.id ?? engines[0]?.id ?? null;
}

function parseStartPositionMeta(startFen: string): { turn: PieceColor; moveNumber: number } {
  const parts = startFen.trim().split(/\s+/);
  const turn: PieceColor = parts[1] === 'b' ? 'b' : 'w';
  const num = Number.parseInt(parts[5] ?? '1', 10);
  return { turn, moveNumber: Number.isFinite(num) && num > 0 ? num : 1 };
}

const INITIAL_RUN: ReviewRunState = {
  status: 'idle',
  reviewId: null,
  reviewFingerprint: null,
  engineName: '',
  preset: 'balanced',
  totalPlies: 0,
  completed: 0,
  plies: [],
  error: null,
};

export function useGameReview(params: {
  ws: WsClient;
  engines: readonly EngineConfig[];
  game: GameState;
  openingIndex: OpeningIndex | null;
}) {
  const { ws, engines, game, openingIndex } = params;

  const [selectedEngineId, setSelectedEngineId] = useState<string | null>(null);
  const [preset, setPreset] = useState<ReviewPresetId>('balanced');
  const [runState, setRunState] = useState<ReviewRunState>(INITIAL_RUN);

  const engineId = useMemo(() => {
    if (selectedEngineId && engines.some((e) => e.id === selectedEngineId)) return selectedEngineId;
    return pickDefaultStockfishId(engines);
  }, [selectedEngineId, engines]);

  const gameRef = useRef(game);
  gameRef.current = game;
  const openingIndexRef = useRef(openingIndex);
  openingIndexRef.current = openingIndex;
  const runRef = useRef(runState);
  runRef.current = runState;
  const snapshotRef = useRef<ReviewSnapshot | null>(null);

  const currentFingerprint = gameFingerprint(game);

  // Abonnement aux événements de bilan Stockfish sur le WebSocket partagé
  useEffect(() => {
    const off = ws.subscribe((msg: ServerMessage) => {
      const activeId = runRef.current.reviewId;
      switch (msg.type) {
        case 'review.started':
          if (msg.reviewId !== activeId) return;
          setRunState((prev) => (prev.reviewId === msg.reviewId ? {
            ...prev,
            status: 'running',
            engineName: msg.engineName,
            totalPlies: msg.totalPlies,
            completed: 0,
            plies: Array.from({ length: msg.totalPlies }, () => null),
          } : prev));
          break;
        case 'review.ply':
          if (msg.reviewId !== activeId) return;
          setRunState((prev) => {
            if (prev.reviewId !== msg.reviewId) return prev;
            const nextPlies = prev.plies.length === msg.total
              ? prev.plies.slice()
              : Array.from({ length: msg.total }, (_, i) => prev.plies[i] ?? null);
            nextPlies[msg.plyEval.ply] = msg.plyEval;
            return {
              ...prev,
              totalPlies: msg.total,
              completed: msg.completed,
              plies: nextPlies,
            };
          });
          break;
        case 'review.done':
          if (msg.reviewId !== activeId) return;
          setRunState((prev) => (prev.reviewId === msg.reviewId ? {
            ...prev,
            status: msg.cancelled ? 'cancelled' : 'done',
            completed: msg.completed,
            totalPlies: msg.total,
          } : prev));
          break;
        case 'review.error':
          if (msg.reviewId !== activeId) return;
          setRunState((prev) => (prev.reviewId === msg.reviewId ? {
            ...prev,
            status: 'error',
            error: msg.message,
          } : prev));
          break;
      }
    });
    return () => {
      off();
      if (runRef.current.status === 'running' && runRef.current.reviewId) {
        ws.send({ type: 'review.stop', reviewId: runRef.current.reviewId });
      }
    };
  }, [ws]);

  // Annule proprement un scan en cours si l'utilisateur change de partie
  useEffect(() => {
    if (runState.status === 'running' && runState.reviewFingerprint && runState.reviewFingerprint !== currentFingerprint) {
      if (runState.reviewId) ws.send({ type: 'review.stop', reviewId: runState.reviewId });
      setRunState((prev) => ({ ...prev, status: 'cancelled' }));
    }
  }, [currentFingerprint, runState.status, runState.reviewFingerprint, runState.reviewId, ws]);

  const startReview = useCallback((overrideGame?: GameState, presetOverride?: ReviewPresetId) => {
    if (!engineId) return;
    const target = overrideGame ?? gameRef.current;
    if (target.moves.length === 0) return;

    const chosenPreset = presetOverride ?? preset;
    if (presetOverride) setPreset(presetOverride);

    if (runRef.current.status === 'running' && runRef.current.reviewId) {
      ws.send({ type: 'review.stop', reviewId: runRef.current.reviewId });
    }

    const reviewId = typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `rev-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const fingerprint = gameFingerprint(target);
    const bookPlies = computeBookPlies(target, openingIndexRef.current);
    snapshotRef.current = { fingerprint, game: target, bookPlies };

    const engName = engines.find((e) => e.id === engineId)?.name ?? 'Stockfish';
    const totalPlies = target.moves.length + 1;
    setRunState({
      status: 'running',
      reviewId,
      reviewFingerprint: fingerprint,
      engineName: engName,
      preset: chosenPreset,
      totalPlies,
      completed: 0,
      plies: Array.from({ length: totalPlies }, () => null),
      error: null,
    });

    ws.send({
      type: 'review.start',
      reviewId,
      engineId,
      startFen: target.startFen === START_FEN ? 'startpos' : target.startFen,
      moves: target.moves.map((m) => m.uci),
      preset: chosenPreset,
    });
  }, [engineId, preset, engines, ws]);

  const stopReview = useCallback(() => {
    const id = runRef.current.reviewId;
    if (id && runRef.current.status === 'running') {
      ws.send({ type: 'review.stop', reviewId: id });
    }
  }, [ws]);

  const clearReview = useCallback(() => {
    const id = runRef.current.reviewId;
    if (id && runRef.current.status === 'running') {
      ws.send({ type: 'review.stop', reviewId: id });
    }
    snapshotRef.current = null;
    setRunState(INITIAL_RUN);
  }, [ws]);

  const isForCurrentGame = runState.reviewFingerprint === currentFingerprint;

  const report: GameReviewReport | null = useMemo(() => {
    if (!isForCurrentGame) return null;
    const snap = snapshotRef.current;
    if (!snap || snap.fingerprint !== currentFingerprint) return null;
    if (!runState.plies.some(Boolean)) return null;

    const { turn, moveNumber } = parseStartPositionMeta(snap.game.startFen);
    return buildGameReviewReport({
      engineName: runState.engineName || 'Stockfish',
      preset: runState.preset,
      sourceMoves: snap.game.moves.map((m, i) => ({
        uci: m.uci,
        san: m.san,
        fenBefore: fenAt(snap.game, i),
      })),
      plies: runState.plies,
      startTurn: turn,
      startMoveNumber: moveNumber,
      bookPlies: snap.bookPlies,
      resolveSan: (fenBefore, uci) => pvToSan(fenBefore, [uci], 1)[0],
    });
  }, [isForCurrentGame, currentFingerprint, runState.engineName, runState.preset, runState.plies]);

  const movesByPly = useMemo<ReadonlyMap<number, ReviewedMove>>(() => {
    const map = new Map<number, ReviewedMove>();
    if (report) {
      for (const m of report.moves) map.set(m.ply, m);
    }
    return map;
  }, [report]);

  const effectiveStatus: ReviewRunStatus = isForCurrentGame ? runState.status : 'idle';

  return {
    status: effectiveStatus,
    engineId,
    setEngineId: setSelectedEngineId,
    preset,
    setPreset,
    progress: {
      completed: isForCurrentGame ? runState.completed : 0,
      total: isForCurrentGame ? runState.totalPlies : game.moves.length + 1,
    },
    error: isForCurrentGame ? runState.error : null,
    report,
    movesByPly,
    actions: {
      startReview,
      stopReview,
      clearReview,
    },
  };
}
