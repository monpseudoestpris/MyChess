import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { EngineConfig, PieceColor, PieceType, PlyEval, ServerMessage } from '@rcg/shared';
import type { ArrowSpec, BoardMove, SquareHighlight } from '../components/board/boardTypes';
import { pvToSan } from '../domain/chessGame';
import { buildGameTree, treeToGameState } from '../domain/gameTree';
import { fenAt } from '../domain/chessGame';
import {
  CALCULATION_STUDIES,
  buildCalculationBoardOverlay,
  buildVirtualPosition,
  gradeBlindCalculation,
  replayImaginedPlies,
  resolveVirtualMoveInput,
  type BlindCalculationGrade,
  type CalculationStudy,
} from '../domain/learn/blindCalculation';
import { WsClient, api } from '../services/apiClient';

export type CalcInputStage = 'candidates' | 'line';

export interface BlindCalcStats {
  readonly attempts: number;
  readonly masterCount: number;
  readonly candidateHits: number;
  readonly candidateTrials: number;
}

const STATS_STORAGE_ID = 'mychess.blindCalcStats.v1';

function loadStats(): BlindCalcStats {
  try {
    const raw = window.localStorage.getItem(STATS_STORAGE_ID);
    if (!raw) return { attempts: 0, masterCount: 0, candidateHits: 0, candidateTrials: 0 };
    const p = JSON.parse(raw) as Partial<BlindCalcStats>;
    return {
      attempts: typeof p.attempts === 'number' ? p.attempts : 0,
      masterCount: typeof p.masterCount === 'number' ? p.masterCount : 0,
      candidateHits: typeof p.candidateHits === 'number' ? p.candidateHits : 0,
      candidateTrials: typeof p.candidateTrials === 'number' ? p.candidateTrials : 0,
    };
  } catch {
    return { attempts: 0, masterCount: 0, candidateHits: 0, candidateTrials: 0 };
  }
}

function saveStats(next: BlindCalcStats): void {
  try {
    window.localStorage.setItem(STATS_STORAGE_ID, JSON.stringify(next));
  } catch {
    /* sandbox / CSP */
  }
}

function pickAnalystEngineId(engines: readonly EngineConfig[]): string | null {
  const sf = engines.find(
    (e) => e.dialect === 'stockfish' || /stockfish/i.test(e.name) || /stockfish/i.test(e.binaryPath),
  );
  return sf?.id ?? engines[0]?.id ?? null;
}

export function useBlindCalculation(active: boolean, engines: readonly EngineConfig[]) {
  const [studyIdx, setStudyIdx] = useState(1); // Démarre sur Le vrai Cadeau Grec
  const [customPosition, setCustomPosition] = useState<{
    title: string;
    fen: string;
    prompt: string;
  } | null>(null);
  const [targetPlies, setTargetPlies] = useState<3 | 4>(CALCULATION_STUDIES[1]!.targetPlies);
  const [requireCandidates, setRequireCandidates] = useState(true);
  const [inputStage, setInputStage] = useState<CalcInputStage>('candidates');

  const [candidateUcis, setCandidateUcis] = useState<string[]>([]);
  const [imaginedUcis, setImaginedUcis] = useState<string[]>([]);
  const [pieceFilter, setPieceFilter] = useState<PieceType | null>(null);
  const [sanInput, setSanInput] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);

  const [verifying, setVerifying] = useState(false);
  const [grade, setGrade] = useState<BlindCalculationGrade | null>(null);
  const [replayPly, setReplayPly] = useState<number | null>(null);
  const [drawingDb, setDrawingDb] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [stats, setStats] = useState<BlindCalcStats>(() => loadStats());

  const analystEngineId = useMemo(() => pickAnalystEngineId(engines), [engines]);
  const study: CalculationStudy = CALCULATION_STUDIES[studyIdx] ?? CALCULATION_STUDIES[0]!;

  const startFen = customPosition ? customPosition.fen : study.fen;
  const activeTitle = customPosition ? customPosition.title : study.title;
  const activePrompt = customPosition ? customPosition.prompt : study.prompt;
  const playerColor: PieceColor = startFen.split(' ')[1] === 'b' ? 'b' : 'w';

  const rootSnap = useMemo(() => buildVirtualPosition(startFen, []), [startFen]);
  const virtualSnap = useMemo(
    () => buildVirtualPosition(startFen, imaginedUcis),
    [startFen, imaginedUcis],
  );
  const imaginedPlies = useMemo(
    () => replayImaginedPlies(startFen, imaginedUcis),
    [startFen, imaginedUcis],
  );

  const wsRef = useRef<WsClient | null>(null);
  const reviewSeqRef = useRef(0);
  const pendingReviewRef = useRef<{
    reviewId: string;
    startFen: string;
    playerColor: PieceColor;
    candidateUcis: readonly string[];
    imaginedUcis: readonly string[];
    evals: Map<number, PlyEval>;
  } | null>(null);

  useEffect(() => {
    if (!active) return;
    const ws = new WsClient();
    wsRef.current = ws;

    const unsub = ws.subscribe((msg: ServerMessage) => {
      const pending = pendingReviewRef.current;
      if (!pending) return;
      if (
        (msg.type !== 'review.ply' && msg.type !== 'review.done' && msg.type !== 'review.error') ||
        msg.reviewId !== pending.reviewId
      ) {
        return;
      }
      if (msg.type === 'review.ply') {
        pending.evals.set(msg.plyEval.ply, msg.plyEval);
        return;
      }
      pendingReviewRef.current = null;
      setVerifying(false);
      if (msg.type === 'review.error') {
        setInputError(msg.message);
        return;
      }
      if (!msg.cancelled) {
        const plies = replayImaginedPlies(pending.startFen, pending.imaginedUcis);
        const computed = gradeBlindCalculation({
          startFen: pending.startFen,
          playerColor: pending.playerColor,
          candidateUcis: pending.candidateUcis,
          imaginedPlies: plies,
          plyEvals: pending.evals,
        });
        setGrade(computed);
        setStats((prev) => {
          const next: BlindCalcStats = {
            attempts: prev.attempts + 1,
            masterCount: prev.masterCount + (computed.verdict === 'master' ? 1 : 0),
            candidateHits: prev.candidateHits + (computed.candidateHit === true ? 1 : 0),
            candidateTrials: prev.candidateTrials + (computed.candidateHit !== null ? 1 : 0),
          };
          saveStats(next);
          return next;
        });
      }
    });

    ws.connect();
    return () => {
      unsub();
      if (pendingReviewRef.current) {
        ws.send({ type: 'review.stop', reviewId: pendingReviewRef.current.reviewId });
        pendingReviewRef.current = null;
      }
      setVerifying(false);
      ws.close();
      wsRef.current = null;
    };
  }, [active]);

  const resetPositionState = useCallback(
    (nextTargetPlies: 3 | 4 = targetPlies, useCand = requireCandidates) => {
      setCandidateUcis([]);
      setImaginedUcis([]);
      setPieceFilter(null);
      setSanInput('');
      setInputError(null);
      setGrade(null);
      setReplayPly(null);
      setFlipped(false);
      setTargetPlies(nextTargetPlies);
      setInputStage(useCand ? 'candidates' : 'line');
    },
    [targetPlies, requireCandidates],
  );

  const selectStudy = useCallback(
    (idx: number) => {
      const clamped = ((idx % CALCULATION_STUDIES.length) + CALCULATION_STUDIES.length) % CALCULATION_STUDIES.length;
      const target = CALCULATION_STUDIES[clamped]!;
      setStudyIdx(clamped);
      setCustomPosition(null);
      resetPositionState(target.targetPlies);
    },
    [resetPositionState],
  );

  const loadCustomFen = useCallback(
    (fen: string, title: string, prompt = 'Sélectionnez vos coups candidats puis calculez 3 à 4 demi-coups sans bouger les pièces.') => {
      setCustomPosition({ fen, title, prompt });
      resetPositionState(3);
    },
    [resetPositionState],
  );

  const drawFromDatabase = useCallback(async () => {
    setDrawingDb(true);
    setInputError(null);
    try {
      const picked = await api.pickRandomDatabaseGame({ minElo: 1800, minPlies: 32 });
      const built = buildGameTree(picked.game);
      const ply = Math.min(34, Math.max(20, Math.floor(built.mainline.length * 0.5)));
      const nodeId = built.mainline[ply - 1] ?? 'root';
      const st = treeToGameState(built, nodeId);
      const fen = fenAt(st);
      loadCustomFen(
        fen,
        `${picked.summary.white} vs ${picked.summary.black} (coup ${Math.ceil(ply / 2)})`,
        'Milieu de jeu réel extrait de la base : identifiez 2 candidats puis visualisez 3 demi-coups.',
      );
    } catch (e) {
      setInputError(
        e instanceof Error
          ? e.message
          : 'Ouvrez d’abord une base (.si5/.si4/.pgn) dans l’onglet Bases.',
      );
    } finally {
      setDrawingDb(false);
    }
  }, [loadCustomFen]);

  const toggleCandidateUci = useCallback(
    (uci: string) => {
      if (grade || verifying) return;
      if (!rootSnap.legalMoves.some((m) => m.uci === uci)) return;
      setInputError(null);
      setCandidateUcis((prev) => {
        if (prev.includes(uci)) return prev.filter((x) => x !== uci);
        if (prev.length >= 3) return [...prev.slice(1), uci];
        return [...prev, uci];
      });
    },
    [grade, verifying, rootSnap.legalMoves],
  );

  const startLineWithCandidate = useCallback((uci: string) => {
    setInputStage('line');
    setImaginedUcis([uci]);
    setPieceFilter(null);
    setSanInput('');
    setInputError(null);
  }, []);

  const appendVirtualUci = useCallback(
    (uci: string) => {
      if (grade || verifying) return;
      if (imaginedUcis.length >= targetPlies) return;
      const snap = buildVirtualPosition(startFen, imaginedUcis);
      if (!snap.legalMoves.some((m) => m.uci === uci)) {
        setInputError('Ce coup n’est pas légal dans la position imaginée à ce pli.');
        return;
      }
      setInputError(null);
      setImaginedUcis((prev) => [...prev, uci]);
      setPieceFilter(null);
      setSanInput('');
    },
    [grade, verifying, imaginedUcis, targetPlies, startFen],
  );

  const handleBoardMove = useCallback(
    (m: BoardMove) => {
      if (grade || verifying) return;
      const uci = `${m.from}${m.to}${m.promotion ?? ''}`;
      if (inputStage === 'candidates') {
        toggleCandidateUci(uci);
      } else {
        appendVirtualUci(uci);
      }
    },
    [grade, verifying, inputStage, toggleCandidateUci, appendVirtualUci],
  );

  const submitSanText = useCallback(() => {
    if (!sanInput.trim()) return;
    if (inputStage === 'candidates') {
      const resolved = resolveVirtualMoveInput(startFen, [], sanInput);
      if (!resolved) {
        setInputError(`Coup candidat introuvable ou illégal : « ${sanInput.trim()} »`);
        return;
      }
      toggleCandidateUci(resolved.uci);
      setSanInput('');
      return;
    }
    const resolved = resolveVirtualMoveInput(startFen, imaginedUcis, sanInput);
    if (!resolved) {
      setInputError(`Coup illégal au pli #${imaginedUcis.length + 1} : « ${sanInput.trim()} »`);
      return;
    }
    appendVirtualUci(resolved.uci);
  }, [sanInput, inputStage, startFen, imaginedUcis, toggleCandidateUci, appendVirtualUci]);

  const popLastImaginedPly = useCallback(() => {
    if (verifying || grade) return;
    setImaginedUcis((prev) => prev.slice(0, -1));
    setInputError(null);
  }, [verifying, grade]);

  const submitCalculation = useCallback(() => {
    if (verifying || imaginedPlies.length === 0) return;
    setInputError(null);

    // Repli hors-ligne sur la variante de référence si aucun moteur UCI n'est configuré
    if (!analystEngineId || !wsRef.current) {
      const ref = customPosition ? [] : study.referenceLineUci;
      const matchedFirst = ref[0] !== undefined && imaginedPlies[0]?.uci === ref[0];
      const matchedAll = ref.length > 0 && imaginedPlies.every((p, idx) => ref[idx] === p.uci);
      setGrade({
        overallScorePct: matchedAll ? 100 : matchedFirst ? 72 : 35,
        verdict: matchedAll ? 'master' : matchedFirst ? 'good-start' : 'missed',
        summary: matchedAll
          ? 'Séquence conforme à la ligne de référence (ajoutez Stockfish dans Moteurs pour une vérification MultiPV complète).'
          : 'Comparez votre séquence avec la ligne de référence de l’étude.',
        candidateHit:
          candidateUcis.length > 0 && ref[0] !== undefined ? candidateUcis.includes(ref[0]) : null,
        ...(ref[0] ? { rootBestSan: pvToSan(startFen, [ref[0]], 1)[0] ?? ref[0] } : {}),
        rootBestPvSan: ref.length > 0 ? pvToSan(startFen, [...ref], 4) : [],
        plies: imaginedPlies.map((p, i) => ({
          plyIndex: i,
          side: p.side,
          isPlayerTurn: p.side === playerColor,
          imaginedUci: p.uci,
          imaginedSan: p.san,
          ...(ref[i] ? { engineBestUci: ref[i], engineBestSan: pvToSan(i === 0 ? startFen : imaginedPlies[i - 1]!.fenAfter, [ref[i]!], 1)[0] } : {}),
          winLossPct: ref[i] === p.uci ? 0 : 10,
          verdict: ref[i] === p.uci ? 'optimal' : 'sound',
          comment: ref[i] === p.uci ? 'Conforme à la ligne modèle.' : 'Variante différente de la ligne modèle.',
        })),
      });
      return;
    }

    const reviewId = `blind-calc-${++reviewSeqRef.current}`;
    pendingReviewRef.current = {
      reviewId,
      startFen,
      playerColor,
      candidateUcis,
      imaginedUcis,
      evals: new Map(),
    };
    setVerifying(true);
    wsRef.current.send({
      type: 'review.start',
      reviewId,
      engineId: analystEngineId,
      startFen,
      moves: [...imaginedUcis],
      preset: 'fast',
      timePerPlyMs: 360,
      multipv: 2,
    });
  }, [
    verifying,
    imaginedPlies,
    analystEngineId,
    customPosition,
    study.referenceLineUci,
    candidateUcis,
    startFen,
    playerColor,
    imaginedUcis,
  ]);

  const candidateChips = useMemo(
    () =>
      candidateUcis.map((uci) => ({
        uci,
        san: pvToSan(startFen, [uci], 1)[0] ?? uci,
      })),
    [candidateUcis, startFen],
  );

  // En mode rejeu post-correction, on peut visualiser la position atteinte au pli `replayPly`
  const displayedFen = useMemo(() => {
    if (grade && replayPly !== null && replayPly > 0) {
      return imaginedPlies[replayPly - 1]?.fenAfter ?? startFen;
    }
    return startFen; // STRICTEMENT FIGÉ pendant tout le calcul !
  }, [grade, replayPly, imaginedPlies, startFen]);

  const overlay = useMemo(() => {
    if (grade && replayPly !== null && replayPly > 0) {
      return { arrows: [] as ArrowSpec[], squareHighlights: [] as SquareHighlight[] };
    }
    return buildCalculationBoardOverlay(startFen, candidateUcis, imaginedPlies, playerColor);
  }, [grade, replayPly, startFen, candidateUcis, imaginedPlies, playerColor]);

  const activeSnap = inputStage === 'candidates' ? rootSnap : virtualSnap;
  const canContinueAdding = !grade && !verifying && (inputStage === 'candidates' || (imaginedUcis.length < targetPlies && !virtualSnap.isGameOver));

  const orientation: PieceColor = flipped
    ? playerColor === 'w'
      ? 'b'
      : 'w'
    : playerColor;

  const board = {
    fen: displayedFen,
    turn: activeSnap.turn,
    orientation,
    lastMove:
      grade && replayPly !== null && replayPly > 0 && imaginedPlies[replayPly - 1]
        ? { from: imaginedPlies[replayPly - 1]!.from, to: imaginedPlies[replayPly - 1]!.to }
        : null,
    inCheck: grade && replayPly !== null && replayPly > 0 ? false : rootSnap.inCheck,
    interactive: canContinueAdding,
    humanSide: canContinueAdding ? activeSnap.turn : null,
    arrows: overlay.arrows,
    squareHighlights: overlay.squareHighlights,
    legalTargets: (from: string) =>
      activeSnap.legalMoves.filter((m) => m.from === from).map((m) => m.to),
    needsPromotion: (from: string, to: string) =>
      activeSnap.legalMoves.some((m) => m.from === from && m.to === to && m.uci.length === 5),
  };

  return {
    study,
    studyIdx,
    isCustom: Boolean(customPosition),
    activeTitle,
    activePrompt,
    startFen,
    playerColor,
    targetPlies,
    requireCandidates,
    inputStage,
    setInputStage,
    candidateChips,
    imaginedPlies,
    virtualSnap,
    pieceFilter,
    setPieceFilter,
    sanInput,
    setSanInput,
    inputError,
    verifying,
    hasEngine: Boolean(analystEngineId),
    grade,
    replayPly,
    setReplayPly,
    drawingDb,
    stats,
    board,
    actions: {
      selectStudy,
      nextStudy: () => selectStudy(studyIdx + 1),
      loadCustomFen,
      drawFromDatabase,
      setTargetPlies: (n: 3 | 4) => {
        setTargetPlies(n);
        if (imaginedUcis.length > n) setImaginedUcis((prev) => prev.slice(0, n));
      },
      setRequireCandidates: (v: boolean) => {
        setRequireCandidates(v);
        if (!v && inputStage === 'candidates') setInputStage('line');
      },
      toggleCandidateUci,
      startLineWithCandidate,
      appendVirtualUci,
      handleBoardMove,
      submitSanText,
      popLastImaginedPly,
      resetCurrent: () => resetPositionState(targetPlies, requireCandidates),
      submitCalculation,
      toggleFlip: useCallback(() => setFlipped((v) => !v), []),
      dismissError: useCallback(() => setInputError(null), []),
    },
  };
}
