import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { EngineConfig, EngineRole, OpeningBooksConfig, ServerMessage, UciInfoLine, UciScore } from '@rcg/shared';
import { WsClient, api } from '../services/apiClient';
import {
  fenAt, isAtLive, newGame, playUci, statusAt, turnAt, uciMoves, undo, gotoPly, legalTargets, needsPromotion,
  type GameState, type GameStatus,
} from '../domain/chessGame';
import { flagged, initClock, pause, press, remaining, start as clockStart, type ClockConfig, type ClockState } from '../domain/clockController';
import type { ArrowSpec, BoardMove } from '../components/board/boardTypes';
import { generateOpponent, type RandomOpponent } from '../domain/randomPersonality';
import type { ArchetypeId } from '../domain/randomArchetypes';

export interface SideConfig {
  kind: 'human' | 'engine';
  engineId?: string;
  personality?: string;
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

export const DEFAULT_SETTINGS: GameSettings = {
  white: { kind: 'human' }, black: { kind: 'human' }, baseMin: 5, incSec: 3, moveTimeMs: 1000,
};

const MAX_LOG = 400;

export function useChessApp() {
  const [engines, setEngines] = useState<EngineConfig[]>([]);
  const [booksConfig, setBooksConfig] = useState<OpeningBooksConfig>({ dir: null, books: [] });
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);
  const [game, setGameState] = useState<GameState>(newGame());
  const [phase, setPhase] = useState<Phase>('idle');
  const [forcedResult, setForcedResult] = useState<GameStatus | null>(null);
  const [clock, setClock] = useState<ClockState>(initClock({ baseMs: 0, incrementMs: 0 }));
  const [now, setNow] = useState(() => Date.now());
  const [thinking, setThinking] = useState<EngineRole | null>(null);
  const [ready, setReady] = useState<ReadonlySet<EngineRole>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [log, setLog] = useState<LogLine[]>([]);
  const [lines, setLines] = useState<Record<number, AnalysisLine>>({});
  const [analysisOn, setAnalysisOn] = useState(false);
  const [analyzerEngineId, setAnalyzerEngineId] = useState<string | null>(null);
  const [multipv, setMultipv] = useState(3);
  const [showArrows, setShowArrows] = useState(true);
  const [engineScore, setEngineScore] = useState<{ score: UciScore; turn: 'w' | 'b' } | null>(null);
  const [orientation, setOrientation] = useState<'w' | 'b'>('w');
  const [random, setRandom] = useState<RandomSetup>({ opp: null, elo: 1600, side: 'r', archetype: 'any', played: false });
  const [advisorEngineId, setAdvisorEngineId] = useState<string | null>(null);
  const [advisorAuto, setAdvisorAuto] = useState(false);
  const [advisorLoading, setAdvisorLoading] = useState(false);
  const [advisorHint, setAdvisorHint] = useState<AdvisorHint | null>(null);

  const gameRef = useRef(game); gameRef.current = game;
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const settingsRef = useRef(settings); settingsRef.current = settings;
  const clockRef = useRef(clock); clockRef.current = clock;
  const thinkingRef = useRef<EngineRole | null>(null);
  const analyzerReady = useRef(false);
  const advisorStartedIdRef = useRef<string | null>(null);
  const advisorPendingGoRef = useRef<{ fen: string; moves: string[] } | null>(null);
  const advisorReqRef = useRef<{ fen: string; turn: 'w' | 'b'; score?: UciScore; pv?: string[] } | null>(null);
  const booksConfigRef = useRef(booksConfig); booksConfigRef.current = booksConfig;
  const ws = useMemo(() => new WsClient(), []);

  const setGame = useCallback((g: GameState) => { gameRef.current = g; setGameState(g); }, []);
  const clockCfg = (s: GameSettings): ClockConfig => ({ baseMs: s.baseMin * 60_000, incrementMs: s.incSec * 1000 });
  const usesClock = settings.baseMin > 0;

  const refreshEngines = useCallback(async () => {
    try {
      const list = await api.listEngines();
      setEngines(list);
      setAdvisorEngineId((cur) => {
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
    setGame(next);
    if (phaseRef.current === 'running' && usesClockRef.current) {
      setClock((c) => press(c, mover, clockCfg(settingsRef.current), Date.now()));
    }
    return true;
  }, [setGame]);
  const usesClockRef = useRef(usesClock); usesClockRef.current = usesClock;

  const endGame = useCallback((status: GameStatus) => {
    setForcedResult(status);
    setPhase('over');
    setClock((c) => pause(c, Date.now()));
    if (thinkingRef.current) { ws.send({ type: 'engine.halt', role: thinkingRef.current }); thinkingRef.current = null; setThinking(null); }
  }, [ws]);

  // ---- WebSocket ----
  useEffect(() => {
    ws.connect();
    void api.detectStockfish().catch(() => ({ found: false })).finally(() => { void refreshEngines(); });
    void refreshBooks();
    const off = ws.subscribe((m: ServerMessage) => {
      switch (m.type) {
        case 'engine.ready':
          if (m.role === 'analyzer') analyzerReady.current = true;
          if (m.role === 'advisor' && advisorPendingGoRef.current) {
            const pending = advisorPendingGoRef.current;
            advisorPendingGoRef.current = null;
            ws.send({ type: 'engine.go', role: 'advisor', fen: pending.fen, moves: pending.moves, go: { movetime: 1000 } });
          }
          setReady((r) => new Set(r).add(m.role));
          break;
        case 'engine.exit':
          if (m.role === 'analyzer') analyzerReady.current = false;
          if (m.role === 'advisor') { advisorStartedIdRef.current = null; advisorPendingGoRef.current = null; setAdvisorLoading(false); }
          setReady((r) => { const n = new Set(r); n.delete(m.role); return n; });
          break;
        case 'engine.error':
          if (m.role === 'advisor') { advisorPendingGoRef.current = null; setAdvisorLoading(false); }
          setError(`${m.role}: ${m.message}`);
          break;
        case 'engine.log':
          setLog((l) => (l.length >= MAX_LOG ? l.slice(-MAX_LOG + 1) : l).concat({ role: m.role, direction: m.direction, line: m.line }));
          break;
        case 'engine.info': {
          const g = gameRef.current;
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
            setAdvisorLoading(false);
            const req = advisorReqRef.current;
            if (req && m.move && m.move !== '0000') {
              setAdvisorHint({
                fen: req.fen,
                turn: req.turn,
                move: m.move,
                ...(req.score ? { score: req.score } : {}),
                ...(req.pv ? { pv: req.pv } : { pv: [m.move] }),
              });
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
    return () => { off(); ws.close(); };
  }, [ws, refreshEngines, refreshBooks, commitMove]);

  // ---- tick horloge ----
  useEffect(() => {
    if (phase !== 'running' || !usesClock) return;
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      const f = flagged(clockRef.current, t);
      if (f) endGame({ result: f === 'w' ? '0-1' : '1-0', reason: 'timeout', inCheck: false });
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
          winc: settings.incSec * 1000, binc: settings.incSec * 1000,
        }
      : { movetime: settings.moveTimeMs };
    ws.send({ type: 'engine.go', role, fen: game.startFen, moves: uciMoves(game), go });
  }, [phase, game, ready, settings, usesClock, liveStatus, ws]);

  // ---- analyse continue ----
  useEffect(() => {
    if (!analysisOn || !analyzerEngineId || !ready.has('analyzer')) return;
    setLines({});
    ws.send({ type: 'analysis.start', fen: game.startFen, moves: uciMoves(game), multipv });
  }, [analysisOn, analyzerEngineId, ready, game.ply, game.moves.length, multipv, game.startFen, ws, game]);

  useEffect(() => {
    if (!analysisOn) { ws.send({ type: 'analysis.stop' }); return; }
    if (analyzerEngineId && !ready.has('analyzer')) {
      ws.send({ type: 'engine.start', role: 'analyzer', engineId: analyzerEngineId, options: {} });
    }
  }, [analysisOn, analyzerEngineId, ready, ws]);

  // ---- actions ----
  const startGame = useCallback((overrideSettings?: GameSettings) => {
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
    setForcedResult(null);
    setEngineScore(null);
    setClock(initClock(clockCfg(s)));
    for (const [role, side] of [['white', s.white], ['black', s.black]] as const) {
      if (side.kind === 'engine' && side.engineId) {
        const options: Record<string, string> = {};
        if (side.elo !== undefined) {
          options.UCI_LimitStrength = 'true';
          options.UCI_Elo = String(side.elo);
        }
        if (side.skillLevel !== undefined) options['Skill Level'] = String(side.skillLevel);
        const availableBooks = booksConfigRef.current.books;
        const resolvedBook = side.bookPath === '__random__'
          ? availableBooks[Math.floor(Math.random() * availableBooks.length)]?.path
          : side.bookPath;
        ws.send({
          type: 'engine.start', role, engineId: side.engineId,
          options,
          ...(side.personality ? { personality: side.personality } : {}),
          ...(side.personalityText ? { personalityText: side.personalityText } : {}),
          ...(side.targetElo !== undefined ? { targetElo: side.targetElo } : {}),
          ...(resolvedBook ? { bookPath: resolvedBook } : {}),
        });
      }
    }
    setPhase('starting');
  }, [ws, setGame]);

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

  const togglePause = useCallback(() => {
    if (phaseRef.current === 'running') {
      if (thinkingRef.current) { ws.send({ type: 'engine.halt', role: thinkingRef.current }); thinkingRef.current = null; setThinking(null); }
      setClock((c) => pause(c, Date.now()));
      setPhase('paused');
    } else if (phaseRef.current === 'paused') {
      if (usesClockRef.current) setClock((c) => clockStart(c, turnAt(gameRef.current), Date.now()));
      setPhase('running');
    }
  }, [ws]);

  const stopGame = useCallback(() => {
    for (const role of ['white', 'black'] as const) ws.send({ type: 'engine.stop', role });
    thinkingRef.current = null; setThinking(null);
    setClock((c) => pause(c, Date.now()));
    setPhase('idle');
  }, [ws]);

  const resign = useCallback((side: 'w' | 'b') => endGame({ result: side === 'w' ? '0-1' : '1-0', reason: 'resign', inCheck: false }), [endGame]);

  const humanMove = useCallback((m: BoardMove) => {
    if (!isAtLive(gameRef.current)) return;
    commitMove(m.from + m.to + (m.promotion ?? ''));
  }, [commitMove]);

  const undoMove = useCallback(() => {
    const g = gameRef.current;
    if (thinkingRef.current) { ws.send({ type: 'engine.halt', role: thinkingRef.current }); thinkingRef.current = null; setThinking(null); }
    const s = settingsRef.current;
    const humanTurnNow = (turnAt(g) === 'w' ? s.white : s.black).kind === 'human';
    const vsEngine = s.white.kind !== s.black.kind;
    setGame(undo(g, vsEngine && humanTurnNow));
    setForcedResult(null);
    if (phaseRef.current === 'over') setPhase('paused');
  }, [ws, setGame]);

  const loadGame = useCallback((g: GameState) => { stopGame(); setGame(g); setForcedResult(null); setEngineScore(null); setAdvisorHint(null); }, [stopGame, setGame]);

  const clearHint = useCallback(() => {
    advisorPendingGoRef.current = null;
    advisorReqRef.current = null;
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
    advisorReqRef.current = { fen, turn };
    setAdvisorHint(null);
    setAdvisorLoading(true);
    if (advisorStartedIdRef.current !== eid || !ready.has('advisor')) {
      advisorStartedIdRef.current = eid;
      advisorPendingGoRef.current = { fen: g.startFen, moves };
      ws.send({ type: 'engine.start', role: 'advisor', engineId: eid, options: {} });
    } else {
      ws.send({ type: 'engine.halt', role: 'advisor' });
      ws.send({ type: 'engine.go', role: 'advisor', fen: g.startFen, moves, go: { movetime: 1000 } });
    }
  }, [advisorEngineId, ready, ws]);

  // Efface le conseil obsolète dès que la position change
  const currentFen = fenAt(game);
  useEffect(() => {
    setAdvisorHint((h) => (h && h.fen === currentFen ? h : null));
  }, [currentFen]);

  // ---- dérivés pour la vue ----
  const viewTurn = turnAt(game);
  const humanSide = useMemo<'w' | 'b' | null>(() => {
    if (!isAtLive(game) || phase === 'over' || phase === 'starting') return null;
    if (phase === 'idle') return viewTurn; // plateau libre
    const side = viewTurn === 'w' ? settings.white : settings.black;
    return side.kind === 'human' && phase === 'running' ? viewTurn : null;
  }, [game, phase, viewTurn, settings]);

  useEffect(() => {
    if (!advisorAuto || !advisorEngineId || humanSide === null || liveStatus.result !== '*') return;
    requestHint();
  }, [advisorAuto, advisorEngineId, humanSide, currentFen, liveStatus.result, requestHint]);

  const arrows = useMemo<ArrowSpec[]>(() => {
    const list: ArrowSpec[] = [];
    if (analysisOn && showArrows) {
      for (const [k, l] of Object.entries(lines)) {
        const mv = l.pv?.[0];
        if (!mv || l.fen !== currentFen) continue;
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
  }, [analysisOn, showArrows, lines, currentFen, advisorHint]);

  const evalView = useMemo(() => {
    const l = lines[1];
    if (analysisOn && l?.score && l.fen === fenAt(game)) return { score: l.score, turn: l.turn };
    return engineScore;
  }, [analysisOn, lines, game, engineScore]);

  return {
    engines, refreshEngines, booksConfig, refreshBooks, updateBooksDir, settings, setSettings, game, setGame, phase, forcedResult, clock, now, thinking,
    random, setRandom,
    error, setError, log, lines, analysisOn, setAnalysisOn, analyzerEngineId, setAnalyzerEngineId, multipv, setMultipv,
    showArrows, setShowArrows, orientation, setOrientation, humanSide, arrows, evalView, liveStatus,
    advisorEngineId, setAdvisorEngineId, advisorAuto, setAdvisorAuto, advisorLoading, advisorHint,
    status: forcedResult ?? statusAt(game), usesClock,
    actions: {
      startGame, drawRandom, startRandomGame, togglePause, stopGame, resign, humanMove, undoMove, loadGame,
      requestHint, clearHint,
      gotoPly: (p: number) => setGame(gotoPly(gameRef.current, p)),
    },
    helpers: {
      legalTargets: (f: string) => legalTargets(game, f),
      needsPromotion: (f: string, t: string) => needsPromotion(game, f, t),
    },
  };
}
