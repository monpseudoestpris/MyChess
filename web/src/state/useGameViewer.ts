import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameDbInfo, GameFilter, GamePage, RecentDatabase } from '@rcg/shared';
import { api } from '../services/apiClient';
import {
  buildGameTree,
  getEndOfLineNodeId,
  getNextNodeId,
  getPrevNodeId,
  treeToGameState,
  type GameTree,
} from '../domain/gameTree';
import {
  EMPTY_GUESS_STATS,
  createGuessGameSession,
  createGuessSingleSession,
  getGuessBoardView,
  requestGuessHint,
  revealGuessMove,
  submitGuessMove,
  type GuessSession,
  type GuessSideChoice,
  type ViewerMode,
} from '../domain/guessMoveSession';

const DEFAULT_PAGE_SIZE = 50;

export function useGameViewer(active: boolean) {
  const [database, setDatabase] = useState<GameDbInfo>({ loaded: false, filePath: null, totalGames: 0 });
  const [recent, setRecent] = useState<RecentDatabase[]>([]);
  const [filter, setFilter] = useState<GameFilter>({ page: 1, pageSize: DEFAULT_PAGE_SIZE });
  const [pageData, setPageData] = useState<GamePage | null>(null);
  const [tree, setTree] = useState<GameTree | null>(null);
  const [currentNodeId, setCurrentNodeId] = useState<string>('root');
  const [orientation, setOrientation] = useState<'w' | 'b'>('w');
  const [loadingDb, setLoadingDb] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [loadingGame, setLoadingGame] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoPlay, setAutoPlay] = useState(false);
  const [autoPlayMs, setAutoPlayMs] = useState(1200);
  const [viewerMode, setViewerMode] = useState<ViewerMode>('browse');
  const [guessSideChoice, setGuessSideChoice] = useState<GuessSideChoice>('winner');
  const [guessStartPly, setGuessStartPly] = useState(0);
  const [guessSession, setGuessSession] = useState<GuessSession | null>(null);

  const listReqId = useRef(0);
  const gameReqId = useRef(0);
  const initialized = useRef(false);

  const fetchGames = useCallback(async (f: GameFilter) => {
    const reqId = ++listReqId.current;
    setLoadingList(true);
    setError(null);
    try {
      const res = await api.listDatabaseGames(f);
      if (reqId === listReqId.current) {
        setPageData(res);
      }
    } catch (e) {
      if (reqId === listReqId.current) {
        setError(e instanceof Error ? e.message : 'Erreur lors du chargement de la liste');
      }
    } finally {
      if (reqId === listReqId.current) setLoadingList(false);
    }
  }, []);

  const loadGame = useCallback(async (index: number) => {
    const reqId = ++gameReqId.current;
    setAutoPlay(false);
    setLoadingGame(true);
    setError(null);
    try {
      const loaded = await api.getDatabaseGame(index);
      if (reqId === gameReqId.current) {
        const built = buildGameTree(loaded);
        setTree(built);
        setCurrentNodeId('root');
        setOrientation('w');
        setViewerMode('browse');
        setGuessSession(null);
      }
    } catch (e) {
      if (reqId === gameReqId.current) {
        setError(e instanceof Error ? e.message : 'Erreur lors du chargement de la partie');
      }
    } finally {
      if (reqId === gameReqId.current) setLoadingGame(false);
    }
  }, []);

  const openDatabase = useCallback(async (filePath: string) => {
    setAutoPlay(false);
    setLoadingDb(true);
    setError(null);
    try {
      const res = await api.openDatabase(filePath);
      setDatabase(res.database);
      setRecent(res.recent);
      setTree(null);
      setCurrentNodeId('root');
      const resetFilter: GameFilter = { page: 1, pageSize: DEFAULT_PAGE_SIZE };
      setFilter(resetFilter);
      if (res.database.loaded) {
        await fetchGames(resetFilter);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible d'ouvrir la base");
    } finally {
      setLoadingDb(false);
    }
  }, [fetchGames]);

  const pickRandomGame = useCallback(async (overrideFilter?: GameFilter): Promise<GameTree | null> => {
    const reqId = ++gameReqId.current;
    setAutoPlay(false);
    setLoadingGame(true);
    setError(null);
    try {
      const { game } = await api.pickRandomDatabaseGame(overrideFilter ?? filter);
      if (reqId !== gameReqId.current) return null;
      const built = buildGameTree(game);
      setTree(built);
      setCurrentNodeId('root');
      setOrientation('w');
      return built;
    } catch (e) {
      if (reqId === gameReqId.current) {
        setError(e instanceof Error ? e.message : 'Impossible de tirer une partie au hasard');
      }
      return null;
    } finally {
      if (reqId === gameReqId.current) setLoadingGame(false);
    }
  }, [filter]);

  // Chargement initial du statut dès la première ouverture de l'onglet
  useEffect(() => {
    if (!active || initialized.current) return;
    initialized.current = true;
    setLoadingDb(true);
    api.getDatabaseStatus()
      .then((res) => {
        setDatabase(res.database);
        setRecent(res.recent);
        if (res.loadError) setError(res.loadError);
        if (res.database.loaded) {
          void fetchGames({ page: 1, pageSize: DEFAULT_PAGE_SIZE });
        }
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Erreur de statut base'))
      .finally(() => setLoadingDb(false));
  }, [active, fetchGames]);

  // Lecture automatique
  useEffect(() => {
    if (!autoPlay || !active || !tree) return;
    const id = window.setInterval(() => {
      setCurrentNodeId((cur) => {
        const next = getNextNodeId(tree, cur);
        if (next === cur) {
          setAutoPlay(false);
          return cur;
        }
        return next;
      });
    }, autoPlayMs);
    return () => window.clearInterval(id);
  }, [autoPlay, autoPlayMs, active, tree]);

  const applyFilter = useCallback((next: GameFilter) => {
    const normalized: GameFilter = { ...next, page: next.page ?? 1, pageSize: next.pageSize ?? DEFAULT_PAGE_SIZE };
    setFilter(normalized);
    if (database.loaded) {
      void fetchGames(normalized);
    }
  }, [database.loaded, fetchGames]);

  const startGuessOnCurrent = useCallback(() => {
    if (!tree) return;
    setAutoPlay(false);
    if (viewerMode === 'guess-game') {
      const s = createGuessGameSession(tree, guessSideChoice, guessStartPly);
      if (!s) { setError('Cette partie ne contient pas assez de coups pour ce camp.'); return; }
      setGuessSession(s);
      setCurrentNodeId(s.currentNodeId);
      setOrientation(s.playerColor);
    } else if (viewerMode === 'guess-single') {
      const s = createGuessSingleSession(tree, Math.random, guessSession?.mode === 'guess-single' ? guessSession.stats : EMPTY_GUESS_STATS);
      if (!s) { setError('Cette partie ne contient pas de coups.'); return; }
      setGuessSession(s);
      setCurrentNodeId(s.currentNodeId);
      setOrientation(s.playerColor);
    }
  }, [tree, viewerMode, guessSideChoice, guessStartPly, guessSession]);

  const startRandomGuess = useCallback(async (targetMode?: 'guess-game' | 'guess-single') => {
    const modeToUse = targetMode ?? (viewerMode === 'guess-single' ? 'guess-single' : 'guess-game');
    const minPlies = Math.max(filter.minPlies ?? 0, modeToUse === 'guess-single' ? 16 : Math.max(8, guessStartPly + 4));
    const built = await pickRandomGame({ ...filter, minPlies });
    if (!built) return;
    if (modeToUse === 'guess-game') {
      const s = createGuessGameSession(built, guessSideChoice, guessStartPly);
      if (s) {
        setViewerMode('guess-game');
        setGuessSession(s);
        setCurrentNodeId(s.currentNodeId);
        setOrientation(s.playerColor);
      }
    } else {
      const carry = guessSession?.mode === 'guess-single' ? guessSession.stats : EMPTY_GUESS_STATS;
      const s = createGuessSingleSession(built, Math.random, carry);
      if (s) {
        setViewerMode('guess-single');
        setGuessSession(s);
        setCurrentNodeId(s.currentNodeId);
        setOrientation(s.playerColor);
      }
    }
  }, [viewerMode, filter, guessStartPly, guessSideChoice, guessSession, pickRandomGame]);

  const changeViewerMode = useCallback((nextMode: ViewerMode) => {
    setAutoPlay(false);
    setViewerMode(nextMode);
    if (nextMode === 'browse') {
      if (guessSession) setCurrentNodeId(guessSession.currentNodeId);
      setGuessSession(null);
      return;
    }
    if (tree) {
      if (nextMode === 'guess-game') {
        const s = createGuessGameSession(tree, guessSideChoice, guessStartPly);
        setGuessSession(s);
        if (s) { setCurrentNodeId(s.currentNodeId); setOrientation(s.playerColor); }
      } else {
        const s = createGuessSingleSession(tree);
        setGuessSession(s);
        if (s) { setCurrentNodeId(s.currentNodeId); setOrientation(s.playerColor); }
      }
    } else if (database.loaded) {
      void startRandomGuess(nextMode);
    }
  }, [tree, database.loaded, guessSideChoice, guessStartPly, guessSession, startRandomGuess]);

  const playGuessMove = useCallback((move: { from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n' }) => {
    if (!tree || !guessSession) return;
    const next = submitGuessMove(tree, guessSession, move);
    setGuessSession(next);
    setCurrentNodeId(next.currentNodeId);
  }, [tree, guessSession]);

  const hintGuess = useCallback(() => {
    setGuessSession((cur) => (cur ? requestGuessHint(cur) : cur));
  }, []);

  const revealGuess = useCallback(() => {
    if (!tree || !guessSession) return;
    const next = revealGuessMove(tree, guessSession);
    setGuessSession(next);
    setCurrentNodeId(next.currentNodeId);
  }, [tree, guessSession]);

  const guessBoard = useMemo(
    () => (tree && viewerMode !== 'browse' && guessSession ? getGuessBoardView(tree, guessSession) : null),
    [tree, viewerMode, guessSession],
  );

  const guessMaxVisiblePly = useMemo(() => {
    if (!tree || viewerMode === 'browse' || !guessSession) return undefined;
    if (guessSession.status !== 'playing') return undefined;
    const curNode = tree.nodes[guessSession.currentNodeId];
    return curNode ? curNode.ply : 0;
  }, [tree, viewerMode, guessSession]);

  const activeNodeId = guessSession && viewerMode !== 'browse' ? guessSession.currentNodeId : currentNodeId;
  const currentNode = useMemo(() => (tree ? tree.nodes[activeNodeId] ?? tree.nodes.root! : null), [tree, activeNodeId]);
  const currentGameState = useMemo(() => (tree ? treeToGameState(tree, activeNodeId) : null), [tree, activeNodeId]);

  const gotoNode = useCallback((nodeId: string) => {
    setAutoPlay(false);
    setCurrentNodeId(nodeId);
  }, []);

  const prev = useCallback(() => {
    if (!tree) return;
    setAutoPlay(false);
    setCurrentNodeId((cur) => getPrevNodeId(tree, cur));
  }, [tree]);

  const next = useCallback(() => {
    if (!tree) return;
    setCurrentNodeId((cur) => getNextNodeId(tree, cur));
  }, [tree]);

  const first = useCallback(() => {
    setAutoPlay(false);
    setCurrentNodeId('root');
  }, []);

  const last = useCallback(() => {
    if (!tree) return;
    setAutoPlay(false);
    setCurrentNodeId((cur) => getEndOfLineNodeId(tree, cur));
  }, [tree]);

  const stepGame = useCallback((delta: -1 | 1) => {
    if (!tree || !database.loaded) return;
    const list = pageData?.items ?? [];
    const posInPage = list.findIndex((g) => g.index === tree.game.index);
    if (posInPage >= 0 && posInPage + delta >= 0 && posInPage + delta < list.length) {
      void loadGame(list[posInPage + delta]!.index);
      return;
    }
    const target = tree.game.index + delta;
    if (target >= 0 && target < database.totalGames) {
      void loadGame(target);
    }
  }, [tree, database.loaded, database.totalGames, pageData, loadGame]);

  return {
    database,
    recent,
    filter,
    pageData,
    tree,
    currentNodeId,
    currentNode,
    currentGameState,
    orientation,
    setOrientation,
    loadingDb,
    loadingList,
    loadingGame,
    error,
    setError,
    autoPlay,
    setAutoPlay,
    autoPlayMs,
    setAutoPlayMs,
    viewerMode,
    guessSideChoice,
    setGuessSideChoice,
    guessStartPly,
    setGuessStartPly,
    guessSession,
    guessBoard,
    guessMaxVisiblePly,
    actions: {
      openDatabase,
      applyFilter,
      loadGame,
      pickRandomGame,
      gotoNode,
      prev,
      next,
      first,
      last,
      stepGame,
      changeViewerMode,
      startGuessOnCurrent,
      startRandomGuess,
      playGuessMove,
      hintGuess,
      revealGuess,
    },
  };
}
