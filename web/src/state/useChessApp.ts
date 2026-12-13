import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { EngineConfig, EngineRole, OfficialPersonalityMeta, OpeningBooksConfig, ServerMessage, UciInfoLine, UciScore } from '@rcg/shared';
import { WsClient, api } from '../services/apiClient';
import {
  fenAt, hasOnlyKing, isAtLive, newGame, playUci, pvToSan, statusAt, turnAt, uciMoves, undo, gotoPly, legalTargets, needsPromotion,
  type GameState, type GameStatus,
} from '../domain/chessGame';
import {
  evaluateCandidateMove, loadMoveCheckEnabled, saveMoveCheckEnabled,
  type EvalSnapshot, type MoveWarning,
} from '../domain/moveCheck';
import { flagged, initClock, pause, press, remaining, start as clockStart, type ClockConfig, type ClockState } from '../domain/clockController';
import { loadGameArrowsEnabled, saveGameArrowsEnabled, type ArrowSpec, type BoardMove } from '../components/board/boardTypes';
import { generateOpponent, type RandomOpponent } from '../domain/randomPersonality';
import type { ArchetypeId } from '../domain/randomArchetypes';

export interface SideConfig {
  kind: 'human' | 'engine';
  engineId?: string;
  personality?: string;
  /** Métadonnées complètes si une personnalité officielle est sélectionnée */
  personalityMeta?: OfficialPersonalityMeta;
  /** Vrai en mode Adversaire Mystère jusqu'à la fin de la partie */
  mysteryHidden?: boolean;
  /** Personnalité éphémère (mode aléatoire), envoyée en ligne au moteur */
  personalityText?: string;
  /** Chemin d'opening book (.bin) ou '__random__' pour tirer dans le dossier global */
  bookPath?: string;
  displayName?: string;
  /** Force imposée (UCI_LimitStrength + UCI_Elo) */
  elo?: number;
  /** Force cible best-effort (mode compétition) */
  targetElo?: number;
  /** Niveau Stockfish (Skill Level 0–20) */
  skillLevel?: number;
}

export interface RandomSetup {
  opp: RandomOpponent | null;
  elo: number;
  side: 'w' | 'b' | 'r';
  /** 'any' = style tiré au hasard */
  archetype: ArchetypeId | 'any';
  /** une partie a été lancée contre `opp` (la personnalité est révélée à la fin) */
  played: boolean;
}
export interface GameSettings {
  white: SideConfig;
  black: SideConfig;
  /** minutes ; 0 = pas de pendule (temps par coup fixe) */
  baseMin: number;
  incSec: number;
  moveTimeMs: number;
}
export interface LogLine { role: EngineRole; direction: 'in' | 'out'; line: string }
export interface AnalysisLine extends UciInfoLine { fen: string; turn: 'w' | 'b' }
export interface AdvisorHint { fen: string; turn: 'w' | 'b'; move: string; score?: UciScore; pv?: string[] }

export type Phase = 'idle' | 'starting' | 'running' | 'paused' | 'over';

export interface PendingCandidateMove {
  uci: string;
  from: string;
  to: string;
  fenAfter: string;
  turnAfter: 'w' | 'b';
  inCheckAfter: boolean;
}

export const DEFAULT_SETTINGS: GameSettings = {
  white: { kind: 'human' }, black: { kind: 'human' }, baseMin: 5, incSec: 3, moveTimeMs: 1000,
};

const MAX_LOG = 400;
const MAX_PREEVAL_CACHE = 24;
const MOVE_CHECK_TIMEOUT_MS = 5000;

type AdvisorRequest =
  | { kind: 'hint'; fen: string; turn: 'w' | 'b'; score?: UciScore; pv?: string[] }
  | { kind: 'pre-eval'; fen: string; turn: 'w' | 'b'; score?: UciScore; pv?: string[] }
  | {
      kind: 'check-before';
      uci: string;
      san: string;
      fenBefore: string;
      fenAfter: string;
      startFen: string;
      movesBefore: string[];
      mover: 'w' | 'b';
      score?: UciScore;
      pv?: string[];
    }
  | {
      kind: 'check-after';
      uci: string;
      san: string;
      fenBefore: string;
      fenAfter: string;
      mover: 'w' | 'b';
      before: EvalSnapshot;
      score?: UciScore;
      pv?: string[];
    };

export function useChessApp(analysisGameOverride?: GameState | null, suppressMoveCheck = false) {
  const [engines, setEngines] = useState<EngineConfig[]>([]);
  const [officialPersonalities, setOfficialPersonalities] = useState<OfficialPersonalityMeta[]>([]);
  const [booksConfig, setBooksConfig] = useState<OpeningBooksConfig>({ dir: null, books: [] });
  const [undoUsed, setUndoUsed] = useState(false);
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);
  const [game, setGameState] = useState<GameState>(newGame());
  const [phase, setPhase] = useState<Phase>('idle');
  const [forcedResult, setForcedResult] = useState<GameStatus | null>(null);
  const [clock, setClock] = useState<ClockState>(initClock({ baseMs: 0, incrementMs: 0 }));
  const [activeClockCfg, setActiveClockCfg] = useState<ClockConfig>(() => ({ baseMs: DEFAULT_SETTINGS.baseMin * 60_000, incrementMs: DEFAULT_SETTINGS.incSec * 1000 }));
  const [now, setNow] = useState(() => Date.now());
  const [thinking, setThinking] = useState<EngineRole | null>(null);
  const [ready, setReady] = useState<ReadonlySet<EngineRole>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [log, setLog] = useState<LogLine[]>([]);
  const [lines, setLines] = useState<Record<number, AnalysisLine>>({});
  const [analysisOn, setAnalysisOn] = useState(false);
  const [analyzerEngineId, setAnalyzerEngineId] = useState<string | null>(null);
  const [multipv, setMultipv] = useState(3);
  const [showArrows, setShowArrowsState] = useState<boolean>(() => loadGameArrowsEnabled());
  const setShowArrows = useCallback((enabled: boolean) => {
    saveGameArrowsEnabled(enabled);
    setShowArrowsState(enabled);
  }, []);
  const [engineScore, setEngineScore] = useState<{ score: UciScore; turn: 'w' | 'b' } | null>(null);
  const [orientation, setOrientation] = useState<'w' | 'b'>('w');
  const [random, setRandom] = useState<RandomSetup>({ opp: null, elo: 1600, side: 'r', archetype: 'any', played: false });
  const [advisorEngineId, setAdvisorEngineId] = useState<string | null>(null);
  const [advisorAuto, setAdvisorAuto] = useState(false);
  const [advisorLoading, setAdvisorLoading] = useState(false);
  const [advisorHint, setAdvisorHint] = useState<AdvisorHint | null>(null);
  const [moveCheckEnabled, setMoveCheckEnabledState] = useState<boolean>(loadMoveCheckEnabled);
  const [moveChecking, setMoveChecking] = useState(false);
  const [pendingMoveWarning, setPendingMoveWarning] = useState<MoveWarning | null>(null);
  const [pendingMove, setPendingMove] = useState<PendingCandidateMove | null>(null);

  const gameRef = useRef(game); gameRef.current = game;
  const analyzedGame = analysisGameOverride ?? game;
  const analyzedGameRef = useRef(analyzedGame); analyzedGameRef.current = analyzedGame;
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const settingsRef = useRef(settings); settingsRef.current = settings;
  const clockRef = useRef(clock); clockRef.current = clock;
  const activeClockCfgRef = useRef(activeClockCfg); activeClockCfgRef.current = activeClockCfg;
  const thinkingRef = useRef<EngineRole | null>(null);
  const readyRef = useRef(ready); readyRef.current = ready;
  const analyzerStartedIdRef = useRef<string | null>(null);
  const advisorStartedIdRef = useRef<string | null>(null);
  const advisorPendingGoRef = useRef<{ fen: string; moves: string[]; movetime: number } | null>(null);
  const advisorReqRef = useRef<AdvisorRequest | null>(null);
  const advisorEngineIdRef = useRef(advisorEngineId); advisorEngineIdRef.current = advisorEngineId;
  const advisorAutoRef = useRef(advisorAuto); advisorAutoRef.current = advisorAuto;
  const moveCheckEnabledRef = useRef(moveCheckEnabled); moveCheckEnabledRef.current = moveCheckEnabled;
  const suppressMoveCheckRef = useRef(suppressMoveCheck); suppressMoveCheckRef.current = suppressMoveCheck;
  const moveCheckingRef = useRef(moveChecking); moveCheckingRef.current = moveChecking;
  const pendingMoveWarningRef = useRef(pendingMoveWarning); pendingMoveWarningRef.current = pendingMoveWarning;
  const preEvalCacheRef = useRef<Map<string, EvalSnapshot>>(new Map());
  const checkTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const booksConfigRef = useRef(booksConfig); booksConfigRef.current = booksConfig;
  const ws = useMemo(() => new WsClient(), []);

  const cachePreEval = useCallback((snap: EvalSnapshot) => {
    const map = preEvalCacheRef.current;
    map.set(snap.fen, snap);
    if (map.size > MAX_PREEVAL_CACHE) {
      const oldest = Array.from(map)[0]?.[0];
      if (oldest !== undefined) map.delete(oldest);
    }
  }, []);

  const clearMoveCheckPending = useCallback(() => {
    if (checkTimeoutRef.current !== null) {
      clearTimeout(checkTimeoutRef.current);
      checkTimeoutRef.current = null;
    }
    const cur = advisorReqRef.current;
    if (cur && (cur.kind === 'check-before' || cur.kind === 'check-after')) {
      advisorReqRef.current = null;
    }
    setMoveChecking(false);
    setPendingMoveWarning(null);
    setPendingMove(null);
  }, []);

  const dispatchAdvisorGo = useCallback((eid: string, fen: string, moves: string[], movetime: number) => {
    if (advisorStartedIdRef.current !== eid || !readyRef.current.has('advisor')) {
      advisorStartedIdRef.current = eid;
      advisorPendingGoRef.current = { fen, moves, movetime };
      ws.send({ type: 'engine.start', role: 'advisor', engineId: eid, options: {} });
    } else {
      ws.send({ type: 'engine.halt', role: 'advisor' });
      ws.send({ type: 'engine.go', role: 'advisor', fen, moves, go: { movetime } });
    }
  }, [ws]);

  const setMoveCheckEnabled = useCallback((enabled: boolean) => {
    saveMoveCheckEnabled(enabled);
    setMoveCheckEnabledState(enabled);
    if (!enabled) {
      clearMoveCheckPending();
      preEvalCacheRef.current.clear();
      // Si l'option est décochée et que le conseil n'en a pas besoin, couper le moteur d'arrière-plan
      if (!advisorAutoRef.current && advisorReqRef.current?.kind !== 'hint') {
        advisorReqRef.current = null;
        advisorPendingGoRef.current = null;
        advisorStartedIdRef.current = null;
        ws.send({ type: 'engine.stop', role: 'advisor' });
      }
    }
  }, [clearMoveCheckPending, ws]);

  const setGame = useCallback((g: GameState) => { gameRef.current = g; setGameState(g); }, []);
  const clockCfg = (s: GameSettings): ClockConfig => ({ baseMs: s.baseMin * 60_000, incrementMs: s.incSec * 1000 });
  const usesClock = phase === 'idle' ? settings.baseMin > 0 : activeClockCfg.baseMs > 0;

  const refreshEngines = useCallback(async () => {
    try {
      const [list, officials] = await Promise.all([
        api.listEngines(),
        api.listOfficialPersonalities().catch(() => null),
      ]);
      setEngines(list);
      if (officials) setOfficialPersonalities(officials);
      setAdvisorEngineId((cur) => {
        if (cur && list.some((e) => e.id === cur)) return cur;
        const sf = list.find((e) => e.dialect === 'stockfish' || /stockfish/i.test(e.name) || /stockfish/i.test(e.binaryPath));
        return sf?.id ?? list[0]?.id ?? null;
      });
      setAnalyzerEngineId((cur) => {
        if (cur && list.some((e) => e.id === cur)) return cur;
        const sf = list.find((e) => e.dialect === 'stockfish' || /stockfish/i.test(e.name) || /stockfish/i.test(e.binaryPath));
        return sf?.id ?? list[0]?.id ?? null;
      });
    } catch (e) { setError(e instanceof Error ? e.message : 'Erreur'); }
  }, []);

  const refreshBooks = useCallback(async () => {
    try {
      const cfg = await api.getOpeningBooks();
      setBooksConfig(cfg);
    } catch (e) { setError(e instanceof Error ? e.message : 'Erreur'); }
  }, []);

  const updateBooksDir = useCallback(async (dir: string | null): Promise<OpeningBooksConfig> => {
    const cfg = await api.setOpeningBooksDir(dir);
    setBooksConfig(cfg);
    return cfg;
  }, []);
  const commitMove = useCallback((uci: string): boolean => {
    const g = gameRef.current;
    const next = playUci(g, uci);
    if (!next) return false;
    const mover = turnAt(g);
    setPendingMove(null);
    setGame(next);
    if (phaseRef.current === 'running' && usesClockRef.current) {
      setClock((c) => press(c, mover, activeClockCfgRef.current, Date.now()));
    }
    return true;
  }, [setGame]);
  const usesClockRef = useRef(usesClock); usesClockRef.current = usesClock;

  const endGame = useCallback((status: GameStatus) => {
    clearMoveCheckPending();
    setForcedResult(status);
    setPhase('over');
    setClock((c) => pause(c, Date.now()));
    if (thinkingRef.current) { ws.send({ type: 'engine.halt', role: thinkingRef.current }); thinkingRef.current = null; setThinking(null); }
  }, [ws, clearMoveCheckPending]);

  // ---- WebSocket ----
  useEffect(() => {
    ws.connect();
    void Promise.allSettled([api.detectStockfish(), api.detectLc0()]).finally(() => { void refreshEngines(); });
    void api.listOfficialPersonalities().then(setOfficialPersonalities).catch(() => setOfficialPersonalities([]));
    void refreshBooks();
    const offDisconnect = ws.onDisconnect(() => {
      advisorStartedIdRef.current = null;
      advisorPendingGoRef.current = null;
      analyzerStartedIdRef.current = null;
      readyRef.current = new Set();
      setReady(new Set());
      setAdvisorLoading(false);
    });
    const off = ws.subscribe((m: ServerMessage) => {
      switch (m.type) {
        case 'engine.ready':
          if (m.role === 'advisor' && advisorPendingGoRef.current) {
            const pending = advisorPendingGoRef.current;
            advisorPendingGoRef.current = null;
            ws.send({ type: 'engine.go', role: 'advisor', fen: pending.fen, moves: pending.moves, go: { movetime: pending.movetime } });
          }
          setReady((r) => new Set(r).add(m.role));
          break;
        case 'engine.exit':
          if (m.role === 'analyzer') analyzerStartedIdRef.current = null;
          if (m.role === 'advisor') {
            const req = advisorReqRef.current;
            advisorStartedIdRef.current = null;
            advisorPendingGoRef.current = null;
            advisorReqRef.current = null;
            setAdvisorLoading(false);
            if (req && (req.kind === 'check-before' || req.kind === 'check-after')) {
              clearMoveCheckPending();
              if (fenAt(gameRef.current) === req.fenBefore) commitMove(req.uci);
            }
          }
          setReady((r) => { const n = new Set(r); n.delete(m.role); return n; });
          break;
        case 'engine.error':
          if (m.role === 'analyzer') analyzerStartedIdRef.current = null;
          if (m.role === 'advisor') {
            const req = advisorReqRef.current;
            advisorStartedIdRef.current = null;
            advisorPendingGoRef.current = null;
            advisorReqRef.current = null;
            setAdvisorLoading(false);
            if (req && (req.kind === 'check-before' || req.kind === 'check-after')) {
              clearMoveCheckPending();
              if (fenAt(gameRef.current) === req.fenBefore) commitMove(req.uci);
            }
          }
          {
            const nextReady = new Set(readyRef.current);
            nextReady.delete(m.role);
            readyRef.current = nextReady;
            setReady(nextReady);
          }
          setError(`${m.role}: ${m.message}`);
          break;
        case 'engine.log':
          setLog((l) => (l.length >= MAX_LOG ? l.slice(-MAX_LOG + 1) : l).concat({ role: m.role, direction: m.direction, line: m.line }));
          break;
        case 'engine.info': {
          const g = analyzedGameRef.current;
          if (m.role === 'analyzer') {
            const mpv = m.info.multipv ?? 1;
            setLines((prev) => ({ ...prev, [mpv]: { ...m.info, fen: fenAt(g), turn: turnAt(g) } }));
          } else if (m.role === 'advisor') {
            if ((m.info.multipv ?? 1) === 1 && advisorReqRef.current) {
              if (m.info.score) advisorReqRef.current.score = m.info.score;
              if (m.info.pv) advisorReqRef.current.pv = m.info.pv;
            }
          } else if (m.info.score) {
            setEngineScore({ score: m.info.score, turn: m.role === 'white' ? 'w' : 'b' });
          }
          break;
        }
        case 'engine.bestmove': {
          if (m.role === 'advisor') {
            const req = advisorReqRef.current;
            advisorReqRef.current = null;
            if (!req) { setAdvisorLoading(false); break; }
            if (req.kind === 'hint') {
              setAdvisorLoading(false);
              if (m.move && m.move !== '0000') {
                setAdvisorHint({
                  fen: req.fen,
                  turn: req.turn,
                  move: m.move,
                  ...(req.score ? { score: req.score } : {}),
                  ...(req.pv ? { pv: req.pv } : { pv: [m.move] }),
                });
                if (req.score) cachePreEval({ fen: req.fen, turn: req.turn, score: req.score, bestMove: m.move });
              }
            } else if (req.kind === 'pre-eval') {
              if (req.score && m.move && m.move !== '0000') {
                cachePreEval({ fen: req.fen, turn: req.turn, score: req.score, bestMove: m.move });
              }
            } else if (req.kind === 'check-before') {
              if (fenAt(gameRef.current) !== req.fenBefore) {
                clearMoveCheckPending();
                break;
              }
              if (!req.score) {
                clearMoveCheckPending();
                commitMove(req.uci);
                break;
              }
              const beforeSnap: EvalSnapshot = {
                fen: req.fenBefore,
                turn: req.mover,
                score: req.score,
                ...(m.move && m.move !== '0000' ? { bestMove: m.move } : {}),
              };
              cachePreEval(beforeSnap);
              if (beforeSnap.bestMove === req.uci) {
                clearMoveCheckPending();
                commitMove(req.uci);
                break;
              }
              advisorReqRef.current = {
                kind: 'check-after',
                uci: req.uci,
                san: req.san,
                fenBefore: req.fenBefore,
                fenAfter: req.fenAfter,
                mover: req.mover,
                before: beforeSnap,
              };
              ws.send({
                type: 'engine.go',
                role: 'advisor',
                fen: req.startFen,
                moves: req.movesBefore.concat(req.uci),
                go: { movetime: 400 },
              });
            } else if (req.kind === 'check-after') {
              if (checkTimeoutRef.current !== null) {
                clearTimeout(checkTimeoutRef.current);
                checkTimeoutRef.current = null;
              }
              setMoveChecking(false);
              if (fenAt(gameRef.current) !== req.fenBefore) break;
              if (!req.score) { commitMove(req.uci); break; }
              const afterSnap: EvalSnapshot = {
                fen: req.fenAfter,
                turn: req.mover === 'w' ? 'b' : 'w',
                score: req.score,
                ...(m.move && m.move !== '0000' ? { bestMove: m.move } : {}),
              };
              const bestMoveSan = req.before.bestMove
                ? (pvToSan(req.fenBefore, [req.before.bestMove], 1)[0] ?? req.before.bestMove)
                : undefined;
              const warning = evaluateCandidateMove({
                uci: req.uci,
                san: req.san,
                mover: req.mover,
                before: req.before,
                after: afterSnap,
                ...(bestMoveSan ? { bestMoveSan } : {}),
              });
              if (warning) setPendingMoveWarning(warning);
              else commitMove(req.uci);
            }
            break;
          }
          if (m.role === 'analyzer' || thinkingRef.current !== m.role) break;
          thinkingRef.current = null;
          setThinking(null);
          if (!commitMove(m.move)) { setError(`Coup illégal du moteur : ${m.move}`); setPhase('paused'); }
          break;
        }
      }
    });
    return () => {
      if (checkTimeoutRef.current !== null) clearTimeout(checkTimeoutRef.current);
      off();
      offDisconnect();
      ws.close();
    };
  }, [ws, refreshEngines, refreshBooks, commitMove, cachePreEval, clearMoveCheckPending]);

  // ---- tick horloge ----
  useEffect(() => {
    if (phase !== 'running' || !usesClock) return;
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (moveCheckingRef.current || pendingMoveWarningRef.current !== null) return;
      const f = flagged(clockRef.current, t);
      if (f) {
        const winner: 'w' | 'b' = f === 'w' ? 'b' : 'w';
        if (hasOnlyKing(fenAt(gameRef.current), winner)) {
          endGame({ result: '1/2-1/2', reason: 'insufficient', inCheck: false });
        } else {
          endGame({ result: f === 'w' ? '0-1' : '1-0', reason: 'timeout', inCheck: false });
        }
      }
    }, 100);
    return () => clearInterval(id);
  }, [phase, usesClock, endGame]);

  // ---- fin de partie par règles ----
  const liveStatus = useMemo(() => statusAt(game, game.moves.length), [game]);
  useEffect(() => {
    if ((phase === 'running' || phase === 'paused') && liveStatus.result !== '*') endGame(liveStatus);
  }, [liveStatus, phase, endGame]);

  // ---- démarrage : attendre que les moteurs requis soient prêts ----
  const neededRoles = useCallback((s: GameSettings): EngineRole[] => {
    const r: EngineRole[] = [];
    if (s.white.kind === 'engine') r.push('white');
    if (s.black.kind === 'engine') r.push('black');
    return r;
  }, []);

  useEffect(() => {
    if (phase !== 'starting') return;
    if (neededRoles(settings).every((r) => ready.has(r))) {
      setPhase('running');
      if (usesClock) setClock((c) => clockStart(c, turnAt(gameRef.current), Date.now()));
    }
  }, [phase, ready, settings, neededRoles, usesClock]);

  // ---- demander le coup au moteur dont c'est le tour ----
  useEffect(() => {
    if (phase !== 'running' || thinkingRef.current || !isAtLive(game) || liveStatus.result !== '*') return;
    const turn = turnAt(game);
    const role: EngineRole = turn === 'w' ? 'white' : 'black';
    const side = turn === 'w' ? settings.white : settings.black;
    if (side.kind !== 'engine' || !ready.has(role)) return;
    thinkingRef.current = role;
    setThinking(role);
    const t = Date.now();
    const go = usesClock
      ? {
          wtime: Math.round(remaining(clockRef.current, 'w', t)), btime: Math.round(remaining(clockRef.current, 'b', t)),
          winc: activeClockCfg.incrementMs, binc: activeClockCfg.incrementMs,
        }
      : { movetime: settings.moveTimeMs };
    ws.send({ type: 'engine.go', role, fen: game.startFen, moves: uciMoves(game), go });
  }, [phase, game, ready, settings, usesClock, activeClockCfg, liveStatus, ws]);

  // ---- analyse continue ----
  const analyzedFen = fenAt(analyzedGame);
  const analyzedMovesKey = analyzedGame.moves.slice(0, analyzedGame.ply).map((m) => m.uci).join(' ');
  const isAnalyzerReady = ready.has('analyzer');

  useEffect(() => {
    if (!analysisOn) {
      ws.send({ type: 'analysis.stop' });
      return;
    }
    if (!analyzerEngineId) return;
    if (analyzerStartedIdRef.current !== analyzerEngineId) {
      analyzerStartedIdRef.current = analyzerEngineId;
      setLines({});
      setReady((r) => {
        if (!r.has('analyzer')) return r;
        const n = new Set(r);
        n.delete('analyzer');
        return n;
      });
      ws.send({ type: 'engine.start', role: 'analyzer', engineId: analyzerEngineId, options: {} });
    }
  }, [analysisOn, analyzerEngineId, ws]);

  useEffect(() => {
    if (!analysisOn || !analyzerEngineId || !isAnalyzerReady) return;
    setLines({});
    ws.send({ type: 'analysis.start', fen: analyzedGame.startFen, moves: uciMoves(analyzedGame), multipv });
  }, [analysisOn, analyzerEngineId, isAnalyzerReady, analyzedFen, analyzedMovesKey, analyzedGame.startFen, multipv, ws]);

  // ---- actions ----
  const startGame = useCallback((overrideSettings?: GameSettings) => {
    clearMoveCheckPending();
    const s = overrideSettings ?? settingsRef.current;
    if (overrideSettings) {
      settingsRef.current = overrideSettings;
      setSettings(overrideSettings);
    }
    setError(null);
    for (const role of ['white', 'black'] as const) ws.send({ type: 'engine.stop', role });
    setReady((r) => { const n = new Set(r); n.delete('white'); n.delete('black'); return n; });
    thinkingRef.current = null; setThinking(null);
    setGame(newGame());
    setUndoUsed(false);
    setForcedResult(null);
    setEngineScore(null);
    const cfg = clockCfg(s);
    activeClockCfgRef.current = cfg;
    setActiveClockCfg(cfg);
    setClock(initClock(cfg));
    for (const [role, side] of [['white', s.white], ['black', s.black]] as const) {
      if (side.kind === 'engine' && side.engineId) {
        const options: Record<string, string> = {};
        const isLc0Side = side.personalityMeta?.dialect === 'lc0'
          || engines.find((e) => e.id === side.engineId)?.dialect === 'lc0';
        const lockedElo = side.personalityMeta ? side.personalityMeta.elo : side.elo;
        if (lockedElo !== undefined && !isLc0Side && !side.personalityMeta?.unboundedStrength) {
          options.UCI_LimitStrength = 'true';
          options.UCI_Elo = String(lockedElo);
        }
        if (side.skillLevel !== undefined && !isLc0Side) options['Skill Level'] = String(side.skillLevel);
        const availableBooks = booksConfigRef.current.books;
        const resolvedBook = side.bookPath === '__random__'
          ? availableBooks[Math.floor(Math.random() * availableBooks.length)]?.path
          : side.bookPath;
        const targetElo = side.personalityMeta ? side.personalityMeta.elo : side.targetElo;
        ws.send({
          type: 'engine.start', role, engineId: side.engineId,
          options,
          ...(side.personality ? { personality: side.personality } : {}),
          ...(side.personalityText ? { personalityText: side.personalityText } : {}),
          ...(targetElo !== undefined ? { targetElo } : {}),
          ...(resolvedBook ? { bookPath: resolvedBook } : {}),
        });
      }
    }
    setPhase('starting');
  }, [ws, setGame, clearMoveCheckPending, engines]);

  /** Mode aléatoire : tire un adversaire (nom, moteur Rodent, personnalité, livre d'ouvertures) sans le lancer. */
  const drawRandom = useCallback(() => {
    const seed = Math.floor(Math.random() * 2 ** 32);
    const opp = generateOpponent(seed, engines, random.archetype, booksConfig.books);
    if (!opp) { setError(random.archetype === 'any'
      ? 'Aucun moteur Rodent IV/V configuré : ajoutez-en un (⚙ Moteurs) et cliquez « Tester ».'
      : "Ce style n'est pas disponible pour vos moteurs (le style Simplificateur n'existe que pour Rodent IV)."); return; }
    setRandom((r) => ({ ...r, opp, played: false }));
  }, [engines, random.archetype, booksConfig.books]);

  /** Lance une partie Humain contre l'adversaire tiré (force réglée, personnalité envoyée en ligne). */
  const startRandomGame = useCallback(() => {
    const { opp, elo, side } = random;
    if (!opp) return;
    const human: 'w' | 'b' = side === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : side;
    const engineSide: SideConfig = { kind: 'engine', engineId: opp.engineId, personalityText: opp.text, displayName: opp.name, elo };
    const next: GameSettings = {
      ...settingsRef.current,
      white: human === 'w' ? { kind: 'human' } : engineSide,
      black: human === 'w' ? engineSide : { kind: 'human' },
    };
    settingsRef.current = next;
    setSettings(next);
    setOrientation(human);
    setRandom((r) => ({ ...r, played: true }));
    startGame();
  }, [random, startGame]);

  const pauseGame = useCallback((): boolean => {
    if (phaseRef.current !== 'running') return false;
    if (thinkingRef.current) { ws.send({ type: 'engine.halt', role: thinkingRef.current }); thinkingRef.current = null; setThinking(null); }
    setClock((c) => pause(c, Date.now()));
    setPhase('paused');
    return true;
  }, [ws]);

  const resumeGame = useCallback((): void => {
    if (phaseRef.current !== 'paused') return;
    if (usesClockRef.current) setClock((c) => clockStart(c, turnAt(gameRef.current), Date.now()));
    setPhase('running');
  }, []);

  const togglePause = useCallback(() => {
    if (phaseRef.current === 'running') {
      pauseGame();
    } else if (phaseRef.current === 'paused') {
      resumeGame();
    }
  }, [pauseGame, resumeGame]);

  const stopGame = useCallback(() => {
    clearMoveCheckPending();
    for (const role of ['white', 'black'] as const) ws.send({ type: 'engine.stop', role });
    thinkingRef.current = null; setThinking(null);
    setClock((c) => pause(c, Date.now()));
    setPhase('idle');
  }, [ws, clearMoveCheckPending]);

  const resign = useCallback((side: 'w' | 'b') => {
    clearMoveCheckPending();
    endGame({ result: side === 'w' ? '0-1' : '1-0', reason: 'resign', inCheck: false });
  }, [endGame, clearMoveCheckPending]);

  const confirmPendingMove = useCallback(() => {
    const w = pendingMoveWarningRef.current;
    if (!w) return;
    setPendingMoveWarning(null);
    commitMove(w.uci);
  }, [commitMove]);

  const cancelPendingMove = useCallback(() => {
    setPendingMoveWarning(null);
    setPendingMove(null);
    if (phaseRef.current === 'running' && usesClockRef.current) {
      setClock((c) => clockStart(c, turnAt(gameRef.current), Date.now()));
    }
  }, []);

  const humanMove = useCallback((m: BoardMove) => {
    const g = gameRef.current;
    if (!isAtLive(g) || moveCheckingRef.current || pendingMoveWarningRef.current) return;
    const uci = m.from + m.to + (m.promotion ?? '');
    const eid = advisorEngineIdRef.current;
    if (!moveCheckEnabledRef.current || suppressMoveCheckRef.current || !eid) {
      commitMove(uci);
      return;
    }
    const next = playUci(g, uci);
    if (!next) return;
    // Un coup qui termine la partie (mat/pat/nulle) est joué directement
    if (statusAt(next).result !== '*') {
      commitMove(uci);
      return;
    }
    const fenBefore = fenAt(g);
    const fenAfter = fenAt(next);
    const mover = turnAt(g);
    const san = next.moves[next.moves.length - 1]?.san ?? uci;
    const movesBefore = uciMoves(g);
    const cachedBefore = preEvalCacheRef.current.get(fenBefore) ?? null;

    if (cachedBefore?.bestMove === uci) {
      commitMove(uci);
      return;
    }

    const nextStatus = statusAt(next);
    if (phaseRef.current === 'running' && usesClockRef.current) {
      setClock((c) => pause(c, Date.now()));
    }
    setMoveChecking(true);
    setPendingMove({
      uci,
      from: m.from,
      to: m.to,
      fenAfter,
      turnAfter: turnAt(next),
      inCheckAfter: nextStatus.inCheck,
    });
    if (checkTimeoutRef.current !== null) clearTimeout(checkTimeoutRef.current);
    checkTimeoutRef.current = setTimeout(() => {
      checkTimeoutRef.current = null;
      const cur = advisorReqRef.current;
      if (cur && (cur.kind === 'check-before' || cur.kind === 'check-after')) {
        advisorReqRef.current = null;
        setMoveChecking(false);
        if (fenAt(gameRef.current) === cur.fenBefore) commitMove(cur.uci);
        else setPendingMove(null);
      }
    }, MOVE_CHECK_TIMEOUT_MS);

    if (cachedBefore) {
      advisorReqRef.current = {
        kind: 'check-after',
        uci,
        san,
        fenBefore,
        fenAfter,
        mover,
        before: cachedBefore,
      };
      dispatchAdvisorGo(eid, g.startFen, movesBefore.concat(uci), 400);
    } else {
      advisorReqRef.current = {
        kind: 'check-before',
        uci,
        san,
        fenBefore,
        fenAfter,
        startFen: g.startFen,
        movesBefore,
        mover,
      };
      dispatchAdvisorGo(eid, g.startFen, movesBefore, 350);
    }
  }, [commitMove, dispatchAdvisorGo]);

  const undoMove = useCallback(() => {
    clearMoveCheckPending();
    const g = gameRef.current;
    if (thinkingRef.current) { ws.send({ type: 'engine.halt', role: thinkingRef.current }); thinkingRef.current = null; setThinking(null); }
    const s = settingsRef.current;
    const humanTurnNow = (turnAt(g) === 'w' ? s.white : s.black).kind === 'human';
    const vsEngine = s.white.kind !== s.black.kind;
    const nextGame = undo(g, vsEngine && humanTurnNow);
    setUndoUsed(true);
    setGame(nextGame);
    setForcedResult(null);
    if (phaseRef.current === 'over') {
      setPhase('paused');
    } else if (phaseRef.current === 'running' && usesClockRef.current) {
      const nowMs = Date.now();
      setClock((c) => clockStart(pause(c, nowMs), turnAt(nextGame), nowMs));
    }
  }, [ws, setGame, clearMoveCheckPending]);

  const loadGame = useCallback((g: GameState) => { stopGame(); setUndoUsed(false); setGame(g); setForcedResult(null); setEngineScore(null); setAdvisorHint(null); }, [stopGame, setGame]);

  const clearHint = useCallback(() => {
    advisorPendingGoRef.current = null;
    if (advisorReqRef.current?.kind === 'hint') advisorReqRef.current = null;
    setAdvisorLoading(false);
    setAdvisorHint(null);
  }, []);

  const requestHint = useCallback((engineIdOverride?: string, customGame?: GameState) => {
    const eid = engineIdOverride ?? advisorEngineId;
    if (!eid) return;
    const g = customGame ?? gameRef.current;
    if (statusAt(g).result !== '*') return;
    const fen = fenAt(g);
    const turn = turnAt(g);
    const moves = uciMoves(g);
    advisorReqRef.current = { kind: 'hint', fen, turn };
    setAdvisorHint(null);
    setAdvisorLoading(true);
    dispatchAdvisorGo(eid, g.startFen, moves, 1000);
  }, [advisorEngineId, dispatchAdvisorGo]);

  // Efface le conseil obsolète dès que la position change
  const currentFen = fenAt(game);
  useEffect(() => {
    setAdvisorHint((h) => (h && h.fen === currentFen ? h : null));
  }, [currentFen]);

  // ---- dérivés pour la vue ----
  const viewTurn = turnAt(game);
  const humanSide = useMemo<'w' | 'b' | null>(() => {
    if (!isAtLive(game) || phase === 'over' || phase === 'starting' || moveChecking || pendingMoveWarning !== null) return null;
    if (phase === 'idle') return viewTurn; // plateau libre
    const side = viewTurn === 'w' ? settings.white : settings.black;
    return side.kind === 'human' && phase === 'running' ? viewTurn : null;
  }, [game, phase, viewTurn, settings, moveChecking, pendingMoveWarning]);

  useEffect(() => {
    if (!advisorAuto || !advisorEngineId || humanSide === null || liveStatus.result !== '*') return;
    requestHint();
  }, [advisorAuto, advisorEngineId, humanSide, currentFen, liveStatus.result, requestHint]);

  // Pré-évaluation silencieuse uniquement quand l'option "Es-tu sûr de ton coup ?" est cochée
  useEffect(() => {
    if (
      !moveCheckEnabled || suppressMoveCheck || advisorAuto || !advisorEngineId ||
      humanSide === null || liveStatus.result !== '*' || moveChecking || pendingMoveWarning !== null
    ) return;
    if (preEvalCacheRef.current.has(currentFen) || advisorReqRef.current) return;
    const g = gameRef.current;
    advisorReqRef.current = { kind: 'pre-eval', fen: currentFen, turn: turnAt(g) };
    dispatchAdvisorGo(advisorEngineId, g.startFen, uciMoves(g), 450);
  }, [
    moveCheckEnabled, suppressMoveCheck, advisorAuto, advisorEngineId,
    humanSide, currentFen, liveStatus.result, moveChecking, pendingMoveWarning, dispatchAdvisorGo,
  ]);

  const arrows = useMemo<ArrowSpec[]>(() => {
    if (!showArrows) return [];
    const list: ArrowSpec[] = [];
    if (analysisOn) {
      for (const [k, l] of Object.entries(lines)) {
        const mv = l.pv?.[0];
        if (!mv || l.fen !== analyzedFen) continue;
        list.push({ from: mv.slice(0, 2), to: mv.slice(2, 4), rank: Number(k) - 1 });
      }
    }
    if (advisorHint && advisorHint.fen === currentFen && advisorHint.move.length >= 4) {
      const from = advisorHint.move.slice(0, 2);
      const to = advisorHint.move.slice(2, 4);
      if (!list.some((a) => a.from === from && a.to === to)) {
        list.push({ from, to, rank: 0 });
      }
    }
    return list;
  }, [analysisOn, showArrows, lines, analyzedFen, advisorHint, currentFen]);

  const evalView = useMemo(() => {
    const l = lines[1];
    if (analysisOn && l?.score && l.fen === fenAt(game)) return { score: l.score, turn: l.turn };
    return engineScore;
  }, [analysisOn, lines, game, engineScore]);

  return {
    ws, engines, officialPersonalities, refreshEngines, booksConfig, refreshBooks, updateBooksDir, settings, setSettings, game, setGame, phase, forcedResult, undoUsed, clock, now, thinking,
    random, setRandom,
    error, setError, log, lines, analysisOn, setAnalysisOn, analyzerEngineId, setAnalyzerEngineId, multipv, setMultipv,
    showArrows, setShowArrows, orientation, setOrientation, humanSide, arrows, evalView, liveStatus,
    advisorEngineId, setAdvisorEngineId, advisorAuto, setAdvisorAuto, advisorLoading, advisorHint,
    moveCheckEnabled, setMoveCheckEnabled, moveChecking, pendingMoveWarning, pendingMove,
    status: forcedResult ?? statusAt(game), usesClock,
    actions: {
      startGame, drawRandom, startRandomGame, pauseGame, resumeGame, togglePause, stopGame, resign, humanMove, undoMove, loadGame,
      confirmPendingMove, cancelPendingMove,
      requestHint, clearHint,
      gotoPly: (p: number) => { clearMoveCheckPending(); setGame(gotoPly(gameRef.current, p)); },
    },
    helpers: {
      legalTargets: (f: string) => legalTargets(game, f),
      needsPromotion: (f: string, t: string) => needsPromotion(game, f, t),
    },
  };
}
