import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  EngineConfig,
  HumanCriticalNode,
  HumanOpeningMoveStat,
  HumanOpeningTreeResponse,
  PieceColor,
  ServerMessage,
} from '@rcg/shared';
import type { ArrowSpec, BoardMove, SquareHighlight } from '../components/board/boardTypes';
import {
  START_FEN,
  fenAt,
  gotoPly,
  legalTargets,
  needsPromotion,
  newGame,
  playUci,
  statusAt,
  turnAt,
  type GameState,
} from '../domain/chessGame';
import { buildGameTree, treeToGameState } from '../domain/gameTree';
import {
  TABIYA_CATALOG,
  normalizeFenKey4,
  pickWeightedHumanMove,
  type TabiyaDefinition,
} from '../domain/learn/tabiyaCatalog';
import { WsClient, api } from '../services/apiClient';

export type SparringSubMode = 'tabiya' | 'human-theory';
export type SparringStrength = 1200 | 1500 | 1800 | 2100 | 'max';
export type EloBandPreset = '1200-1600' | '1400-1900' | '1800-2200' | '2200+';

export const ELO_BAND_RANGES: Readonly<
  Record<EloBandPreset, { label: string; minElo: number; maxElo?: number }>
> = {
  '1200-1600': { label: '1200 – 1600 (Club)', minElo: 1200, maxElo: 1600 },
  '1400-1900': { label: '1400 – 1900 (Tournoi)', minElo: 1400, maxElo: 1900 },
  '1800-2200': { label: '1800 – 2200 (Avancé)', minElo: 1800, maxElo: 2200 },
  '2200+': { label: '2200+ (Maîtres)', minElo: 2200 },
};

interface SideSwapState {
  readonly plyBeforeSwap: number;
  readonly originalColor: PieceColor;
  readonly remainingMoves: number;
}

export function useTabiyaSparring(active: boolean, engines: readonly EngineConfig[]) {
  const [subMode, setSubMode] = useState<SparringSubMode>('tabiya');
  const [selectedTabiyaId, setSelectedTabiyaId] = useState<string>(TABIYA_CATALOG[0]!.id);
  const [playerColor, setPlayerColor] = useState<PieceColor>(TABIYA_CATALOG[0]!.defaultSide);
  const [strength, setStrength] = useState<SparringStrength>(1500);
  const [engineId, setEngineId] = useState<string | null>(null);
  const [showStructureHighlights, setShowStructureHighlights] = useState(true);

  const [game, setGame] = useState<GameState>(() => newGame(TABIYA_CATALOG[0]!.fen));
  const [engineThinking, setEngineThinking] = useState(false);
  const [sideSwap, setSideSwap] = useState<SideSwapState | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drawingFromDb, setDrawingFromDb] = useState(false);
  const [dbSourceNote, setDbSourceNote] = useState<string | null>(null);

  // Mode Théorie Humaine .si5
  const [eloBand, setEloBand] = useState<EloBandPreset>('1400-1900');
  const [ecoFilter, setEcoFilter] = useState('');
  const [compilingTree, setCompilingTree] = useState(false);
  const [humanTree, setHumanTree] = useState<HumanOpeningTreeResponse | null>(null);
  const [lastHumanMoveInfo, setLastHumanMoveInfo] = useState<HumanOpeningMoveStat | null>(null);
  const [outOfTheoryMove, setOutOfTheoryMove] = useState<number | null>(null);

  const activeTabiya: TabiyaDefinition = useMemo(
    () => TABIYA_CATALOG.find((t) => t.id === selectedTabiyaId) ?? TABIYA_CATALOG[0]!,
    [selectedTabiyaId],
  );

  useEffect(() => {
    setEngineId((cur) => {
      if (cur && engines.some((e) => e.id === cur)) return cur;
      const sf = engines.find(
        (e) => e.dialect === 'stockfish' || /stockfish/i.test(e.name) || /stockfish/i.test(e.binaryPath),
      );
      return sf?.id ?? engines[0]?.id ?? null;
    });
  }, [engines]);

  const wsRef = useRef<WsClient | null>(null);
  const startedEngineSigRef = useRef<string | null>(null);
  const awaitingMoveRef = useRef(false);
  const gameRef = useRef(game);
  gameRef.current = game;
  const playerColorRef = useRef(playerColor);
  playerColorRef.current = playerColor;
  const subModeRef = useRef(subMode);
  subModeRef.current = subMode;
  const humanTreeRef = useRef(humanTree);
  humanTreeRef.current = humanTree;
  const outOfTheoryRef = useRef(outOfTheoryMove);
  outOfTheoryRef.current = outOfTheoryMove;

  const triggerOpponentTurn = useCallback(
    (targetGame: GameState, activeHumanColor = playerColorRef.current) => {
      if (statusAt(targetGame).result !== '*') return;
      const turn = turnAt(targetGame);
      if (turn === activeHumanColor) return;

      // En mode Théorie Humaine (hors échange de camp), consulte d'abord l'arbre compilé .si5
      const tree = humanTreeRef.current;
      if (subModeRef.current === 'human-theory' && tree) {
        const fen4 = normalizeFenKey4(fenAt(targetGame));
        const node = tree.positions[fen4];
        const picked = pickWeightedHumanMove(node, 2);
        if (picked) {
          const next = playUci(targetGame, picked.uci);
          if (next) {
            setLastHumanMoveInfo(picked);
            setGame(next);
            return;
          }
        }
        if (outOfTheoryRef.current === null) {
          setOutOfTheoryMove(Math.floor(targetGame.ply / 2) + 1);
        }
      }

      const ws = wsRef.current;
      if (!ws || !engineId) return;
      const role: 'white' | 'black' = turn === 'w' ? 'white' : 'black';
      const sig = `${engineId}|${role}|${strength}`;

      setEngineThinking(true);
      awaitingMoveRef.current = true;
      if (startedEngineSigRef.current !== sig) {
        startedEngineSigRef.current = sig;
        ws.send({
          type: 'engine.start',
          role,
          engineId,
          options: {},
          ...(strength !== 'max' ? { targetElo: strength } : {}),
        });
      }
      ws.send({
        type: 'engine.go',
        role,
        fen: targetGame.startFen,
        moves: targetGame.moves.map((m) => m.uci),
        go: { movetime: 650 },
      });
    },
    [engineId, strength],
  );

  useEffect(() => {
    if (!active) return;
    const ws = new WsClient();
    wsRef.current = ws;
    startedEngineSigRef.current = null;
    awaitingMoveRef.current = false;

    const unsub = ws.subscribe((msg: ServerMessage) => {
      if (msg.type === 'engine.bestmove' && (msg.role === 'white' || msg.role === 'black')) {
        if (!awaitingMoveRef.current) return;
        awaitingMoveRef.current = false;
        setEngineThinking(false);
        const next = playUci(gameRef.current, msg.move);
        if (next) setGame(next);
        return;
      }
      if (msg.type === 'engine.error') {
        awaitingMoveRef.current = false;
        setEngineThinking(false);
        setError(msg.message);
      }
    });

    ws.connect();
    return () => {
      unsub();
      awaitingMoveRef.current = false;
      setEngineThinking(false);
      ws.close();
      wsRef.current = null;
    };
  }, [active]);

  const startFromPosition = useCallback(
    (startFen: string, side: PieceColor, preMovesUci: readonly string[] = []) => {
      let g = newGame(startFen);
      for (const u of preMovesUci) {
        const stepped = playUci(g, u);
        if (!stepped) break;
        g = stepped;
      }
      awaitingMoveRef.current = false;
      setEngineThinking(false);
      setSideSwap(null);
      setPlayerColor(side);
      playerColorRef.current = side;
      setLastHumanMoveInfo(null);
      setOutOfTheoryMove(null);
      outOfTheoryRef.current = null;
      setFlipped(false);
      setError(null);
      setGame(g);
      if (turnAt(g) !== side) {
        setTimeout(() => triggerOpponentTurn(g, side), 40);
      }
    },
    [triggerOpponentTurn],
  );

  const selectTabiya = useCallback(
    (id: string, customSide?: PieceColor) => {
      const found = TABIYA_CATALOG.find((t) => t.id === id) ?? TABIYA_CATALOG[0]!;
      setSubMode('tabiya');
      subModeRef.current = 'tabiya';
      setSelectedTabiyaId(found.id);
      setDbSourceNote(null);
      const side = customSide ?? found.defaultSide;
      startFromPosition(found.fen, side);
    },
    [startFromPosition],
  );

  const drawRealTabiyaFromDb = useCallback(async () => {
    setDrawingFromDb(true);
    setError(null);
    try {
      const picked = await api.pickRandomDatabaseGame({
        eco: activeTabiya.dbEcoFilter,
        minPlies: 26,
      });
      const built = buildGameTree(picked.game);
      const targetPly = Math.min(24, Math.max(18, built.mainline.length - 4));
      const nodeId = built.mainline[targetPly - 1] ?? 'root';
      const fullState = treeToGameState(built, nodeId);
      const extractedFen = fenAt(fullState);
      const side = turnAt(fullState);
      setDbSourceNote(
        `Partie réelle : ${picked.summary.white} vs ${picked.summary.black} (${picked.summary.eco ?? activeTabiya.ecoCode}, coup ${Math.ceil(targetPly / 2)})`,
      );
      startFromPosition(extractedFen, side);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Ouvrez d’abord une base (.si5/.si4/.pgn) dans l’onglet Bases pour tirer une partie réelle.',
      );
    } finally {
      setDrawingFromDb(false);
    }
  }, [activeTabiya, startFromPosition]);

  const compileHumanTree = useCallback(
    async (startSide: PieceColor = playerColor) => {
      setCompilingTree(true);
      setError(null);
      try {
        const band = ELO_BAND_RANGES[eloBand];
        const compiled = await api.buildDatabaseOpeningTree({
          minElo: band.minElo,
          ...(band.maxElo !== undefined ? { maxElo: band.maxElo } : {}),
          ...(ecoFilter.trim() ? { eco: ecoFilter.trim() } : {}),
          maxGames: 1500,
          maxPlies: 20,
        });
        setHumanTree(compiled);
        humanTreeRef.current = compiled;
        setSubMode('human-theory');
        subModeRef.current = 'human-theory';
        if (compiled.sampledGames === 0) {
          setError('Aucune partie de la base ouverte ne correspond à cette tranche Elo / code ECO.');
          return;
        }
        startFromPosition(START_FEN, startSide);
      } catch (e) {
        setError(
          e instanceof Error
            ? e.message
            : 'Ouvrez d’abord une base de parties dans l’onglet Bases.',
        );
      } finally {
        setCompilingTree(false);
      }
    },
    [eloBand, ecoFilter, playerColor, startFromPosition],
  );

  const jumpToCriticalNode = useCallback(
    (node: HumanCriticalNode) => {
      setSubMode('human-theory');
      subModeRef.current = 'human-theory';
      startFromPosition(START_FEN, node.turn, node.sampleLineUci);
    },
    [startFromPosition],
  );

  const playHumanMove = useCallback(
    (m: BoardMove) => {
      if (engineThinking || statusAt(game).result !== '*') return;
      if (turnAt(game) !== playerColor) return;
      const uci = `${m.from}${m.to}${m.promotion ?? ''}`;
      const next = playUci(game, uci);
      if (!next) return;

      // Vérifie si le joueur lui-même vient de sortir de l'arbre humain
      if (subMode === 'human-theory' && humanTree && outOfTheoryMove === null) {
        const nextNode = humanTree.positions[normalizeFenKey4(fenAt(next))];
        if (!nextNode || nextNode.totalGames < 2) {
          const moveNum = Math.ceil(next.ply / 2);
          setOutOfTheoryMove(moveNum);
          outOfTheoryRef.current = moveNum;
        }
      }

      setGame(next);

      if (sideSwap) {
        const nextRemaining = sideSwap.remainingMoves - 1;
        setSideSwap({ ...sideSwap, remainingMoves: Math.max(0, nextRemaining) });
      }

      triggerOpponentTurn(next, playerColor);
    },
    [engineThinking, game, playerColor, subMode, humanTree, outOfTheoryMove, sideSwap, triggerOpponentTurn],
  );

  /** Échange temporairement les couleurs avec le moteur pendant 4 coups pour voir son plan. */
  const startTemporarySideSwap = useCallback(() => {
    if (engineThinking || statusAt(game).result !== '*' || !engineId) return;
    const swappedColor: PieceColor = playerColor === 'w' ? 'b' : 'w';
    setSideSwap({
      plyBeforeSwap: game.ply,
      originalColor: playerColor,
      remainingMoves: 4,
    });
    setPlayerColor(swappedColor);
    playerColorRef.current = swappedColor;
    if (turnAt(game) !== swappedColor) {
      triggerOpponentTurn(game, swappedColor);
    }
  }, [engineThinking, game, engineId, playerColor, triggerOpponentTurn]);

  const resumeOriginalSideHere = useCallback(() => {
    if (!sideSwap) return;
    const orig = sideSwap.originalColor;
    setSideSwap(null);
    setPlayerColor(orig);
    playerColorRef.current = orig;
    if (turnAt(game) !== orig && statusAt(game).result === '*') {
      triggerOpponentTurn(game, orig);
    }
  }, [sideSwap, game, triggerOpponentTurn]);

  const rewindBeforeSideSwap = useCallback(() => {
    if (!sideSwap) return;
    const orig = sideSwap.originalColor;
    const restored = gotoPly(game, sideSwap.plyBeforeSwap);
    const trimmed: GameState = {
      startFen: restored.startFen,
      moves: restored.moves.slice(0, sideSwap.plyBeforeSwap),
      ply: sideSwap.plyBeforeSwap,
    };
    awaitingMoveRef.current = false;
    setEngineThinking(false);
    setSideSwap(null);
    setPlayerColor(orig);
    playerColorRef.current = orig;
    setGame(trimmed);
  }, [sideSwap, game]);

  const currentHumanNode = useMemo(() => {
    if (subMode !== 'human-theory' || !humanTree) return null;
    return humanTree.positions[normalizeFenKey4(fenAt(game))] ?? null;
  }, [subMode, humanTree, game]);

  const orientation: PieceColor = flipped
    ? playerColor === 'w'
      ? 'b'
      : 'w'
    : playerColor;

  const squareHighlights: readonly SquareHighlight[] = useMemo(() => {
    if (subMode === 'tabiya' && showStructureHighlights && game.ply <= 2) {
      return activeTabiya.structuralHighlights;
    }
    return [];
  }, [subMode, showStructureHighlights, game.ply, activeTabiya]);

  const board = {
    fen: fenAt(game),
    turn: turnAt(game),
    orientation,
    lastMove:
      game.ply > 0
        ? { from: game.moves[game.ply - 1]!.from, to: game.moves[game.ply - 1]!.to }
        : null,
    inCheck: statusAt(game).inCheck,
    interactive: !engineThinking && statusAt(game).result === '*' && turnAt(game) === playerColor,
    humanSide: !engineThinking && statusAt(game).result === '*' ? playerColor : null,
    arrows: [] as ArrowSpec[],
    squareHighlights,
    legalTargets: (from: string) => legalTargets(game, from),
    needsPromotion: (from: string, to: string) => needsPromotion(game, from, to),
  };

  return {
    subMode,
    setSubMode: (m: SparringSubMode) => {
      setSubMode(m);
      subModeRef.current = m;
    },
    activeTabiya,
    playerColor,
    strength,
    setStrength,
    engineId,
    setEngineId,
    showStructureHighlights,
    setShowStructureHighlights,
    game,
    status: statusAt(game),
    engineThinking,
    sideSwap,
    error,
    drawingFromDb,
    dbSourceNote,
    eloBand,
    setEloBand,
    ecoFilter,
    setEcoFilter,
    compilingTree,
    humanTree,
    currentHumanNode,
    lastHumanMoveInfo,
    outOfTheoryMove,
    board,
    actions: {
      selectTabiya,
      startNewTabiyaSide: (side: PieceColor) => {
        if (subMode === 'tabiya') selectTabiya(activeTabiya.id, side);
        else startFromPosition(START_FEN, side);
      },
      drawRealTabiyaFromDb,
      compileHumanTree,
      jumpToCriticalNode,
      playHumanMove,
      startTemporarySideSwap,
      resumeOriginalSideHere,
      rewindBeforeSideSwap,
      toggleFlip: useCallback(() => setFlipped((v) => !v), []),
      dismissError: useCallback(() => setError(null), []),
    },
  };
}
