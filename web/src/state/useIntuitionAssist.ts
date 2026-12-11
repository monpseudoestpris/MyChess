import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { EngineConfig, PieceColor, PlyEval, ServerMessage } from '@rcg/shared';
import { fenAt, turnAt, type GameState } from '../domain/chessGame';
import {
  buildCascadingHint,
  computePositionSharpness,
  computeTacticalScanOverlay,
  detectOpponentSlip,
  invertFenTurnForThreatRadar,
  type CascadingHintLevel,
  type CascadingHintOutput,
  type OpponentSlipReport,
  type PositionSharpnessReport,
  type TacticalScanOverlay,
} from '../domain/intuitionAssist';
import { WsClient } from '../services/apiClient';

export const INTUITION_PREFS_STORAGE_KEY = 'mychess.intuitionPrefs.v1';
const PROBE_TIME_PER_PLY_MS = 220;

export interface IntuitionPrefs {
  /** Voyant « Position critique » & Jauge de Tranchant WDL au tour du joueur. */
  readonly liveSignalsEnabled: boolean;
  /** Témoin « Opportunité ! » quand l'adversaire commet une vraie imprécision (ΔWin% >= 15%). */
  readonly opponentSlipEnabled: boolean;
  /** Masque la barre d'évaluation en Partie libre pour un jeu 100 % sans spoiler. */
  readonly hideEvalBar: boolean;
}

export const DEFAULT_INTUITION_PREFS: IntuitionPrefs = {
  liveSignalsEnabled: true,
  opponentSlipEnabled: true,
  hideEvalBar: false,
};

export function loadIntuitionPrefs(storage?: Pick<Storage, 'getItem'>): IntuitionPrefs {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    const raw = store?.getItem(INTUITION_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_INTUITION_PREFS;
    const parsed = JSON.parse(raw) as Partial<IntuitionPrefs>;
    return {
      liveSignalsEnabled:
        typeof parsed.liveSignalsEnabled === 'boolean'
          ? parsed.liveSignalsEnabled
          : DEFAULT_INTUITION_PREFS.liveSignalsEnabled,
      opponentSlipEnabled:
        typeof parsed.opponentSlipEnabled === 'boolean'
          ? parsed.opponentSlipEnabled
          : DEFAULT_INTUITION_PREFS.opponentSlipEnabled,
      hideEvalBar:
        typeof parsed.hideEvalBar === 'boolean'
          ? parsed.hideEvalBar
          : DEFAULT_INTUITION_PREFS.hideEvalBar,
    };
  } catch {
    return DEFAULT_INTUITION_PREFS;
  }
}

export function saveIntuitionPrefs(
  prefs: IntuitionPrefs,
  storage?: Pick<Storage, 'setItem'>,
): void {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    store?.setItem(INTUITION_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    /* sandbox / CSP */
  }
}

function pickAnalystEngineId(
  engines: readonly EngineConfig[],
  preferredId?: string | null,
): string | null {
  if (preferredId && engines.some((e) => e.id === preferredId)) return preferredId;
  const sf = engines.find(
    (e) => e.dialect === 'stockfish' || /stockfish/i.test(e.name) || /stockfish/i.test(e.binaryPath),
  );
  return sf?.id ?? engines[0]?.id ?? null;
}

export interface IntuitionContextInput {
  /** 'none' verrouille totalement les sondes, indices et le scan (ex. mode Compétition FIDE). */
  readonly surface: 'game' | 'coach' | 'none';
  readonly game: GameState;
  /** Camp humain assisté (null si moteur vs moteur). */
  readonly humanColor: PieceColor | null;
  readonly isOver: boolean;
  readonly engines: readonly EngineConfig[];
  readonly preferredEngineId?: string | null;
}

interface ProbeSnapshot {
  readonly posId: string;
  readonly hasPrevPly: boolean;
  readonly prevEval: PlyEval | null;
  readonly curEval: PlyEval | null;
  readonly loading: boolean;
}

interface ThreatSnapshot {
  readonly posId: string;
  readonly threatFen: string | null;
  readonly threatMoveUci?: string;
  readonly threatPvUci?: string[];
  readonly loading: boolean;
}

export function useIntuitionAssist(ctx: IntuitionContextInput) {
  const [prefs, setPrefsState] = useState<IntuitionPrefs>(() => loadIntuitionPrefs());
  const [hintState, setHintState] = useState<{ posId: string; level: CascadingHintLevel }>({
    posId: '',
    level: 0,
  });
  const [probeState, setProbeState] = useState<ProbeSnapshot | null>(null);
  const [threatState, setThreatState] = useState<ThreatSnapshot | null>(null);
  const [altHeld, setAltHeld] = useState(false);
  const [scanPinned, setScanPinned] = useState(false);

  const updatePrefs = useCallback((patch: Partial<IntuitionPrefs>) => {
    setPrefsState((cur) => {
      const next: IntuitionPrefs = { ...cur, ...patch };
      saveIntuitionPrefs(next);
      return next;
    });
  }, []);

  const currentFen = useMemo(() => fenAt(ctx.game), [ctx.game]);
  const currentTurn = useMemo(() => turnAt(ctx.game), [ctx.game]);
  const positionId = `${ctx.surface}|${ctx.game.ply}|${currentFen}`;
  const engineId = useMemo(
    () => pickAnalystEngineId(ctx.engines, ctx.preferredEngineId),
    [ctx.engines, ctx.preferredEngineId],
  );

  // Réinitialisation synchrone sans useEffect à chaque nouveau demi-coup
  const hintLevel: CascadingHintLevel =
    ctx.surface !== 'none' && hintState.posId === positionId ? hintState.level : 0;
  const activeProbe = probeState?.posId === positionId ? probeState : null;
  const activeThreat = threatState?.posId === positionId ? threatState : null;

  const isHumanTurn =
    ctx.surface !== 'none' &&
    !ctx.isOver &&
    ctx.humanColor !== null &&
    currentTurn === ctx.humanColor;

  const wsRef = useRef<WsClient | null>(null);
  const seqRef = useRef(0);
  const activeRunRef = useRef<{
    reviewId: string;
    kind: 'main' | 'threat';
    posId: string;
    hasPrevPly: boolean;
    threatFen: string | null;
  } | null>(null);
  const queuedThreatRef = useRef<{ posId: string; fen: string; engineId: string } | null>(null);

  const launchThreatProbe = useCallback((posId: string, fen: string, engId: string) => {
    const ws = wsRef.current;
    const flipped = invertFenTurnForThreatRadar(fen);
    if (!flipped || !ws) {
      setThreatState({ posId, threatFen: null, loading: false });
      return;
    }
    const reviewId = `int-thr-${++seqRef.current}`;
    activeRunRef.current = {
      reviewId,
      kind: 'threat',
      posId,
      hasPrevPly: false,
      threatFen: flipped,
    };
    setThreatState({ posId, threatFen: flipped, loading: true });
    ws.send({
      type: 'review.start',
      reviewId,
      engineId: engId,
      startFen: flipped,
      moves: [],
      preset: 'fast',
      timePerPlyMs: PROBE_TIME_PER_PLY_MS,
      multipv: 1,
    });
  }, []);

  // Connexion WebSocket dédiée (ouverte uniquement quand la surface est active)
  useEffect(() => {
    if (ctx.surface === 'none') return;
    const ws = new WsClient();
    wsRef.current = ws;

    const unsub = ws.subscribe((msg: ServerMessage) => {
      const run = activeRunRef.current;
      if (!run) return;
      if (
        (msg.type !== 'review.ply' && msg.type !== 'review.done' && msg.type !== 'review.error') ||
        msg.reviewId !== run.reviewId
      ) {
        return;
      }

      if (run.kind === 'main') {
        if (msg.type === 'review.ply') {
          setProbeState((prev) => {
            const base: ProbeSnapshot =
              prev && prev.posId === run.posId
                ? prev
                : {
                    posId: run.posId,
                    hasPrevPly: run.hasPrevPly,
                    prevEval: null,
                    curEval: null,
                    loading: true,
                  };
            if (run.hasPrevPly && msg.plyEval.ply === 0) {
              return { ...base, prevEval: msg.plyEval };
            }
            return { ...base, curEval: msg.plyEval };
          });
        } else {
          activeRunRef.current = null;
          setProbeState((prev) =>
            prev && prev.posId === run.posId ? { ...prev, loading: false } : prev,
          );
          const queued = queuedThreatRef.current;
          if (queued && queued.posId === run.posId) {
            queuedThreatRef.current = null;
            launchThreatProbe(queued.posId, queued.fen, queued.engineId);
          }
        }
        return;
      }

      // run.kind === 'threat'
      if (msg.type === 'review.ply') {
        const topLine = msg.plyEval.lines[0];
        const moveUci = msg.plyEval.bestMove ?? topLine?.pv[0];
        setThreatState({
          posId: run.posId,
          threatFen: run.threatFen,
          ...(moveUci ? { threatMoveUci: moveUci } : {}),
          ...(topLine?.pv ? { threatPvUci: topLine.pv } : {}),
          loading: false,
        });
      } else {
        activeRunRef.current = null;
        setThreatState((prev) =>
          prev && prev.posId === run.posId ? { ...prev, loading: false } : prev,
        );
      }
    });

    ws.connect();

    return () => {
      unsub();
      if (activeRunRef.current) {
        ws.send({ type: 'review.stop', reviewId: activeRunRef.current.reviewId });
        activeRunRef.current = null;
      }
      queuedThreatRef.current = null;
      ws.close();
      wsRef.current = null;
    };
  }, [ctx.surface, launchThreatProbe]);

  const shouldProbeMain =
    isHumanTurn &&
    engineId !== null &&
    (prefs.liveSignalsEnabled || prefs.opponentSlipEnabled || hintLevel >= 2);

  // Sonde légère MultiPV=2 + WDL au tour du joueur
  useEffect(() => {
    if (!shouldProbeMain || !engineId) return;
    if (activeProbe && (activeProbe.curEval !== null || activeProbe.loading)) return;
    const ws = wsRef.current;
    if (!ws) return;

    if (activeRunRef.current) {
      ws.send({ type: 'review.stop', reviewId: activeRunRef.current.reviewId });
      activeRunRef.current = null;
    }

    const hasPrevPly = prefs.opponentSlipEnabled && ctx.game.ply >= 1;
    const startFen = hasPrevPly ? fenAt(ctx.game, ctx.game.ply - 1) : currentFen;
    const lastUci = hasPrevPly ? ctx.game.moves[ctx.game.ply - 1]?.uci : undefined;
    const moves = hasPrevPly && lastUci ? [lastUci] : [];
    const reviewId = `int-main-${++seqRef.current}`;

    activeRunRef.current = {
      reviewId,
      kind: 'main',
      posId: positionId,
      hasPrevPly: moves.length === 1,
      threatFen: null,
    };
    setProbeState({
      posId: positionId,
      hasPrevPly: moves.length === 1,
      prevEval: null,
      curEval: null,
      loading: true,
    });

    ws.send({
      type: 'review.start',
      reviewId,
      engineId,
      startFen,
      moves,
      preset: 'fast',
      timePerPlyMs: PROBE_TIME_PER_PLY_MS,
      multipv: 2,
    });
  }, [shouldProbeMain, engineId, activeProbe, prefs.opponentSlipEnabled, ctx.game, currentFen, positionId]);

  // Déclenchement à la demande du Palier 1 (Radar de menace)
  const ensureThreatRadar = useCallback(() => {
    if (ctx.surface === 'none' || !engineId) return;
    if (activeThreat && (activeThreat.threatFen === null || activeThreat.threatMoveUci || activeThreat.loading)) {
      return;
    }
    if (activeRunRef.current?.kind === 'main' && activeRunRef.current.posId === positionId) {
      queuedThreatRef.current = { posId: positionId, fen: currentFen, engineId };
      setThreatState({ posId: positionId, threatFen: invertFenTurnForThreatRadar(currentFen), loading: true });
      return;
    }
    launchThreatProbe(positionId, currentFen, engineId);
  }, [ctx.surface, engineId, activeThreat, positionId, currentFen, launchThreatProbe]);

  const setCascadingHintLevel = useCallback(
    (level: CascadingHintLevel) => {
      if (ctx.surface === 'none') return;
      setHintState({ posId: positionId, level });
      if (level === 1 || level === 2) {
        ensureThreatRadar();
      }
    },
    [ctx.surface, positionId, ensureThreatRadar],
  );

  const advanceHint = useCallback(() => {
    if (ctx.surface === 'none') return;
    const next = (hintLevel < 3 ? hintLevel + 1 : 1) as CascadingHintLevel;
    setCascadingHintLevel(next);
  }, [ctx.surface, hintLevel, setCascadingHintLevel]);

  const clearHint = useCallback(() => {
    setHintState({ posId: positionId, level: 0 });
  }, [positionId]);

  // Maintien touche Alt pour le Scan visuel (avec nettoyage blur/visibilitychange anti touche collée)
  useEffect(() => {
    if (ctx.surface === 'none') return;
    const isAltCode = (code: string) => code === 'AltLeft' || code === 'AltRight';
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isAltCode(e.code)) return;
      const el = e.target as HTMLElement | null;
      if (el?.closest('input, textarea, select')) return;
      e.preventDefault();
      setAltHeld(true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (isAltCode(e.code) || !e.altKey) {
        setAltHeld(false);
      }
    };
    const clearAlt = () => setAltHeld(false);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearAlt);
    document.addEventListener('visibilitychange', clearAlt);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearAlt);
      document.removeEventListener('visibilitychange', clearAlt);
      setAltHeld(false);
    };
  }, [ctx.surface]);

  const scanActive = ctx.surface !== 'none' && (altHeld || scanPinned);

  const scanOverlay: TacticalScanOverlay | null = useMemo(() => {
    if (!scanActive) return null;
    return computeTacticalScanOverlay(currentFen, ctx.humanColor ?? currentTurn);
  }, [scanActive, currentFen, ctx.humanColor, currentTurn]);

  const sharpness: PositionSharpnessReport | null = useMemo(() => {
    if (!isHumanTurn || !prefs.liveSignalsEnabled || !activeProbe?.curEval) return null;
    const ev = activeProbe.curEval;
    return computePositionSharpness({
      ...(ev.wdl ? { wdl: ev.wdl } : {}),
      lines: ev.lines,
      turn: ev.turn,
    });
  }, [isHumanTurn, prefs.liveSignalsEnabled, activeProbe]);

  const opponentSlip: OpponentSlipReport | null = useMemo(() => {
    if (!isHumanTurn || !prefs.opponentSlipEnabled || !ctx.humanColor || !activeProbe?.curEval) {
      return null;
    }
    return detectOpponentSlip({
      prevPlyEval: activeProbe.prevEval,
      currentPlyEval: activeProbe.curEval,
      humanColor: ctx.humanColor,
    });
  }, [isHumanTurn, prefs.opponentSlipEnabled, ctx.humanColor, activeProbe]);

  const hintOutput: CascadingHintOutput = useMemo(() => {
    const cur = activeProbe?.curEval;
    const topLine = cur?.lines.find((l) => l.rank === 1) ?? cur?.lines[0];
    const bestMoveUci = cur?.bestMove ?? topLine?.pv[0];
    return buildCascadingHint({
      level: hintLevel,
      fen: currentFen,
      ...(bestMoveUci ? { bestMoveUci } : {}),
      ...(topLine?.pv ? { bestPvUci: topLine.pv } : {}),
      threatFen: activeThreat?.threatFen ?? null,
      ...(activeThreat?.threatMoveUci ? { threatMoveUci: activeThreat.threatMoveUci } : {}),
      ...(activeThreat?.threatPvUci ? { threatPvUci: activeThreat.threatPvUci } : {}),
    });
  }, [hintLevel, currentFen, activeProbe, activeThreat]);

  const hintLoading =
    (hintLevel === 1 && Boolean(activeThreat?.loading)) ||
    (hintLevel >= 2 && Boolean(activeProbe?.loading && !activeProbe?.curEval));

  return {
    prefs,
    updatePrefs,
    engineId,
    isHumanTurn,
    probing: Boolean(activeProbe?.loading),
    currentEval: activeProbe?.curEval ?? null,
    previousEval: activeProbe?.prevEval ?? null,
    sharpness,
    opponentSlip,
    hintLevel,
    hintOutput,
    hintLoading,
    setCascadingHintLevel,
    advanceHint,
    clearHint,
    scanActive,
    scanPinned,
    setScanPinned,
    toggleScanPinned: useCallback(() => setScanPinned((v) => !v), []),
    scanOverlay,
  };
}
