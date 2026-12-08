import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import type { EngineConfig, GameDbInfo, PlyEval, ServerMessage } from '@rcg/shared';
import { pvToSan } from '../domain/chessGame';
import { analyzePositionDangers } from '../domain/tacticalThreats';
import { analyzePositionFactors } from '../domain/learn/positionFeatures';
import {
  classifyScoreToVerdict,
  CURATED_JUDGE_POSITIONS,
  extractJudgePositionFromLoadedGame,
  scoreJudgeAttempt,
  type JudgeFactorId,
  type JudgePosition,
  type JudgeVerdict,
} from '../domain/learn/positionJudge';
import { api, type WsClient } from '../services/apiClient';
import type { ArrowSpec, BoardMove, SquareHighlight } from '../components/board/boardTypes';

const STATS_STORAGE = 'mychess.learn.judgeStats.v1';

export interface JudgeStats {
  total: number;
  exact: number;
  close: number;
}

function loadStats(): JudgeStats {
  try {
    const raw = window.localStorage.getItem(STATS_STORAGE);
    if (!raw) return { total: 0, exact: 0, close: 0 };
    const p = JSON.parse(raw) as Partial<JudgeStats>;
    return {
      total: typeof p.total === 'number' ? p.total : 0,
      exact: typeof p.exact === 'number' ? p.exact : 0,
      close: typeof p.close === 'number' ? p.close : 0,
    };
  } catch {
    return { total: 0, exact: 0, close: 0 };
  }
}

function saveStats(s: JudgeStats): void {
  try {
    window.localStorage.setItem(STATS_STORAGE, JSON.stringify(s));
  } catch { /* sandbox / CSP */ }
}

function pickEngineId(engines: readonly EngineConfig[]): string | null {
  const sf = engines.find(
    (e) => e.dialect === 'stockfish' || /stockfish/i.test(e.name) || /stockfish/i.test(e.binaryPath),
  );
  return sf?.id ?? engines[0]?.id ?? null;
}

export function usePositionJudge(
  active: boolean,
  ws: WsClient,
  engines: readonly EngineConfig[],
) {
  const [source, setSource] = useState<'curated' | 'si5'>('curated');
  const [curatedIdx, setCuratedIdx] = useState(0);
  const [position, setPosition] = useState<JudgePosition>(() => CURATED_JUDGE_POSITIONS[0] as JudgePosition);
  const [dbInfo, setDbInfo] = useState<GameDbInfo | null>(null);
  const [si5Eco, setSi5Eco] = useState('');
  const [si5MinElo, setSi5MinElo] = useState(2100);
  const [loadingPos, setLoadingPos] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedVerdict, setSelectedVerdict] = useState<JudgeVerdict | null>(null);
  const [selectedFactor, setSelectedFactor] = useState<JudgeFactorId | null>(null);
  const [candidateMove, setCandidateMove] = useState<{ from: string; to: string; uci: string; san: string } | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [stats, setStats] = useState<JudgeStats>(() => loadStats());

  const [engineEval, setEngineEval] = useState<PlyEval | null>(null);
  const [evaluating, setEvaluating] = useState(false);
  const [previewLineIdx, setPreviewLineIdx] = useState<number | null>(null);
  const activeReviewIdRef = useRef<string | null>(null);

  const engineId = useMemo(() => pickEngineId(engines), [engines]);

  useEffect(() => {
    if (!active) return;
    api.getDatabaseStatus()
      .then((res) => setDbInfo(res.database))
      .catch(() => {});
  }, [active]);

  // Lancer une évaluation Stockfish silencieuse en arrière-plan pour la position courante
  useEffect(() => {
    if (!active || !engineId) {
      setEvaluating(false);
      return;
    }
    const reviewId = `judge-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    activeReviewIdRef.current = reviewId;
    setEngineEval(null);
    setEvaluating(true);

    const unsub = ws.subscribe((msg: ServerMessage) => {
      if (msg.type === 'review.ply' && msg.reviewId === reviewId && msg.plyEval.ply === 0) {
        setEngineEval(msg.plyEval);
      } else if (msg.type === 'review.done' && msg.reviewId === reviewId) {
        setEvaluating(false);
      } else if (msg.type === 'review.error' && msg.reviewId === reviewId) {
        setEvaluating(false);
      }
    });

    ws.send({
      type: 'review.start',
      reviewId,
      engineId,
      startFen: position.fen,
      moves: [],
      preset: 'balanced',
      timePerPlyMs: 1100,
      multipv: 3,
    });

    return () => {
      unsub();
      if (activeReviewIdRef.current === reviewId) {
        ws.send({ type: 'review.stop', reviewId });
        activeReviewIdRef.current = null;
      }
    };
  }, [active, engineId, position.fen, ws]);

  const resetAttempt = useCallback(() => {
    setSelectedVerdict(null);
    setSelectedFactor(null);
    setCandidateMove(null);
    setRevealed(false);
    setPreviewLineIdx(null);
    setFlipped(false);
  }, []);

  const loadCurated = useCallback((idx: number) => {
    const next = CURATED_JUDGE_POSITIONS[idx % CURATED_JUDGE_POSITIONS.length];
    if (!next) return;
    setSource('curated');
    setCuratedIdx(idx % CURATED_JUDGE_POSITIONS.length);
    setPosition(next);
    setError(null);
    resetAttempt();
  }, [resetAttempt]);

  const drawFromSi5 = useCallback(async () => {
    setLoadingPos(true);
    setError(null);
    try {
      for (let attempt = 0; attempt < 4; attempt++) {
        const res = await api.pickRandomDatabaseGame({
          minPlies: 32,
          ...(si5MinElo > 0 ? { minElo: si5MinElo } : {}),
          ...(si5Eco.trim() ? { eco: si5Eco.trim().toUpperCase() } : {}),
        });
        const extracted = extractJudgePositionFromLoadedGame(res.game, 0.35 + Math.random() * 0.45);
        if (extracted) {
          setSource('si5');
          setPosition(extracted);
          resetAttempt();
          setLoadingPos(false);
          return;
        }
      }
      setError('Impossible d’extraire un milieu de jeu exploitable avec ces filtres.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du tirage dans la base .si5.');
    } finally {
      setLoadingPos(false);
    }
  }, [resetAttempt, si5Eco, si5MinElo]);

  const loadCustomFen = useCallback((fen: string, title = 'Position importée') => {
    try {
      const chess = new Chess(fen);
      setPosition({
        id: `custom-${Date.now()}`,
        source: 'curated',
        fen: chess.fen(),
        orientation: chess.turn(),
        title,
        subtitle: 'Position personnalisée',
      });
      setError(null);
      resetAttempt();
    } catch {
      setError('FEN invalide.');
    }
  }, [resetAttempt]);

  const playCandidateMove = useCallback((move: BoardMove) => {
    if (!active || revealed) return;
    try {
      const chess = new Chess(position.fen);
      const played = chess.move({
        from: move.from,
        to: move.to,
        ...(move.promotion ? { promotion: move.promotion } : {}),
      });
      if (!played) return;
      setCandidateMove({
        from: played.from,
        to: played.to,
        uci: `${played.from}${played.to}${played.promotion ?? ''}`,
        san: played.san,
      });
    } catch { /* ignore */ }
  }, [active, position.fen, revealed]);

  const actualVerdict: JudgeVerdict | null = useMemo(() => {
    if (engineEval?.score) {
      return classifyScoreToVerdict(engineEval.score, engineEval.turn);
    }
    return position.expectedVerdict ?? null;
  }, [engineEval, position.expectedVerdict]);

  const submitJudgement = useCallback(() => {
    if (!selectedVerdict) return;
    setRevealed(true);
    if (actualVerdict) {
      const outcome = scoreJudgeAttempt(selectedVerdict, actualVerdict);
      setStats((prev) => {
        const next: JudgeStats = {
          total: prev.total + 1,
          exact: prev.exact + (outcome === 'exact' ? 1 : 0),
          close: prev.close + (outcome === 'close' ? 1 : 0),
        };
        saveStats(next);
        return next;
      });
    }
  }, [actualVerdict, selectedVerdict]);

  const factors = useMemo(() => analyzePositionFactors(position.fen), [position.fen]);
  const dangers = useMemo(
    () => (revealed ? analyzePositionDangers({ fen: position.fen, plyEval: engineEval }) : null),
    [position.fen, engineEval, revealed],
  );

  const pvLinesSan = useMemo(() => {
    if (!revealed || !engineEval) return [];
    return engineEval.lines.map((line) => ({
      multipv: line.rank,
      score: line.score,
      pvUci: line.pv,
      san: pvToSan(position.fen, line.pv, 8),
    }));
  }, [revealed, engineEval, position.fen]);

  const board = useMemo(() => {
    const chess = new Chess(position.fen);
    const turn = chess.turn();
    const orientation: 'w' | 'b' = flipped
      ? (position.orientation === 'w' ? 'b' : 'w')
      : position.orientation;
    const interactive = !revealed;

    const arrows: ArrowSpec[] = [];
    if (!revealed && candidateMove) {
      arrows.push({
        from: candidateMove.from,
        to: candidateMove.to,
        rank: 1,
        tone: 'alt',
        label: candidateMove.san,
      });
    } else if (revealed) {
      const activePv = previewLineIdx !== null ? pvLinesSan[previewLineIdx] : pvLinesSan[0];
      const firstUci = activePv?.pvUci[0] ?? engineEval?.bestMove;
      if (firstUci && firstUci.length >= 4) {
        arrows.push({
          from: firstUci.slice(0, 2),
          to: firstUci.slice(2, 4),
          rank: 0,
          tone: 'best',
          ...(activePv?.san[0] ? { label: activePv.san[0] } : {}),
        });
      }
      if (candidateMove && (!firstUci || candidateMove.uci !== firstUci)) {
        arrows.push({
          from: candidateMove.from,
          to: candidateMove.to,
          rank: 2,
          tone: 'missed',
          label: candidateMove.san,
        });
      }
    }

    const squareHighlights: SquareHighlight[] = [];

    return {
      fen: position.fen,
      turn,
      orientation,
      lastMove: null,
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
  }, [position, flipped, revealed, candidateMove, previewLineIdx, pvLinesSan, engineEval]);

  return {
    source,
    curatedIdx,
    position,
    dbInfo,
    si5Eco,
    si5MinElo,
    loadingPos,
    error,
    selectedVerdict,
    selectedFactor,
    candidateMove,
    revealed,
    stats,
    engineEval,
    evaluating,
    hasEngine: Boolean(engineId),
    actualVerdict,
    factors,
    dangers,
    pvLinesSan,
    previewLineIdx,
    board,
    actions: {
      setSi5Eco,
      setSi5MinElo,
      setSelectedVerdict,
      setSelectedFactor,
      clearCandidateMove: () => setCandidateMove(null),
      setPreviewLineIdx,
      loadCurated,
      nextCurated: () => loadCurated(curatedIdx + 1),
      drawFromSi5,
      loadCustomFen,
      playCandidateMove,
      submitJudgement,
      toggleFlip: () => setFlipped((v) => !v),
    },
  };
}
