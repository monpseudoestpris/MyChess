import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { computeSrsFingerprint, type CompetitionMatchRecord, type CompetitionOpponent, type OfficialPersonalityMeta, type PlayerProfile } from '@rcg/shared';
import { START_FEN, fenAt, fromFen, fromPgn, statusAt, toPgn, turnAt, uciMoves, type GameState } from './domain/chessGame';
import { detectOpening, getPositionContinuations } from './domain/openings';
import { buildPgnFilename, downloadPgnFile, formatAnnotatedPgn, type PgnMetadata } from './domain/pgnExport';
import { describeGameResult } from './domain/gameResultSummary';
import { remaining } from './domain/clockController';
import { api } from './services/apiClient';
import { useChessApp, type GameSettings, type SideConfig } from './state/useChessApp';
import { useGameReview } from './state/useGameReview';
import { useIntuitionAssist } from './state/useIntuitionAssist';
import { usePvPreview } from './state/usePvPreview';
import { analyzePositionDangers } from './domain/tacticalThreats';
import { useOpenings } from './state/useOpenings';
import { useOpeningTrainer } from './state/useOpeningTrainer';
import { useOpeningStudy } from './state/useOpeningStudy';
import { useEndgameTrainer } from './state/useEndgameTrainer';
import { usePuzzleMode } from './state/usePuzzleMode';
import { useGameViewer } from './state/useGameViewer';
import { useMateTrainer } from './state/useMateTrainer';
import { treeToGameState } from './domain/gameTree';
import { ChessBoardContainer, type ViewMode } from './components/board/ChessBoardContainer';
import { EvalBar } from './components/board/EvalBar';
import { findKingSquare } from './components/board/boardTypes';
import { EngineManagerModal } from './components/engines/EngineManagerModal';
import { NewGameControls } from './components/game/NewGameControls';
import { PlayerBanner } from './components/game/PlayerBanner';
import { MoveHistoryPanel } from './components/game/MoveHistoryPanel';
import { PlayerHistoryPanel } from './components/game/PlayerHistoryPanel';
import { AnalysisPanel } from './components/game/AnalysisPanel';
import { GameReviewPanel } from './components/game/GameReviewPanel';
import { AdvisorPanel } from './components/game/AdvisorPanel';
import { IntuitionStrip } from './components/game/IntuitionStrip';
import { MoveConfirmOverlay } from './components/game/MoveConfirmOverlay';
import { GameResultModal } from './components/game/GameResultModal';
import { PgnFenModal } from './components/game/PgnFenModal';
import { SettingsModal, loadOpeningPrefs, saveOpeningPrefs, type AppOpeningPrefs } from './components/settings/SettingsModal';
import { AiLiveCommentaryBar } from './components/ai/AiLiveCommentaryBar';
import { AiChatDrawer } from './components/ai/AiChatDrawer';
import { useAiCoach } from './state/useAiCoach';
import { buildEnrichedAiPositionContext } from './domain/aiPositionContext';
import { UciConsoleDrawer } from './components/game/UciConsoleDrawer';
import { PersonalityGalleryView } from './components/personality/PersonalityGalleryView';
import { PersonalityCardModal } from './components/personality/PersonalityCardModal';
import { CompetitionPanel } from './components/competition/CompetitionPanel';
import { PuzzlePanel } from './components/puzzles/PuzzlePanel';
import { OpeningTrainerPanel } from './components/openings/OpeningTrainerPanel';
import { OpeningStudyPanel } from './components/openings/OpeningStudyPanel';
import { EndgameTrainerPanel } from './components/endgames/EndgameTrainerPanel';
import { LearnSubNav, type LearnTab } from './components/learn/LearnSubNav';
import { CenterControlPanel } from './components/learn/CenterControlPanel';
import { MatingPatternsPanel } from './components/learn/MatingPatternsPanel';
import { PositionJudgePanel } from './components/learn/PositionJudgePanel';
import { TacticsStrategyPanel } from './components/learn/TacticsStrategyPanel';
import { LearnArticlesPanel } from './components/learn/LearnArticlesPanel';
import { CoachModePanel } from './components/learn/CoachModePanel';
import { SrsReviewPanel } from './components/learn/SrsReviewPanel';
import { TabiyaSparringPanel } from './components/learn/TabiyaSparringPanel';
import { BlindCalculationPanel } from './components/learn/BlindCalculationPanel';
import { extractSrsCardFromCoachFeedback, extractSrsFromGameReview } from './domain/learn/srsExtractor';
import { useLearnHub } from './state/useLearnHub';
import { GameViewerPanel } from './components/viewer/GameViewerPanel';
import { AnnotatedMoveList } from './components/viewer/AnnotatedMoveList';
import { GuessMoveControls } from './components/viewer/GuessMoveControls';
import { MateTrainerPanel } from './components/mates/MateTrainerPanel';
import { Icon } from './components/ui/Icon';
import { DEFAULT_PIECE_STYLE_ID } from './themes/pieceStyles';
import { DEFAULT_PIECE_MODEL_2D_ID } from './themes/pieceModels2d';
import { DEFAULT_PIECE_MODEL_ID, getPieceModel } from './themes/pieceModelRegistry';

type View = 'game' | 'viewer' | 'mates' | 'learn' | 'puzzles' | 'competition' | 'studio';
type GameTab = 'match' | 'moves' | 'review' | 'advisor' | 'history';

function readPref(key: string, fallback: string): string {
  try { return window.localStorage.getItem(key) || fallback; } catch { return fallback; }
}
function writePref(key: string, value: string): void {
  try { window.localStorage.setItem(key, value); } catch { /* sandbox / CSP */ }
}

export function App() {
  const [view, setView] = useState<View>('game');
  const [learnTab, setLearnTab] = useState<LearnTab>('coach');
  const [gameTab, setGameTab] = useState<GameTab>('match');
  const [activeCompetition, setActiveCompetition] = useState<{ id: string; opponent: CompetitionOpponent } | null>(null);
  const [inspectedMeta, setInspectedMeta] = useState<OfficialPersonalityMeta | null>(null);

  const viewer = useGameViewer(view === 'viewer');
  const mates = useMateTrainer(view === 'mates');
  const allowViewerAnalysis = view === 'viewer' && (viewer.viewerMode === 'browse' || viewer.guessSession?.status !== 'playing');
  const app = useChessApp(
    allowViewerAnalysis ? viewer.currentGameState : null,
    Boolean(activeCompetition) || view !== 'game',
  );
  const openings = useOpenings();
  const [openingPrefs, setOpeningPrefs] = useState<AppOpeningPrefs>(() => loadOpeningPrefs());
  const updateOpeningPrefs = (next: AppOpeningPrefs) => { setOpeningPrefs(next); saveOpeningPrefs(next); };
  const puzzles = usePuzzleMode(view === 'puzzles');
  const probeDeviationRef = useRef<(ply: number, uci: string) => void>(() => {});
  const trainer = useOpeningTrainer(view === 'learn' && learnTab === 'openings', openings.index, {
    prefs: openingPrefs,
    engineHint: app.advisorHint,
    engineHintLoading: app.advisorLoading,
    hasAdvisorEngine: Boolean(app.advisorEngineId),
    onRequestEngineAdvice: (g) => app.actions.requestHint(undefined, g),
    onProbeDeviation: (ply, uci) => probeDeviationRef.current(ply, uci),
  });
  const [playerProfile, setPlayerProfile] = useState<PlayerProfile | null>(null);
  const endgames = useEndgameTrainer(view === 'learn' && learnTab === 'endgames', app.engines);
  const ai = useAiCoach();
  const openingStudy = useOpeningStudy({
    active: view === 'learn' && learnTab === 'openings',
    opening: trainer.session?.opening ?? null,
    side: trainer.side,
    engines: app.engines,
    aiAvailable: Boolean(ai.status?.available),
    hasActiveDatabase: Boolean(viewer.database.loaded),
  });
  probeDeviationRef.current = (ply, uci) => { void openingStudy.analyzeBranch(ply, uci); };
  const learn = useLearnHub(view === 'learn', learnTab, app.ws, app.engines, openings.index, playerProfile?.history ?? [], ai.coachPersonaId);

  const [puzzleFlipId, setPuzzleFlipId] = useState<string | null>(null);
  const [trainerFlipped, setTrainerFlipped] = useState(false);
  const [endgameFlipped, setEndgameFlipped] = useState(false);
  const [mode, setMode] = useState<ViewMode>('2d');
  const [themeId, setThemeId] = useState(() => readPref('mychess.boardTheme', 'walnut-maple'));
  const [pieceStyleId, setPieceStyleId] = useState(() => readPref('mychess.pieceStyle', DEFAULT_PIECE_STYLE_ID));
  const [pieceModel2dId, setPieceModel2dId] = useState(() => readPref('mychess.pieceModel2d', DEFAULT_PIECE_MODEL_2D_ID));
  const [pieceModelId, setPieceModelId] = useState(() => readPref('mychess.pieceModel3d', DEFAULT_PIECE_MODEL_ID));

  const changeTheme = (id: string) => { setThemeId(id); writePref('mychess.boardTheme', id); };
  const changePieceStyle = (id: string) => { setPieceStyleId(id); writePref('mychess.pieceStyle', id); };
  const changePieceModel2d = (id: string) => { setPieceModel2dId(id); writePref('mychess.pieceModel2d', id); };
  const changePieceModel = (id: string) => {
    setPieceModelId(id);
    writePref('mychess.pieceModel3d', id);
    const defaultStyle = getPieceModel(id).defaultPieceStyleId;
    setPieceStyleId(defaultStyle);
    writePref('mychess.pieceStyle', defaultStyle);
  };

  const [showEngines, setShowEngines] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showPgn, setShowPgn] = useState(false);
  const [aiChatOpen, setAiChatOpen] = useState(false);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [dismissedResultKey, setDismissedResultKey] = useState<string | null>(null);
  const [srsNotice, setSrsNotice] = useState<{ forKey: string; text: string } | null>(null);
  const recordedWeaknessFpRef = useRef<string | null>(null);

  const matchCounterRef = useRef(0);
  const recordedHistoryMatchRef = useRef<number | null>(null);

  useEffect(() => {
    api.getProfile().then(setPlayerProfile).catch(() => {});
  }, []);

  const { game, settings, actions } = app;
  const { orientation, setOrientation } = app;
  const currentOpening = useMemo(() => detectOpening(openings.index, game), [openings.index, game]);
  const review = useGameReview({ ws: app.ws, engines: app.engines, game, openingIndex: openings.index });
  const gameKey = `${game.startFen}|${game.moves.map((m) => m.uci).join(' ')}`;
  const pvPreview = usePvPreview(gameKey, game.ply);

  const intuitionSurface: 'game' | 'coach' | 'none' =
    view === 'game' && !activeCompetition
      ? 'game'
      : view === 'learn' && learnTab === 'coach'
        ? 'coach'
        : 'none';
  const intuition = useIntuitionAssist({
    surface: intuitionSurface,
    game: intuitionSurface === 'coach' ? learn.coach.game : game,
    humanColor:
      intuitionSurface === 'coach'
        ? (learn.coach.waitingToContinue || learn.coach.evaluating || learn.coach.coachThinking ? null : learn.coach.playerColor)
        : app.humanSide,
    isOver:
      intuitionSurface === 'coach'
        ? learn.coach.status.result !== '*' || Boolean(learn.coach.pvPreview.preview)
        : app.status.result !== '*' || Boolean(pvPreview.preview),
    engines: app.engines,
    preferredEngineId: app.advisorEngineId,
  });

  const startStandardGame = (overrideSettings?: GameSettings, preferredOrientation?: 'w' | 'b') => {
    setActiveCompetition(null);
    matchCounterRef.current += 1;
    if (preferredOrientation) setOrientation(preferredOrientation);
    actions.startGame(overrideSettings);
    setGameTab('moves');
  };

  const challengeOfficial = (engineId: string, meta: OfficialPersonalityMeta, sideChoice: 'w' | 'b' | 'r') => {
    const humanColor: 'w' | 'b' = sideChoice === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : sideChoice;
    const engineSide: SideConfig = {
      kind: 'engine',
      engineId,
      personality: meta.fileName,
      personalityMeta: meta,
      displayName: meta.name,
      elo: meta.elo,
    };
    const next: GameSettings = {
      ...settings,
      white: humanColor === 'w' ? { kind: 'human' } : engineSide,
      black: humanColor === 'w' ? engineSide : { kind: 'human' },
    };
    setInspectedMeta(null);
    setView('game');
    startStandardGame(next, humanColor);
  };

  const resolveOpponentFictionalElo = (s: SideConfig): number => {
    if (s.personalityMeta) return s.personalityMeta.elo;
    if (s.targetElo !== undefined) return s.targetElo;
    if (s.elo !== undefined) return s.elo;
    if (s.skillLevel !== undefined) return Math.round(1350 + s.skillLevel * 75);
    const dialect = s.engineId ? app.engines.find((e) => e.id === s.engineId)?.dialect : undefined;
    if (dialect === 'stockfish') return 2600;
    if (dialect === 'rodent5') return 2200;
    if (dialect === 'rodent4') return 2000;
    return 1600;
  };

  const replayHistoryMatch = (record: CompetitionMatchRecord) => {
    if (!record.pgn) return;
    const loaded = fromPgn(record.pgn);
    if (!loaded) return;
    recordedHistoryMatchRef.current = matchCounterRef.current;
    setActiveCompetition(null);
    setOrientation(record.playerColor);
    actions.loadGame(loaded);
    setView('game');
    setGameTab('moves');
  };

  // Enregistrement automatique du classement Elo fictif, de l'historique & du palmarès V/N/D hors Compétition.
  useEffect(() => {
    if (activeCompetition || app.phase !== 'over' || app.status.result === '*' || app.undoUsed) return;
    if (game.moves.length === 0) return;
    if (recordedHistoryMatchRef.current === matchCounterRef.current) return;

    const whiteIsHuman = settings.white.kind === 'human';
    const blackIsHuman = settings.black.kind === 'human';
    if (whiteIsHuman === blackIsHuman) return;

    const humanColor: 'w' | 'b' = whiteIsHuman ? 'w' : 'b';
    const engineSide = whiteIsHuman ? settings.black : settings.white;
    if (!engineSide.engineId) return;

    recordedHistoryMatchRef.current = matchCounterRef.current;
    const res = app.status.result;
    const outcome: 'win' | 'draw' | 'loss' = res === '1/2-1/2'
      ? 'draw'
      : ((res === '1-0' && humanColor === 'w') || (res === '0-1' && humanColor === 'b'))
        ? 'win'
        : 'loss';

    const meta = engineSide.personalityMeta;
    const engName = app.engines.find((e) => e.id === engineSide.engineId)?.name ?? 'Moteur UCI';
    const oppName = meta?.name ?? engineSide.displayName ?? engName;
    const oppElo = resolveOpponentFictionalElo(engineSide);
    const whiteName = settings.white.kind === 'human' ? (playerProfile?.name ?? 'Joueur') : oppName;
    const blackName = settings.black.kind === 'human' ? (playerProfile?.name ?? 'Joueur') : oppName;
    const pgn = toPgn(game, {
      Event: engineSide.mysteryHidden || engineSide.personalityText ? 'Adversaire Mystère' : 'Partie Amicale',
      White: whiteName,
      Black: blackName,
      Result: res,
      Date: new Date().toISOString().slice(0, 10).replace(/-/g, '.'),
    });

    api.recordCompetitionResult({
      opponentName: oppName,
      opponentElo: oppElo,
      engineId: engineSide.engineId,
      ...(engineSide.personality ? { personality: engineSide.personality } : {}),
      playerColor: humanColor,
      result: res,
      outcome,
      mode: engineSide.mysteryHidden || engineSide.personalityText ? 'mystery' : 'standard',
      movesCount: Math.ceil(game.moves.length / 2),
      ...(currentOpening?.name ? { openingName: currentOpening.name } : {}),
      pgn,
    }).then(async (payload) => {
      let nextProf = payload.profile;
      if (meta) {
        nextProf = await api.recordPersonalityDuel(meta.id, outcome).catch(() => payload.profile);
      }
      setPlayerProfile(nextProf);
    }).catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCompetition, app.phase, app.status.result, app.undoUsed, settings.white, settings.black, game]);

  const gameArrows = useMemo(() => {
    if (view === 'game' && pvPreview.boardOverlay) {
      return pvPreview.boardOverlay.arrows;
    }
    const hintArrows = intuitionSurface === 'game' ? intuition.hintOutput.arrows : [];
    if (!app.showArrows) return hintArrows;
    const merged = [...hintArrows];
    for (const a of app.arrows) {
      if (!merged.some((m) => m.from === a.from && m.to === a.to)) merged.push(a);
    }
    if (view === 'game' && !app.analysisOn && review.report) {
      const nextRev = review.movesByPly.get(game.ply + 1);
      if (
        nextRev &&
        (nextRev.missedOpportunity || nextRev.classification === 'inaccuracy' || nextRev.classification === 'mistake' || nextRev.classification === 'blunder') &&
        nextRev.bestMoveUci &&
        nextRev.bestMoveUci.length >= 4
      ) {
        const from = nextRev.bestMoveUci.slice(0, 2);
        const to = nextRev.bestMoveUci.slice(2, 4);
        if (!merged.some((a) => a.from === from && a.to === to)) {
          merged.push({
            from,
            to,
            rank: 0,
            tone: nextRev.missedOpportunity ? 'missed' : 'best',
            ...(nextRev.bestMoveSan ? { label: nextRev.bestMoveSan } : {}),
          });
        }
      }
      const curRev = review.movesByPly.get(game.ply);
      if (
        curRev &&
        (curRev.classification === 'inaccuracy' || curRev.classification === 'mistake' || curRev.classification === 'blunder') &&
        curRev.refutationUci &&
        curRev.refutationUci.length >= 4
      ) {
        const from = curRev.refutationUci.slice(0, 2);
        const to = curRev.refutationUci.slice(2, 4);
        if (!merged.some((a) => a.from === from && a.to === to)) {
          merged.push({ from, to, rank: 2, tone: 'danger' });
        }
      }
      // Flèche de danger principal sur la position (si pas déjà couvert par une réfutation)
      const curDangers = analyzePositionDangers({
        fen: fenAt(game),
        plyEval: review.report.plies[game.ply] ?? null,
        currentMove: curRev ?? null,
      });
      const topDanger = [...curDangers.white, ...curDangers.black].find(
        (d) => (d.severity === 'critical' || d.severity === 'high') && d.arrow,
      );
      if (topDanger?.arrow && !merged.some((a) => a.from === topDanger.arrow!.from && a.to === topDanger.arrow!.to)) {
        merged.push({
          from: topDanger.arrow.from,
          to: topDanger.arrow.to,
          rank: 2,
          tone: 'danger',
          ...(topDanger.arrow.label ? { label: topDanger.arrow.label } : {}),
        });
      }
    }
    if (!openingPrefs.guideInGame || !openingPrefs.showOpeningArrows || activeCompetition || app.humanSide === null) {
      return merged;
    }
    const conts = getPositionContinuations(openings.index, uciMoves(game), 3);
    if (conts.length === 0) return merged;
    conts.forEach((c, idx) => {
      if (c.uci.length < 4) return;
      const from = c.uci.slice(0, 2);
      const to = c.uci.slice(2, 4);
      if (!merged.some((a) => a.from === from && a.to === to)) {
        merged.push({ from, to, rank: idx, label: c.san });
      }
    });
    return merged;
  }, [view, pvPreview.boardOverlay, intuitionSurface, intuition.hintOutput.arrows, app.showArrows, app.analysisOn, review.report, review.movesByPly, openingPrefs.guideInGame, openingPrefs.showOpeningArrows, activeCompetition, app.humanSide, app.arrows, openings.index, game]);

  useEffect(() => {
    const onKeyDown = (e: { code: string; target: EventTarget | null }) => {
      const el = e.target as HTMLElement | null;
      if (el?.closest('input, textarea, select')) return;
      if (view === 'studio') return;
      if (view === 'puzzles') {
        const pid = puzzles.session?.puzzle.id ?? null;
        if (e.code === 'KeyF' && pid) setPuzzleFlipId((cur) => (cur === pid ? null : pid));
        else if (e.code === 'ArrowLeft' && puzzles.session) puzzles.actions.gotoPly(puzzles.session.game.ply - 1);
        else if (e.code === 'ArrowRight' && puzzles.session) puzzles.actions.gotoPly(puzzles.session.game.ply + 1);
        return;
      }
      if (view === 'learn' && learnTab === 'coach') {
        if (learn.coach.pvPreview.preview) {
          if (e.code === 'Escape') learn.coach.pvPreview.actions.closePreview();
          else if (e.code === 'ArrowLeft') learn.coach.pvPreview.actions.prevStep();
          else if (e.code === 'ArrowRight') learn.coach.pvPreview.actions.nextStep();
          else if (e.code === 'Home') learn.coach.pvPreview.actions.firstStep();
          else if (e.code === 'End') learn.coach.pvPreview.actions.lastStep();
          else if (e.code === 'KeyF') learn.coach.actions.toggleFlip();
        } else if (e.code === 'KeyF') {
          learn.coach.actions.toggleFlip();
        }
        return;
      }
      if (view === 'learn' && learnTab === 'srs') {
        if (e.code === 'KeyF') learn.srs.actions.toggleFlip();
        return;
      }
      if (view === 'learn' && learnTab === 'tabiyas') {
        if (e.code === 'KeyF') learn.tabiyas.actions.toggleFlip();
        return;
      }
      if (view === 'learn' && learnTab === 'calculation') {
        if (e.code === 'KeyF') learn.calculation.actions.toggleFlip();
        return;
      }
      if (view === 'learn' && learnTab === 'openings') {
        if (e.code === 'KeyF') setTrainerFlipped((cur) => !cur);
        else if (e.code === 'ArrowLeft' && trainer.session) trainer.actions.gotoPly(trainer.session.game.ply - 1);
        else if (e.code === 'ArrowRight' && trainer.session) trainer.actions.gotoPly(trainer.session.game.ply + 1);
        return;
      }
      if (view === 'learn' && learnTab === 'endgames') {
        if (e.code === 'KeyF') setEndgameFlipped((cur) => !cur);
        else if (e.code === 'ArrowLeft' && endgames.session) endgames.actions.gotoPly(endgames.session.game.ply - 1);
        else if (e.code === 'ArrowRight' && endgames.session) endgames.actions.gotoPly(endgames.session.game.ply + 1);
        return;
      }
      if (view === 'mates') {
        if (e.code === 'KeyF') mates.actions.toggleFlip();
        return;
      }
      if (view === 'viewer') {
        if (e.code === 'KeyF') viewer.setOrientation((cur) => (cur === 'w' ? 'b' : 'w'));
        else if (viewer.viewerMode === 'browse') {
          if (e.code === 'ArrowLeft') viewer.actions.prev();
          else if (e.code === 'ArrowRight') viewer.actions.next();
          else if (e.code === 'Home') viewer.actions.first();
          else if (e.code === 'End') viewer.actions.last();
        }
        return;
      }
      if (pvPreview.preview) {
        if (e.code === 'Escape') pvPreview.actions.closePreview();
        else if (e.code === 'ArrowLeft') pvPreview.actions.prevStep();
        else if (e.code === 'ArrowRight') pvPreview.actions.nextStep();
        else if (e.code === 'Home') pvPreview.actions.firstStep();
        else if (e.code === 'End') pvPreview.actions.lastStep();
        else if (e.code === 'KeyF') setOrientation(orientation === 'w' ? 'b' : 'w');
        return;
      }
      if (e.code === 'KeyF') setOrientation(orientation === 'w' ? 'b' : 'w');
      else if (e.code === 'ArrowLeft') actions.gotoPly(game.ply - 1);
      else if (e.code === 'ArrowRight') actions.gotoPly(game.ply + 1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view, learnTab, orientation, setOrientation, actions, game.ply, pvPreview.preview, pvPreview.actions, learn.coach.pvPreview.preview, learn.coach.pvPreview.actions, learn.coach.actions, learn.srs.actions, learn.tabiyas.actions, learn.calculation.actions, puzzles.session, puzzles.actions, trainer.session, trainer.actions, endgames.session, endgames.actions, viewer.actions, viewer.setOrientation, viewer.viewerMode, mates.actions]);

  const inPuzzles = view === 'puzzles';
  const inLearn = view === 'learn';
  const inOpenings = inLearn && learnTab === 'openings';
  const inEndgames = inLearn && learnTab === 'endgames';
  const inLearnModule = inLearn && learn.board !== null;
  const inViewer = view === 'viewer';
  const inMates = view === 'mates';
  const inStudio = view === 'studio';
  const lBoard = inLearnModule ? learn.board : null;
  const pBoard = puzzles.board;
  const tBoard = trainer.board;
  const eBoard = endgames.board;
  const vBoard = viewer.guessBoard;
  const mBoard = mates.board;
  const mMystery = Boolean(mates.session && mates.session.status === 'playing');
  const vNode = viewer.currentNode;
  const vFen = vBoard?.fen ?? vNode?.fen ?? START_FEN;
  const vTurn: 'w' | 'b' = vBoard?.turn ?? (vFen.split(' ')[1] === 'b' ? 'b' : 'w');
  const vLastMove = vBoard ? vBoard.lastMove : (vNode?.from && vNode?.to ? { from: vNode.from, to: vNode.to } : null);
  const vMystery = viewer.viewerMode === 'guess-single' && viewer.guessSession?.status === 'playing';
  const puzzleOrientation = pBoard
    ? (puzzleFlipId === puzzles.session?.puzzle.id ? (pBoard.orientation === 'w' ? 'b' : 'w') : pBoard.orientation)
    : 'w';
  const trainerOrientation: 'w' | 'b' = tBoard
    ? (trainerFlipped ? (tBoard.orientation === 'w' ? 'b' : 'w') : tBoard.orientation)
    : 'w';
  const endgameOrientation: 'w' | 'b' = eBoard
    ? (endgameFlipped ? (eBoard.orientation === 'w' ? 'b' : 'w') : eBoard.orientation)
    : 'w';

  const activePvOverlay = view === 'game' ? pvPreview.boardOverlay : null;
  const gameFen = activePvOverlay ? activePvOverlay.fen : app.pendingMove ? app.pendingMove.fenAfter : fenAt(game);
  const gameTurn = activePvOverlay ? activePvOverlay.turn : app.pendingMove ? app.pendingMove.turnAfter : turnAt(game);
  const gameLastMove = activePvOverlay
    ? activePvOverlay.lastMove
    : app.pendingMove
      ? { from: app.pendingMove.from, to: app.pendingMove.to }
      : (game.ply > 0 ? (game.moves[game.ply - 1] as { from: string; to: string }) : null);
  const gameInCheck = activePvOverlay ? activePvOverlay.inCheck : app.pendingMove ? app.pendingMove.inCheckAfter : statusAt(game).inCheck;

  const fen = inPuzzles ? (pBoard?.fen ?? START_FEN) : inOpenings ? (tBoard?.fen ?? START_FEN) : inEndgames ? (eBoard?.fen ?? START_FEN) : lBoard ? lBoard.fen : inMates ? (mBoard?.fen ?? START_FEN) : inViewer ? vFen : gameFen;
  const turn = inPuzzles ? (pBoard?.turn ?? 'w') : inOpenings ? (tBoard?.turn ?? 'w') : inEndgames ? (eBoard?.turn ?? 'w') : lBoard ? lBoard.turn : inMates ? (mBoard?.turn ?? 'w') : inViewer ? vTurn : gameTurn;
  const lastMove = inPuzzles
    ? (pBoard?.lastMove ?? null)
    : inOpenings
      ? (tBoard?.lastMove ?? null)
      : inEndgames
        ? (eBoard?.lastMove ?? null)
        : lBoard
          ? lBoard.lastMove
          : inMates
            ? (mBoard?.lastMove ?? null)
            : inViewer
              ? vLastMove
              : gameLastMove;
  const [pausedForAiCommentary, setPausedForAiCommentary] = useState(false);
  const pausedForAiCommentaryRef = useRef(false);

  const resumeIfPausedForCommentary = useCallback(() => {
    if (!pausedForAiCommentaryRef.current) return;
    pausedForAiCommentaryRef.current = false;
    setPausedForAiCommentary(false);
    app.actions.resumeGame();
  }, [app.actions]);

  useEffect(() => {
    if (activeCompetition) {
      setAiChatOpen(false);
      ai.clearLiveCommentary();
      pausedForAiCommentaryRef.current = false;
      setPausedForAiCommentary(false);
    }
  }, [activeCompetition, ai.clearLiveCommentary]);

  useEffect(() => {
    if (app.phase !== 'paused' && pausedForAiCommentaryRef.current) {
      pausedForAiCommentaryRef.current = false;
      setPausedForAiCommentary(false);
    }
  }, [app.phase]);

  const canRequestGameCommentary =
    view === 'game' &&
    ai.isAvailable &&
    !activeCompetition &&
    (game.moves.length > 0 || game.startFen !== START_FEN);

  const handleRequestGameCommentary = useCallback(() => {
    if (!canRequestGameCommentary) return;
    if (app.phase === 'running' && app.actions.pauseGame()) {
      pausedForAiCommentaryRef.current = true;
      setPausedForAiCommentary(true);
    }
    const currentFen = fenAt(game);
    const activePly = game.ply;
    const movesToPly = game.moves.slice(0, activePly).map((m) => m.san);
    const lastMoveObj = activePly > 0 ? game.moves[activePly - 1] : undefined;
    const fenBefore = activePly > 0 ? fenAt(game, activePly - 1) : undefined;
    const inferredPlayerColor =
      app.settings.white.kind === 'human' && app.settings.black.kind === 'engine'
        ? 'w'
        : app.settings.white.kind === 'engine' && app.settings.black.kind === 'human'
          ? 'b'
          : (app.humanSide ?? undefined);

    ai.requestLiveCommentary(
      buildEnrichedAiPositionContext({
        fen: currentFen,
        fenBefore,
        sideToMove: turnAt(game),
        playerColor: inferredPlayerColor,
        moveNumber: Math.max(1, Math.ceil(activePly / 2)),
        playedSan: lastMoveObj?.san,
        openingName: currentOpening?.name,
        openingEco: currentOpening?.eco,
        gameMovesSan: movesToPly,
        recentMovesSan: movesToPly.slice(-10),
        currentEval: intuition.currentEval,
        previousEval: intuition.previousEval,
        fallbackEval: app.evalView,
        sharpness: intuition.sharpness,
        opponentSlip: intuition.opponentSlip,
      }),
    );
  }, [
    canRequestGameCommentary,
    app.phase,
    app.actions,
    app.settings.white.kind,
    app.settings.black.kind,
    app.humanSide,
    app.evalView,
    game,
    currentOpening,
    intuition.currentEval,
    intuition.previousEval,
    intuition.sharpness,
    intuition.opponentSlip,
    ai.requestLiveCommentary,
  ]);

  const handleCancelOrCloseCommentary = useCallback(() => {
    ai.clearLiveCommentary();
    resumeIfPausedForCommentary();
  }, [ai.clearLiveCommentary, resumeIfPausedForCommentary]);

  const aiAllowedHere =
    ai.isAvailable &&
    !activeCompetition &&
    !inPuzzles &&
    !inMates &&
    !(inLearn && learnTab === 'srs');

  const checkSquare = inPuzzles
    ? (pBoard?.status.inCheck ? findKingSquare(fen, turn) : null)
    : inOpenings
      ? (tBoard?.status.inCheck ? findKingSquare(fen, turn) : null)
      : inEndgames
        ? (eBoard?.status.inCheck ? findKingSquare(fen, turn) : null)
        : lBoard
          ? (lBoard.inCheck ? findKingSquare(fen, turn) : null)
          : inMates
            ? (mBoard?.inCheck ? findKingSquare(fen, turn) : null)
            : inViewer
              ? ((vBoard ? vBoard.inCheck : Boolean(vNode?.inCheck)) ? findKingSquare(fen, turn) : null)
              : (gameInCheck ? findKingSquare(fen, turn) : null);
  const boardOrientation = inPuzzles ? puzzleOrientation : inOpenings ? trainerOrientation : inEndgames ? endgameOrientation : lBoard ? lBoard.orientation : inMates ? mates.orientation : inViewer ? viewer.orientation : orientation;
  const showArrowsToggle = (view === 'game' && !activeCompetition) || allowViewerAnalysis;
  const activeSquareHighlights = useMemo(() => {
    const base = lBoard ? [...lBoard.squareHighlights] : [];
    if (intuitionSurface === 'none') return base.length > 0 ? base : undefined;
    for (const h of intuition.hintOutput.highlights) {
      if (!base.some((x) => x.square === h.square)) base.push(h);
    }
    if (intuition.scanOverlay) {
      for (const h of intuition.scanOverlay.highlights) {
        if (!base.some((x) => x.square === h.square)) base.push(h);
      }
    }
    return base.length > 0 ? base : undefined;
  }, [lBoard, intuitionSurface, intuition.hintOutput.highlights, intuition.scanOverlay]);
  const coachArrowsWithHints = useMemo(() => {
    if (!lBoard) return [];
    if (intuitionSurface !== 'coach' || intuition.hintOutput.arrows.length === 0) return lBoard.arrows;
    const merged = [...intuition.hintOutput.arrows];
    for (const a of lBoard.arrows) {
      if (!merged.some((m) => m.from === a.from && m.to === a.to)) merged.push(a);
    }
    return merged;
  }, [lBoard, intuitionSurface, intuition.hintOutput.arrows]);
  const engineName = (id?: string) => app.engines.find((e) => e.id === id)?.name ?? 'Moteur';

  const nameOf = (s: SideConfig) => {
    if (s.kind === 'human') {
      return playerProfile ? playerProfile.name : 'Vous';
    }
    if (s.personalityMeta) return s.personalityMeta.name;
    if (activeCompetition && s.targetElo !== undefined) {
      return activeCompetition.opponent.displayName;
    }
    return s.displayName ?? engineName(s.engineId);
  };

  const eloOf = (s: SideConfig): number | undefined => {
    if (s.kind === 'human') return playerProfile?.elo;
    return s.personalityMeta?.elo ?? s.targetElo ?? s.elo;
  };

  const currentPgnMeta: PgnMetadata = {
    event: activeCompetition
      ? 'Compétition SquareOne'
      : (settings.white.mysteryHidden || settings.black.mysteryHidden || settings.white.personalityText || settings.black.personalityText)
        ? 'Adversaire Mystère'
        : 'Partie SquareOne',
    white: nameOf(settings.white),
    black: nameOf(settings.black),
    ...(eloOf(settings.white) !== undefined ? { whiteElo: eloOf(settings.white) } : {}),
    ...(eloOf(settings.black) !== undefined ? { blackElo: eloOf(settings.black) } : {}),
    result: app.status.result,
    ...(app.status.reason ? { reason: app.status.reason } : {}),
    ...(currentOpening ? { eco: currentOpening.eco, opening: currentOpening.name } : {}),
    baseMin: settings.baseMin,
    incSec: settings.incSec,
  };

  const downloadCurrentPgn = () => {
    const pgnText = formatAnnotatedPgn(game, currentPgnMeta);
    downloadPgnFile(pgnText, buildPgnFilename(currentPgnMeta));
  };

  const humanMatchColor: 'w' | 'b' | null =
    settings.white.kind === 'human' && settings.black.kind === 'engine'
      ? 'w'
      : settings.black.kind === 'human' && settings.white.kind === 'engine'
        ? 'b'
        : null;
  const resignSide: 'w' | 'b' = humanMatchColor ?? turn;

  const currentResultKey = app.status.result !== '*'
    ? `${game.startFen}:${game.moves.length}:${app.status.result}:${app.status.reason ?? ''}`
    : null;
  const showResultModal = !inPuzzles && !inLearn && !inMates && !inViewer
    && currentResultKey !== null
    && game.ply === game.moves.length
    && dismissedResultKey !== currentResultKey;
  const resultSummary = showResultModal
    ? describeGameResult({
        status: app.status,
        whiteName: nameOf(settings.white),
        blackName: nameOf(settings.black),
        humanColor: humanMatchColor,
        turnAtEnd: turnAt(game),
        usesClock: app.usesClock,
      })
    : null;

  const openAndStartReview = (targetGame?: GameState) => {
    if (currentResultKey) setDismissedResultKey(currentResultKey);
    setView('game');
    setGameTab('review');
    review.actions.startReview(targetGame);
  };

  const analyzeHistoryMatch = (record: CompetitionMatchRecord) => {
    if (!record.pgn) return;
    const loaded = fromPgn(record.pgn);
    if (!loaded) return;
    recordedHistoryMatchRef.current = matchCounterRef.current;
    setActiveCompetition(null);
    setOrientation(record.playerColor);
    actions.loadGame(loaded);
    openAndStartReview(loaded);
  };

  const reviewTargetColor: 'w' | 'b' = humanMatchColor ?? orientation;
  const reviewSrsExtraction = useMemo(() => {
    if (review.status !== 'done' || !review.report || game.moves.length === 0) return null;
    const oppSide = reviewTargetColor === 'w' ? settings.black : settings.white;
    return extractSrsFromGameReview({
      game,
      report: review.report,
      playerColor: reviewTargetColor,
      result: app.status.result,
      ...(currentOpening?.eco ? { openingEco: currentOpening.eco } : {}),
      ...(currentOpening?.name ? { openingName: currentOpening.name } : {}),
      opponentName: nameOf(oppSide),
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [review.status, review.report, game, reviewTargetColor, app.status.result, currentOpening, settings.white, settings.black, playerProfile]);

  // Alimente automatiquement la Cartographie des faiblesses à la fin d'un Bilan Stockfish
  useEffect(() => {
    if (!reviewSrsExtraction) return;
    const fp = reviewSrsExtraction.sample.sampleFingerprint;
    if (recordedWeaknessFpRef.current === fp) return;
    recordedWeaknessFpRef.current = fp;
    void learn.srs.actions.recordSample(reviewSrsExtraction.sample);
  }, [reviewSrsExtraction, learn.srs.actions]);

  const coachSrsCandidate = useMemo(() => {
    const fb = learn.coach.activeFeedback;
    if (!fb) return null;
    return extractSrsCardFromCoachFeedback({
      feedback: fb,
      opponentName: `Coach (${learn.coach.coachStrength === 'max' ? 'Max' : learn.coach.coachStrength})`,
    });
  }, [learn.coach.activeFeedback, learn.coach.coachStrength]);

  const coachSrsAlreadySaved = useMemo(() => {
    if (!coachSrsCandidate) return false;
    const fp = computeSrsFingerprint(coachSrsCandidate.fenBefore, coachSrsCandidate.mistakeUci);
    return learn.srs.cards.some((c) => c.fingerprint === fp);
  }, [coachSrsCandidate, learn.srs.cards]);

  const reviewEvalPly = !app.analysisOn && view === 'game' ? review.report?.plies[game.ply] : null;
  const effectiveEvalView = reviewEvalPly?.score
    ? { score: reviewEvalPly.score, turn: reviewEvalPly.turn }
    : app.evalView;

  const clockMs = (side: 'w' | 'b') => (app.usesClock ? remaining(app.clock, side, app.now) : 0);
  const top = orientation === 'w' ? 'b' : 'w';
  const bottom = orientation === 'w' ? 'w' : 'b';

  const bar = (side: 'w' | 'b') => {
    const sc = side === 'w' ? settings.white : settings.black;
    const isMysteryHidden = Boolean(sc.mysteryHidden) && app.phase !== 'over';
    return (
      <PlayerBanner
        name={nameOf(sc)}
        side={side}
        kind={sc.kind}
        active={app.phase === 'running' && turn === side}
        ms={clockMs(side)}
        showClock={app.usesClock && app.phase !== 'idle'}
        thinking={app.thinking === (side === 'w' ? 'white' : 'black')}
        elo={eloOf(sc)}
        personalityMeta={sc.personalityMeta}
        mysteryHidden={isMysteryHidden}
        onInspectMeta={setInspectedMeta}
      />
    );
  };

  const liveMatchActive = app.phase === 'running' || app.phase === 'paused' || app.phase === 'starting';

  return (
    <div className={`app ${inViewer ? 'viewer-wide' : ''} ${inStudio ? 'studio-full' : ''}`}>
      <nav className="sidebar" aria-label="Navigation">
        <div className="wordmark">
          <span className="mark" aria-hidden><Icon name="game" size={18} /></span>
          <span>SquareOne</span>
        </div>

        <div className="sidebar-section">
          <button type="button" className={view === 'game' ? 'on' : ''} onClick={() => setView('game')} aria-current={view === 'game' || undefined}>
            <Icon name="game" size={17} />Partie
          </button>
          <button type="button" className={view === 'studio' ? 'on' : ''} onClick={() => setView('studio')} aria-current={view === 'studio' || undefined}>
            <Icon name="users" size={17} />Personnalités
          </button>
          <button type="button" className={view === 'competition' ? 'on' : ''} onClick={() => setView('competition')} aria-current={view === 'competition' || undefined}>
            <Icon name="trophy" size={17} />Compétition
          </button>
        </div>

        <div className="sidebar-divider" />

        <div className="sidebar-section">
          <button type="button" className={view === 'learn' ? 'on' : ''} onClick={() => setView('learn')} aria-current={view === 'learn' || undefined}>
            <Icon name="learn" size={17} />Apprendre
            {learn.srs.dueCount > 0 && (
              <span className="chip small mono" style={{ marginLeft: 'auto', padding: '1px 6px' }}>
                {learn.srs.dueCount}
              </span>
            )}
          </button>
          <button type="button" className={view === 'viewer' ? 'on' : ''} onClick={() => setView('viewer')} aria-current={view === 'viewer' || undefined}>
            <Icon name="database" size={17} />Bases
          </button>
          <button type="button" className={view === 'mates' ? 'on' : ''} onClick={() => setView('mates')} aria-current={view === 'mates' || undefined}>
            <Icon name="crown" size={17} />Mats
          </button>
          <button type="button" className={view === 'puzzles' ? 'on' : ''} onClick={() => setView('puzzles')} aria-current={view === 'puzzles' || undefined}>
            <Icon name="puzzle" size={17} />Problèmes
          </button>
        </div>

        <span className="spacer" />

        <div className="sidebar-section">
          <button type="button" onClick={() => setShowEngines(true)}>
            <Icon name="engine" size={17} />Moteurs
          </button>
          <button type="button" onClick={() => setShowSettings(true)}>
            <Icon name="settings" size={17} />Paramètres
          </button>
          <button type="button" onClick={() => setShowPgn(true)}>
            <Icon name="pgn" size={17} />PGN / FEN
          </button>
        </div>
      </nav>

      {inStudio ? (
        <main className="studio-stage">
          <PersonalityGalleryView
            engines={app.engines}
            duels={playerProfile?.duels ?? {}}
            onChallengeOfficial={challengeOfficial}
            onUseCustom={(engineId, personality, side) => {
              setActiveCompetition(null);
              const engName = engineName(engineId);
              const nextSide: SideConfig = {
                kind: 'engine',
                engineId,
                personality,
                displayName: `${engName} · ${personality.replace(/\.txt$/i, '')}`,
              };
              const nextSettings: GameSettings = { ...settings, [side]: nextSide };
              app.setSettings(nextSettings);
              setView('game');
              setGameTab('match');
            }}
          />
        </main>
      ) : (
        <>
          <main className="center">
            {app.error && (
              <div className="banner err" role="alert">
                <span>{app.error}</span>
                <button type="button" onClick={() => app.setError(null)} aria-label="Fermer">
                  <Icon name="close" size={16} />
                </button>
              </div>
            )}
            {view === 'game' && pvPreview.preview && (
              <div className="banner" role="status" aria-live="polite" style={{ gap: 8, justifyContent: 'space-between', flexWrap: 'wrap' }}>
                <span className="small">
                  <strong>Aperçu variante</strong> · {pvPreview.preview.title}{' '}
                  <span className="mono muted">
                    ({pvPreview.preview.stepIndex}/{pvPreview.preview.steps.length})
                  </span>
                </span>
                <div className="row" style={{ gap: 4 }}>
                  <button type="button" className="btn-compact" disabled={pvPreview.preview.stepIndex <= 0} onClick={pvPreview.actions.firstStep} title="Début de variante">
                    <Icon name="first" size={13} />
                  </button>
                  <button type="button" className="btn-compact" disabled={pvPreview.preview.stepIndex <= 0} onClick={pvPreview.actions.prevStep} title="Coup précédent (←)">
                    <Icon name="prev" size={13} />
                  </button>
                  <button type="button" className="btn-compact primary" onClick={pvPreview.actions.toggleAutoPlay} title={pvPreview.preview.autoPlaying ? 'Pause' : 'Lire jusqu’au bout'}>
                    <Icon name={pvPreview.preview.autoPlaying ? 'pause' : 'play'} size={12} />
                  </button>
                  <button type="button" className="btn-compact" disabled={pvPreview.preview.stepIndex >= pvPreview.preview.steps.length} onClick={pvPreview.actions.nextStep} title="Coup suivant (→)">
                    <Icon name="next" size={13} />
                  </button>
                  <button type="button" className="btn-compact" disabled={pvPreview.preview.stepIndex >= pvPreview.preview.steps.length} onClick={pvPreview.actions.lastStep} title="Fin de variante">
                    <Icon name="last" size={13} />
                  </button>
                  <button type="button" className="btn-compact" onClick={pvPreview.actions.closePreview} title="Revenir à la partie (Échap)">
                    <Icon name="close" size={13} /> Retour
                  </button>
                </div>
              </div>
            )}
            <div className="board-wrap">
              {!inPuzzles &&
                !inOpenings &&
                !inEndgames &&
                !inMates &&
                (!inViewer || allowViewerAnalysis) &&
                !(intuitionSurface !== 'none' && intuition.prefs.hideEvalBar) && (
                  <EvalBar score={effectiveEvalView?.score ?? null} turn={effectiveEvalView?.turn ?? turn} orientation={boardOrientation} />
                )}
              {inEndgames && endgames.assistMode !== 'none' && <EvalBar score={endgames.lastEval?.score ?? null} turn={endgames.lastEval?.turn ?? turn} orientation={boardOrientation} />}
              <div className="board-col">
                {intuitionSurface !== 'none' && (
                  <IntuitionStrip
                    hasEngine={app.engines.length > 0}
                    isHumanTurn={intuition.isHumanTurn}
                    probing={intuition.probing}
                    liveSignalsEnabled={intuition.prefs.liveSignalsEnabled}
                    sharpness={intuition.sharpness}
                    opponentSlip={intuition.opponentSlip}
                    hintLevel={intuition.hintLevel}
                    hintOutput={intuition.hintOutput}
                    hintLoading={intuition.hintLoading}
                    scanActive={intuition.scanActive}
                    scanOverlay={intuition.scanOverlay}
                    hideEvalBar={intuition.prefs.hideEvalBar}
                    onToggleHideEvalBar={() => intuition.updatePrefs({ hideEvalBar: !intuition.prefs.hideEvalBar })}
                    onAdvanceHint={intuition.advanceHint}
                    onClearHint={intuition.clearHint}
                  />
                )}
                {inPuzzles ? (
                  <PlayerBanner
                    name={puzzles.session ? `Adversaire #${puzzles.session.puzzle.id}` : 'Adversaire'}
                    side={boardOrientation === 'w' ? 'b' : 'w'}
                    kind="engine"
                    active={false}
                    ms={0}
                    showClock={false}
                    thinking={false}
                    elo={puzzles.session?.puzzle.rating}
                  />
                ) : inOpenings ? (
                  <PlayerBanner
                    name={trainer.session ? `${trainer.session.opening.name} (${trainer.session.opening.eco})` : 'Apprentissage des ouvertures'}
                    side={boardOrientation === 'w' ? 'b' : 'w'}
                    kind="engine"
                    active={false}
                    ms={0}
                    showClock={false}
                    thinking={false}
                  />
                ) : inEndgames ? (
                  <PlayerBanner
                    name={`${endgames.engineId ? engineName(endgames.engineId) : 'Adversaire (manuel)'}${endgames.engineId && endgames.strength !== 'max' ? ` · ${endgames.strength}` : ''}${endgames.session ? ` · ${endgames.session.preset.shortLabel}` : ''}`}
                    side={boardOrientation === 'w' ? 'b' : 'w'}
                    kind={endgames.engineId ? 'engine' : 'human'}
                    active={endgames.opponentThinking}
                    ms={0}
                    showClock={false}
                    thinking={endgames.opponentThinking}
                  />
                ) : lBoard ? (
                  <PlayerBanner
                    name={lBoard.topBannerTitle}
                    side={boardOrientation === 'w' ? 'b' : 'w'}
                    kind="engine"
                    active={false}
                    ms={0}
                    showClock={false}
                    thinking={false}
                  />
                ) : inMates ? (
                  <PlayerBanner
                    name={
                      mMystery
                        ? 'Adversaire (camp perdant)'
                        : mates.tree
                          ? (boardOrientation === 'w' ? mates.tree.game.summary.black : mates.tree.game.summary.white)
                          : 'Mats de la base'
                    }
                    side={boardOrientation === 'w' ? 'b' : 'w'}
                    kind="human"
                    active={false}
                    ms={0}
                    showClock={false}
                    thinking={false}
                    elo={
                      !mMystery && mates.tree
                        ? (boardOrientation === 'w' ? mates.tree.game.summary.blackElo : mates.tree.game.summary.whiteElo) || undefined
                        : undefined
                    }
                  />
                ) : inViewer ? (
                  <PlayerBanner
                    name={
                      vMystery
                        ? 'Position mystère — Adversaire'
                        : viewer.tree
                          ? (boardOrientation === 'w' ? viewer.tree.game.summary.black : viewer.tree.game.summary.white)
                          : 'Base de parties'
                    }
                    side={boardOrientation === 'w' ? 'b' : 'w'}
                    kind="human"
                    active={false}
                    ms={0}
                    showClock={false}
                    thinking={false}
                    elo={
                      !vMystery && viewer.tree
                        ? (boardOrientation === 'w' ? viewer.tree.game.summary.blackElo : viewer.tree.game.summary.whiteElo) || undefined
                        : undefined
                    }
                  />
                ) : bar(top)}

                <ChessBoardContainer
                  mode={mode} onModeChange={setMode} themeId={themeId} onThemeChange={changeTheme}
                  pieceStyleId={pieceStyleId} onPieceStyleChange={changePieceStyle}
                  pieceModel2dId={pieceModel2dId} onPieceModel2dChange={changePieceModel2d}
                  pieceModelId={pieceModelId} onPieceModelChange={changePieceModel}
                  arrowsEnabled={app.showArrows}
                  onToggleArrows={showArrowsToggle ? () => app.setShowArrows(!app.showArrows) : undefined}
                  scanActive={intuition.scanActive}
                  onToggleScan={intuitionSurface !== 'none' ? intuition.toggleScanPinned : undefined}
                  onFlip={() => {
                    if (inPuzzles) {
                      const pid = puzzles.session?.puzzle.id ?? null;
                      if (pid) setPuzzleFlipId((cur) => (cur === pid ? null : pid));
                    } else if (inOpenings) {
                      setTrainerFlipped((cur) => !cur);
                    } else if (inEndgames) {
                      setEndgameFlipped((cur) => !cur);
                    } else if (lBoard) {
                      lBoard.onFlip();
                    } else if (inMates) {
                      mates.actions.toggleFlip();
                    } else if (inViewer) {
                      viewer.setOrientation((cur) => (cur === 'w' ? 'b' : 'w'));
                    } else {
                      setOrientation(orientation === 'w' ? 'b' : 'w');
                    }
                  }}
                  fen={fen} orientation={boardOrientation} lastMove={lastMove} checkSquare={checkSquare}
                  arrows={inPuzzles ? (pBoard?.arrows ?? []) : inOpenings ? (tBoard?.arrows ?? []) : inEndgames ? (eBoard?.arrows ?? []) : lBoard ? coachArrowsWithHints : inMates ? (mBoard?.arrows ?? []) : inViewer ? (vBoard ? vBoard.arrows : app.arrows) : gameArrows}
                  squareHighlights={activeSquareHighlights}
                  interactive={inPuzzles ? Boolean(pBoard?.interactive) : inOpenings ? Boolean(tBoard?.interactive) : inEndgames ? Boolean(eBoard?.interactive) : lBoard ? lBoard.interactive : inMates ? Boolean(mBoard?.interactive) : inViewer ? Boolean(vBoard?.interactive) : (!activePvOverlay && app.humanSide !== null && !app.moveChecking && !app.pendingMoveWarning)}
                  humanSide={inPuzzles ? (pBoard?.humanSide ?? null) : inOpenings ? (tBoard?.humanSide ?? null) : inEndgames ? (eBoard?.humanSide ?? null) : lBoard ? lBoard.humanSide : inMates ? (mBoard?.humanSide ?? null) : inViewer ? (vBoard?.humanSide ?? null) : app.humanSide}
                  legalTargets={inPuzzles ? (pBoard?.legalTargets ?? (() => [])) : inOpenings ? (tBoard?.legalTargets ?? (() => [])) : inEndgames ? (eBoard?.legalTargets ?? (() => [])) : lBoard ? lBoard.legalTargets : inMates ? (mBoard?.legalTargets ?? (() => [])) : inViewer ? (vBoard?.legalTargets ?? (() => [])) : app.helpers.legalTargets}
                  needsPromotion={inPuzzles ? (pBoard?.needsPromotion ?? (() => false)) : inOpenings ? (tBoard?.needsPromotion ?? (() => false)) : inEndgames ? (eBoard?.needsPromotion ?? (() => false)) : lBoard ? lBoard.needsPromotion : inMates ? (mBoard?.needsPromotion ?? (() => false)) : inViewer ? (vBoard?.needsPromotion ?? (() => false)) : app.helpers.needsPromotion}
                  onMove={inPuzzles ? puzzles.actions.playMove : inOpenings ? trainer.actions.playMove : inEndgames ? endgames.actions.playMove : lBoard ? lBoard.onMove : inMates ? mates.actions.playMove : inViewer ? viewer.actions.playGuessMove : actions.humanMove}
                />

                {inPuzzles ? (
                  <PlayerBanner
                    name={puzzles.session ? (puzzles.session.playerColor === 'w' ? 'Vous (Blancs)' : 'Vous (Noirs)') : 'Mode Problèmes'}
                    side={boardOrientation}
                    kind="human"
                    active={Boolean(pBoard?.interactive)}
                    ms={0}
                    showClock={false}
                    thinking={false}
                    elo={puzzles.progress.rating}
                  />
                ) : inOpenings ? (
                  <PlayerBanner
                    name={`${trainer.side === 'both' ? 'Vous (Blancs & Noirs)' : trainer.side === 'w' ? 'Vous (Blancs)' : 'Vous (Noirs)'} · ${trainer.mode === 'guided' ? 'Guidé' : 'Test'}`}
                    side={boardOrientation}
                    kind="human"
                    active={Boolean(tBoard?.interactive)}
                    ms={0}
                    showClock={false}
                    thinking={false}
                  />
                ) : inEndgames ? (
                  <PlayerBanner
                    name={`${endgames.session ? (endgames.session.playerColor === 'w' ? 'Vous (Blancs)' : 'Vous (Noirs)') : 'Mode Finales'} · ${endgames.assistMode === 'guided' ? 'Guidé' : endgames.assistMode === 'on-demand' ? 'Indice à la demande' : 'Sans aide'}`}
                    side={boardOrientation}
                    kind="human"
                    active={Boolean(eBoard?.interactive)}
                    ms={0}
                    showClock={false}
                    thinking={false}
                  />
                ) : lBoard ? (
                  <PlayerBanner
                    name={lBoard.bottomBannerTitle}
                    side={boardOrientation}
                    kind="human"
                    active={lBoard.interactive}
                    ms={0}
                    showClock={false}
                    thinking={false}
                  />
                ) : inMates ? (
                  <PlayerBanner
                    name={
                      mMystery
                        ? `Vous — Côté vainqueur (${boardOrientation === 'w' ? 'Blancs' : 'Noirs'})`
                        : mates.tree
                          ? (boardOrientation === 'w' ? mates.tree.game.summary.white : mates.tree.game.summary.black)
                          : 'Tirez un mat pour commencer'
                    }
                    side={boardOrientation}
                    kind="human"
                    active={Boolean(mBoard?.interactive)}
                    ms={0}
                    showClock={false}
                    thinking={false}
                    elo={
                      !mMystery && mates.tree
                        ? (boardOrientation === 'w' ? mates.tree.game.summary.whiteElo : mates.tree.game.summary.blackElo) || undefined
                        : undefined
                    }
                  />
                ) : inViewer ? (
                  <PlayerBanner
                    name={
                      vMystery
                        ? `À vous de jouer (${boardOrientation === 'w' ? 'Blancs' : 'Noirs'})`
                        : viewer.tree
                          ? (boardOrientation === 'w' ? viewer.tree.game.summary.white : viewer.tree.game.summary.black)
                          : 'Sélectionnez une partie'
                    }
                    side={boardOrientation}
                    kind="human"
                    active={Boolean(vBoard?.interactive)}
                    ms={0}
                    showClock={false}
                    thinking={false}
                    elo={
                      !vMystery && viewer.tree
                        ? (boardOrientation === 'w' ? viewer.tree.game.summary.whiteElo : viewer.tree.game.summary.blackElo) || undefined
                        : undefined
                    }
                  />
                ) : bar(bottom)}

                {!inPuzzles && !inLearn && !inMates && !inViewer && (
                  <MoveConfirmOverlay
                    checking={app.moveChecking}
                    warning={app.pendingMoveWarning}
                    engineLabel={app.advisorEngineId ? engineName(app.advisorEngineId) : 'Stockfish'}
                    onCancel={actions.cancelPendingMove}
                    onConfirm={actions.confirmPendingMove}
                  />
                )}
                {resultSummary && (
                  <GameResultModal
                    summary={resultSummary}
                    movesCount={Math.ceil(game.moves.length / 2)}
                    {...(currentOpening?.name ? { openingName: currentOpening.name } : {})}
                    canReplay={!activeCompetition}
                    onClose={() => setDismissedResultKey(currentResultKey)}
                    onReplay={() => startStandardGame()}
                    {...(game.moves.length > 0 ? {
                      onAnalyze: () => openAndStartReview(),
                      onDownloadPgn: downloadCurrentPgn,
                    } : {})}
                  />
                )}
              </div>
            </div>
          </main>

          <aside className="right">
            {aiAllowedHere && (
              <AiLiveCommentaryBar
                available={ai.isAvailable}
                voiceAvailable={ai.voiceAvailable}
                autoSpeakEnabled={ai.autoSpeakEnabled}
                onToggleAutoSpeak={ai.setAutoSpeakEnabled}
                coachPersonaId={ai.coachPersonaId}
                onCoachPersonaChange={ai.setCoachPersonaId}
                commentary={ai.liveCommentary}
                speaking={ai.speaking}
                onSpeak={ai.speakText}
                onStopSpeaking={ai.stopSpeaking}
                onOpenChat={() => setAiChatOpen(true)}
                showCommentButton={view === 'game' && !activeCompetition}
                canRequestCommentary={canRequestGameCommentary}
                pausedForCommentary={pausedForAiCommentary}
                onRequestCommentary={handleRequestGameCommentary}
                onCancelCommentary={handleCancelOrCloseCommentary}
                onCloseCommentary={handleCancelOrCloseCommentary}
                onResumeGame={resumeIfPausedForCommentary}
              />
            )}
            {view === 'game' ? (
              <>
                <div className="right-tabs">
                  <div className="right-tabs-bar" role="tablist" aria-label="Panneaux de partie">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={gameTab === 'match'}
                      className={gameTab === 'match' ? 'on' : ''}
                      onClick={() => setGameTab('match')}
                    >
                      Match
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={gameTab === 'moves'}
                      className={gameTab === 'moves' ? 'on' : ''}
                      onClick={() => setGameTab('moves')}
                      title="Coups & Analyse continue"
                    >
                      Coups
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={gameTab === 'review'}
                      className={gameTab === 'review' ? 'on' : ''}
                      onClick={() => setGameTab('review')}
                      title="Bilan Stockfish & Erreurs"
                    >
                      Bilan
                      {(review.status === 'running' || review.report) && <span className="tab-dot" aria-hidden />}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={gameTab === 'advisor'}
                      className={gameTab === 'advisor' ? 'on' : ''}
                      onClick={() => setGameTab('advisor')}
                    >
                      Conseil
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={gameTab === 'history'}
                      className={gameTab === 'history' ? 'on' : ''}
                      onClick={() => setGameTab('history')}
                      title="Elo & Historique des parties"
                    >
                      Elo
                    </button>
                  </div>

                  {liveMatchActive && (
                    <div className="live-match-strip" aria-label="Contrôles de la partie en cours">
                      {(app.phase === 'running' || app.phase === 'paused') && (
                        <button type="button" onClick={actions.togglePause}>
                          <Icon name={app.phase === 'paused' ? 'play' : 'pause'} size={14} />
                          {app.phase === 'paused' ? 'Reprendre' : 'Pause'}
                        </button>
                      )}
                      <button type="button" onClick={actions.undoMove} disabled={app.phase === 'starting'}>
                        <Icon name="undo" size={14} /> Annuler
                      </button>
                      {app.phase === 'running' && (
                        <button type="button" onClick={() => actions.resign(resignSide)}>
                          <Icon name="flag" size={14} /> Abandonner
                        </button>
                      )}
                      <button type="button" onClick={() => { setActiveCompetition(null); actions.stopGame(); }}>
                        <Icon name="stop" size={14} /> Arrêter
                      </button>
                    </div>
                  )}
                </div>

                {gameTab === 'match' ? (
                  <NewGameControls
                    engines={app.engines}
                    officialPersonalities={app.officialPersonalities}
                    duels={playerProfile?.duels ?? {}}
                    settings={settings}
                    onSettings={app.setSettings}
                    phase={app.phase}
                    onStart={startStandardGame}
                    onPause={actions.togglePause}
                    onStop={() => { setActiveCompetition(null); actions.stopGame(); }}
                    onUndo={actions.undoMove}
                    onResign={() => actions.resign(resignSide)}
                    onOpenEngines={() => setShowEngines(true)}
                    booksConfig={app.booksConfig}
                    onInspectMeta={setInspectedMeta}
                  />
                ) : gameTab === 'moves' ? (
                  <>
                    <MoveHistoryPanel
                      game={game}
                      status={app.status}
                      opening={currentOpening}
                      annotations={review.movesByPly}
                      onGoto={actions.gotoPly}
                      onDownloadPgn={game.moves.length > 0 ? downloadCurrentPgn : undefined}
                      onOpenReview={game.moves.length > 0 ? () => openAndStartReview() : undefined}
                    />
                    <AnalysisPanel
                      engines={app.engines} on={app.analysisOn} onToggle={app.setAnalysisOn} engineId={app.analyzerEngineId}
                      onEngine={app.setAnalyzerEngineId} multipv={app.multipv} onMultipv={app.setMultipv}
                      arrows={app.showArrows} onArrows={app.setShowArrows} lines={app.lines}
                    />
                  </>
                ) : gameTab === 'review' ? (
                  <>
                    <GameReviewPanel
                      engines={app.engines}
                      engineId={review.engineId}
                      onEngineChange={review.setEngineId}
                      timePerPlyMs={review.timePerPlyMs}
                      onTimePerPlyChange={review.setTimePerPlyMs}
                      multipv={review.multipv}
                      onMultipvChange={review.setMultipv}
                      status={review.status}
                      progress={review.progress}
                      error={review.error}
                      report={review.report}
                      movesByPly={review.movesByPly}
                      game={game}
                      pgnMetadata={currentPgnMeta}
                      whiteName={nameOf(settings.white)}
                      blackName={nameOf(settings.black)}
                      activePreview={pvPreview.preview}
                      onOpenPreview={pvPreview.actions.openPreview}
                      onGotoPreviewStep={pvPreview.actions.gotoStep}
                      onTogglePreviewAutoPlay={pvPreview.actions.toggleAutoPlay}
                      onClosePreview={pvPreview.actions.closePreview}
                      onStart={() => review.actions.startReview()}
                      onStop={review.actions.stopReview}
                      onGotoPly={actions.gotoPly}
                      onOpenEngines={() => setShowEngines(true)}
                      srsCandidateCount={reviewSrsExtraction?.cards.length ?? 0}
                      srsNotice={srsNotice?.forKey === gameKey ? srsNotice.text : null}
                      onImportToSrs={() => {
                        if (!reviewSrsExtraction || reviewSrsExtraction.cards.length === 0) return;
                        void learn.srs.actions.addCards(reviewSrsExtraction.cards).then((res) => {
                          setSrsNotice({
                            forKey: gameKey,
                            text:
                              res.addedCount > 0
                                ? `${res.addedCount} flashcard${res.addedCount > 1 ? 's' : ''} ajoutée${res.addedCount > 1 ? 's' : ''} aux Révisions SRS${res.skippedCount > 0 ? ` (${res.skippedCount} déjà présente${res.skippedCount > 1 ? 's' : ''})` : ''}.`
                                : 'Ces erreurs figurent déjà dans votre deck SRS.',
                          });
                        });
                      }}
                      onOpenSrsHub={() => {
                        setView('learn');
                        setLearnTab('srs');
                      }}
                      aiAvailable={ai.isAvailable && !activeCompetition}
                      aiVoiceAvailable={ai.voiceAvailable && !activeCompetition}
                      aiAutoSpeak={ai.autoSpeakEnabled}
                      aiSpeaking={ai.speaking}
                      coachPersonaId={ai.coachPersonaId}
                      coachPersonaName={ai.coachPersona?.name ?? null}
                      onSpeakAi={ai.speakText}
                      onStopAiSpeaking={ai.stopSpeaking}
                      onAskAiCoach={ai.askCoach}
                    />
                    {game.moves.length > 0 && (
                      <MoveHistoryPanel
                        game={game}
                        status={app.status}
                        opening={currentOpening}
                        annotations={review.movesByPly}
                        onGoto={actions.gotoPly}
                        onDownloadPgn={downloadCurrentPgn}
                      />
                    )}
                  </>
                ) : gameTab === 'history' ? (
                  <PlayerHistoryPanel
                    profile={playerProfile}
                    onReplayPgn={replayHistoryMatch}
                    onAnalyzePgn={analyzeHistoryMatch}
                  />
                ) : (
                  <AdvisorPanel
                    engines={app.engines}
                    engineId={app.advisorEngineId}
                    onEngine={app.setAdvisorEngineId}
                    moveCheck={app.moveCheckEnabled}
                    onMoveCheck={app.setMoveCheckEnabled}
                    disabled={Boolean(activeCompetition) || app.status.result !== '*'}
                    canPlayHint={app.humanSide !== null && !activeCompetition}
                    currentFen={fenAt(game)}
                    currentPly={game.ply}
                    prefs={intuition.prefs}
                    onUpdatePrefs={intuition.updatePrefs}
                    hintLevel={intuition.hintLevel}
                    hintOutput={intuition.hintOutput}
                    hintLoading={intuition.hintLoading}
                    sharpness={intuition.sharpness}
                    opponentSlip={intuition.opponentSlip}
                    scanActive={intuition.scanActive}
                    onToggleScan={intuition.toggleScanPinned}
                    onSetHintLevel={intuition.setCascadingHintLevel}
                    onClearHint={intuition.clearHint}
                    onPlayHint={(uci) => actions.humanMove({
                      from: uci.slice(0, 2),
                      to: uci.slice(2, 4),
                      ...(uci[4] ? { promotion: uci[4] as 'q' | 'r' | 'b' | 'n' } : {}),
                    })}
                    activePreview={pvPreview.preview}
                    onOpenPreview={pvPreview.actions.openPreview}
                    onGotoPreviewStep={pvPreview.actions.gotoStep}
                    onTogglePreviewAutoPlay={pvPreview.actions.toggleAutoPlay}
                    onClosePreview={pvPreview.actions.closePreview}
                  />
                )}
              </>
            ) : view === 'mates' ? (
              <MateTrainerPanel
                database={mates.database}
                recent={mates.recent}
                movesBeforeMate={mates.movesBeforeMate}
                filter={mates.filter}
                tree={mates.tree}
                session={mates.session}
                stats={mates.stats}
                matesSolved={mates.matesSolved}
                hintSquare={mBoard?.hintSquare ?? null}
                loadingDb={mates.loadingDb}
                loadingNext={mates.loadingNext}
                error={mates.error}
                onDismissError={() => mates.setError(null)}
                onOpenDatabase={(fp) => void mates.actions.openDatabase(fp)}
                onMovesBeforeMateChange={mates.actions.setMovesBeforeMate}
                onFilterChange={mates.setFilter}
                onNextMate={(n, f) => void mates.actions.nextMate(n, f)}
                onHint={mates.actions.hint}
                onReveal={mates.actions.reveal}
                onRetry={mates.actions.retry}
                onResetStats={mates.actions.resetStats}
                onOpenInViewer={(idx) => {
                  setView('viewer');
                  void viewer.actions.loadGame(idx);
                }}
                onAnalyzeGame={(mateTree) => {
                  const lastId = mateTree.mainline[mateTree.mainline.length - 1] ?? 'root';
                  const fullState = treeToGameState(mateTree, lastId);
                  setActiveCompetition(null);
                  setOrientation(mates.orientation);
                  actions.loadGame(fullState);
                  setView('game');
                  setGameTab('moves');
                }}
              />
            ) : view === 'viewer' ? (
              <>
                <GameViewerPanel
                  database={viewer.database}
                  recent={viewer.recent}
                  filter={viewer.filter}
                  pageData={viewer.pageData}
                  tree={viewer.tree}
                  currentFen={vFen}
                  loadingDb={viewer.loadingDb}
                  loadingList={viewer.loadingList}
                  loadingGame={viewer.loadingGame}
                  error={viewer.error}
                  onDismissError={() => viewer.setError(null)}
                  onOpenDatabase={(fp) => void viewer.actions.openDatabase(fp)}
                  onApplyFilter={viewer.actions.applyFilter}
                  onSelectGame={(idx) => void viewer.actions.loadGame(idx)}
                  onPickRandom={() => void viewer.actions.pickRandomGame()}
                  onStepGame={viewer.actions.stepGame}
                  onPlayFromPosition={() => {
                    if (viewer.currentGameState) {
                      setActiveCompetition(null);
                      actions.loadGame(viewer.currentGameState);
                      setView('game');
                      setGameTab('moves');
                    }
                  }}
                >
                  {viewer.database.loaded && (
                    <GuessMoveControls
                      mode={viewer.viewerMode}
                      sideChoice={viewer.guessSideChoice}
                      startPly={viewer.guessStartPly}
                      session={viewer.guessSession}
                      tree={viewer.tree}
                      hintSquare={vBoard?.hintSquare ?? null}
                      loading={viewer.loadingGame}
                      onModeChange={viewer.actions.changeViewerMode}
                      onSideChoiceChange={viewer.setGuessSideChoice}
                      onStartPlyChange={viewer.setGuessStartPly}
                      onStartGuessOnCurrent={viewer.actions.startGuessOnCurrent}
                      onStartRandomGuess={() => void viewer.actions.startRandomGuess()}
                      onHint={viewer.actions.hintGuess}
                      onReveal={viewer.actions.revealGuess}
                      onViewFullGame={() => viewer.actions.changeViewerMode('browse')}
                      hasToleranceEngine={viewer.hasToleranceEngine}
                      engineTolerance={viewer.engineTolerance}
                      verifyingGuess={viewer.verifyingGuess}
                      onEngineToleranceChange={viewer.setEngineTolerance}
                    />
                  )}
                </GameViewerPanel>
                {viewer.tree && (
                  <AnnotatedMoveList
                    tree={viewer.tree}
                    currentNodeId={viewer.guessSession && viewer.viewerMode !== 'browse' ? viewer.guessSession.currentNodeId : viewer.currentNodeId}
                    autoPlay={viewer.autoPlay}
                    autoPlayMs={viewer.autoPlayMs}
                    maxVisibleMainlinePly={viewer.guessMaxVisiblePly}
                    hideVariations={viewer.viewerMode !== 'browse' && viewer.guessSession?.status === 'playing'}
                    onSelectNode={(nid) => { if (viewer.viewerMode === 'browse') viewer.actions.gotoNode(nid); }}
                    onFirst={viewer.actions.first}
                    onPrev={viewer.actions.prev}
                    onNext={viewer.actions.next}
                    onLast={viewer.actions.last}
                    onToggleAutoPlay={() => viewer.setAutoPlay((v) => !v)}
                    onAutoPlayMsChange={viewer.setAutoPlayMs}
                  />
                )}
                {allowViewerAnalysis && (
                  <AnalysisPanel
                    engines={app.engines} on={app.analysisOn} onToggle={app.setAnalysisOn} engineId={app.analyzerEngineId}
                    onEngine={app.setAnalyzerEngineId} multipv={app.multipv} onMultipv={app.setMultipv}
                    arrows={app.showArrows} onArrows={app.setShowArrows} lines={app.lines}
                  />
                )}
              </>
            ) : view === 'learn' ? (
              <>
                <LearnSubNav active={learnTab} onChange={setLearnTab} srsDueCount={learn.srs.dueCount} />
                {learnTab === 'coach' ? (
                  <CoachModePanel
                    engines={app.engines}
                    game={learn.coach.game}
                    status={learn.coach.status}
                    currentOpening={learn.coach.currentOpening}
                    playerColor={learn.coach.playerColor}
                    coachStrength={learn.coach.coachStrength}
                    coachPersonaId={ai.coachPersonaId}
                    isHybridEngineActive={learn.coach.isHybridEngineActive}
                    opponentEngineId={learn.coach.opponentEngineId}
                    hasAnalystEngine={Boolean(learn.coach.analystEngineId)}
                    pauseOnMistake={learn.coach.pauseOnMistake}
                    feedbacks={learn.coach.feedbacks}
                    activeFeedback={learn.coach.activeFeedback}
                    evaluating={learn.coach.evaluating}
                    coachThinking={learn.coach.coachThinking}
                    waitingToContinue={learn.coach.waitingToContinue}
                    error={learn.coach.error}
                    activePreview={learn.coach.pvPreview.preview}
                    onOpenPreview={learn.coach.pvPreview.actions.openPreview}
                    onGotoPreviewStep={learn.coach.pvPreview.actions.gotoStep}
                    onTogglePreviewAutoPlay={learn.coach.pvPreview.actions.toggleAutoPlay}
                    onClosePreview={learn.coach.pvPreview.actions.closePreview}
                    onStartNew={learn.coach.actions.startNewSession}
                    onStrengthChange={learn.coach.actions.setCoachStrength}
                    onCoachPersonaChange={ai.setCoachPersonaId}
                    onEngineChange={learn.coach.actions.setOpponentEngineId}
                    onPauseOnMistakeChange={learn.coach.actions.setPauseOnMistake}
                    onContinue={learn.coach.actions.continueCoachTurn}
                    onUndo={learn.coach.actions.undoLastPlayerMove}
                    onSelectFeedbackPly={learn.coach.actions.selectFeedbackPly}
                    onDismissError={learn.coach.actions.dismissError}
                    onOpenEngines={() => setShowEngines(true)}
                    canRequestHint={intuition.isHumanTurn}
                    hintLevel={intuition.hintLevel}
                    hintOutput={intuition.hintOutput}
                    hintLoading={intuition.hintLoading}
                    onSetHintLevel={intuition.setCascadingHintLevel}
                    onClearHint={intuition.clearHint}
                    canSaveFeedbackToSrs={Boolean(coachSrsCandidate)}
                    feedbackSavedToSrs={coachSrsAlreadySaved}
                    onSaveFeedbackToSrs={() => {
                      if (coachSrsCandidate) {
                        void learn.srs.actions.addCards([coachSrsCandidate]);
                      }
                    }}
                    aiAvailable={ai.isAvailable}
                    aiVoiceAvailable={ai.voiceAvailable}
                    aiAutoSpeak={ai.autoSpeakEnabled}
                    aiSpeaking={ai.speaking}
                    onSpeakAi={ai.speakText}
                    onStopAiSpeaking={ai.stopSpeaking}
                    onAskAiCoach={ai.askCoach}
                  />
                ) : learnTab === 'srs' ? (
                  <SrsReviewPanel
                    subView={learn.srs.subView}
                    onSubViewChange={learn.srs.setSubView}
                    drillMode={learn.srs.drillMode}
                    onDrillModeChange={learn.srs.actions.changeDrillMode}
                    queueFilter={learn.srs.queueFilter}
                    onQueueFilterChange={learn.srs.actions.changeQueueFilter}
                    cards={learn.srs.cards}
                    queue={learn.srs.queue}
                    dueCount={learn.srs.dueCount}
                    loading={learn.srs.loading}
                    error={learn.srs.error}
                    currentCard={learn.srs.currentCard}
                    stage={learn.srs.stage}
                    stageStatus={learn.srs.stageStatus}
                    hintLevel={learn.srs.hintLevel}
                    feedback={learn.srs.feedback}
                    scheduledDaysResult={learn.srs.scheduledDaysResult}
                    waitingForPunishStep={learn.srs.waitingForPunishStep}
                    dashboard={learn.srs.dashboard}
                    onSelectCard={learn.srs.actions.selectCard}
                    onProceedToPunish={learn.srs.actions.proceedToPunishStage}
                    onRequestHint={learn.srs.actions.requestHint}
                    onReveal={learn.srs.actions.revealAnswer}
                    onNextCard={learn.srs.actions.nextCard}
                    onDeleteCard={(id) => void learn.srs.actions.removeCard(id)}
                    onDismissError={learn.srs.actions.dismissError}
                    onGoToCoach={() => setLearnTab('coach')}
                    onGoToReview={() => {
                      setView('game');
                      setGameTab('review');
                    }}
                    aiAvailable={ai.isAvailable}
                    aiVoiceAvailable={ai.voiceAvailable}
                    aiAutoSpeak={ai.autoSpeakEnabled}
                    aiSpeaking={ai.speaking}
                    onSpeakAi={ai.speakText}
                    onStopAiSpeaking={ai.stopSpeaking}
                    onAskAiCoach={ai.askCoach}
                  />
                ) : learnTab === 'tabiyas' ? (
                  <TabiyaSparringPanel
                    engines={app.engines}
                    subMode={learn.tabiyas.subMode}
                    onSubModeChange={learn.tabiyas.setSubMode}
                    activeTabiya={learn.tabiyas.activeTabiya}
                    playerColor={learn.tabiyas.playerColor}
                    strength={learn.tabiyas.strength}
                    onStrengthChange={learn.tabiyas.setStrength}
                    engineId={learn.tabiyas.engineId}
                    onEngineChange={learn.tabiyas.setEngineId}
                    showStructureHighlights={learn.tabiyas.showStructureHighlights}
                    onShowStructureHighlightsChange={learn.tabiyas.setShowStructureHighlights}
                    game={learn.tabiyas.game}
                    status={learn.tabiyas.status}
                    engineThinking={learn.tabiyas.engineThinking}
                    sideSwap={learn.tabiyas.sideSwap}
                    error={learn.tabiyas.error}
                    drawingFromDb={learn.tabiyas.drawingFromDb}
                    dbSourceNote={learn.tabiyas.dbSourceNote}
                    eloBand={learn.tabiyas.eloBand}
                    onEloBandChange={learn.tabiyas.setEloBand}
                    ecoFilter={learn.tabiyas.ecoFilter}
                    onEcoFilterChange={learn.tabiyas.setEcoFilter}
                    compilingTree={learn.tabiyas.compilingTree}
                    humanTree={learn.tabiyas.humanTree}
                    currentHumanNode={learn.tabiyas.currentHumanNode}
                    lastHumanMoveInfo={learn.tabiyas.lastHumanMoveInfo}
                    outOfTheoryMove={learn.tabiyas.outOfTheoryMove}
                    onSelectTabiya={learn.tabiyas.actions.selectTabiya}
                    onStartNewSide={learn.tabiyas.actions.startNewTabiyaSide}
                    onDrawRealTabiyaFromDb={() => void learn.tabiyas.actions.drawRealTabiyaFromDb()}
                    onCompileHumanTree={(side) => void learn.tabiyas.actions.compileHumanTree(side)}
                    onJumpToCriticalNode={learn.tabiyas.actions.jumpToCriticalNode}
                    onStartSideSwap={learn.tabiyas.actions.startTemporarySideSwap}
                    onResumeOriginalSide={learn.tabiyas.actions.resumeOriginalSideHere}
                    onRewindBeforeSideSwap={learn.tabiyas.actions.rewindBeforeSideSwap}
                    onDismissError={learn.tabiyas.actions.dismissError}
                    onOpenDatabases={() => setView('viewer')}
                    onOpenEngines={() => setShowEngines(true)}
                  />
                ) : learnTab === 'calculation' ? (
                  <BlindCalculationPanel
                    study={learn.calculation.study}
                    studyIdx={learn.calculation.studyIdx}
                    isCustom={learn.calculation.isCustom}
                    activeTitle={learn.calculation.activeTitle}
                    activePrompt={learn.calculation.activePrompt}
                    playerColor={learn.calculation.playerColor}
                    targetPlies={learn.calculation.targetPlies}
                    requireCandidates={learn.calculation.requireCandidates}
                    inputStage={learn.calculation.inputStage}
                    candidateChips={learn.calculation.candidateChips}
                    imaginedPlies={learn.calculation.imaginedPlies}
                    virtualSnap={learn.calculation.virtualSnap}
                    pieceFilter={learn.calculation.pieceFilter}
                    sanInput={learn.calculation.sanInput}
                    inputError={learn.calculation.inputError}
                    verifying={learn.calculation.verifying}
                    hasEngine={learn.calculation.hasEngine}
                    grade={learn.calculation.grade}
                    replayPly={learn.calculation.replayPly}
                    drawingDb={learn.calculation.drawingDb}
                    stats={learn.calculation.stats}
                    onSelectStudy={learn.calculation.actions.selectStudy}
                    onNextStudy={learn.calculation.actions.nextStudy}
                    onDrawFromDb={() => void learn.calculation.actions.drawFromDatabase()}
                    onImportCurrentGame={() =>
                      learn.calculation.actions.loadCustomFen(
                        fenAt(game),
                        'Position de la partie en cours',
                      )
                    }
                    onTargetPliesChange={learn.calculation.actions.setTargetPlies}
                    onRequireCandidatesChange={learn.calculation.actions.setRequireCandidates}
                    onInputStageChange={learn.calculation.setInputStage}
                    onRemoveCandidate={learn.calculation.actions.toggleCandidateUci}
                    onStartLineWithCandidate={learn.calculation.actions.startLineWithCandidate}
                    onPieceFilterChange={learn.calculation.setPieceFilter}
                    onPickVirtualMove={learn.calculation.actions.appendVirtualUci}
                    onSanInputChange={learn.calculation.setSanInput}
                    onSubmitSanText={learn.calculation.actions.submitSanText}
                    onPopLastPly={learn.calculation.actions.popLastImaginedPly}
                    onResetCurrent={learn.calculation.actions.resetCurrent}
                    onSubmitCalculation={learn.calculation.actions.submitCalculation}
                    onReplayPlyChange={learn.calculation.setReplayPly}
                    onDismissError={learn.calculation.actions.dismissError}
                    onOpenEngines={() => setShowEngines(true)}
                  />
                ) : learnTab === 'openings' ? (
                  <>
                    <OpeningStudyPanel
                      opening={trainer.session?.opening ?? null}
                      openingIndex={openings.index}
                      trainerMode={trainer.mode}
                      currentPly={trainer.session?.game.ply ?? 0}
                      maxPly={trainer.session?.game.moves.length ?? 0}
                      currentFen={tBoard?.fen ?? START_FEN}
                      continuations={trainer.continuations}
                      humanNode={tBoard ? openingStudy.getHumanNodeForFen(tBoard.fen) : null}
                      phase={openingStudy.phase}
                      progressDone={openingStudy.progressDone}
                      progressTotal={openingStudy.progressTotal}
                      study={openingStudy.study}
                      savedList={openingStudy.savedList}
                      activeBranch={openingStudy.activeBranch}
                      error={openingStudy.error}
                      infoBanner={openingStudy.infoBanner}
                      hasStockfish={openingStudy.hasStockfish}
                      aiAvailable={Boolean(ai.status?.available)}
                      customRecording={trainer.customRecording}
                      customMovesSan={trainer.customMovesSan}
                      probeDeviationMode={trainer.probeDeviationMode}
                      onAnalyzeLine={(regen) => { void openingStudy.analyzeCurrentLine(regen); }}
                      onAnalyzeBranch={(ply, uci) => { void openingStudy.analyzeBranch(ply, uci); }}
                      onCancel={openingStudy.cancel}
                      onGotoPly={trainer.actions.gotoPly}
                      onClearActiveBranch={() => openingStudy.setActiveBranch(null)}
                      onLoadSavedStudy={(id) => {
                        void openingStudy.loadSavedStudy(id).then((loaded) => {
                          if (!loaded) return;
                          setTrainerFlipped(false);
                          trainer.actions.changeSide(loaded.side);
                          trainer.actions.startOpening(
                            {
                              eco: loaded.eco ?? 'PERSO',
                              name: loaded.title,
                              pgn: loaded.lineSan.join(' '),
                              key: loaded.fingerprint,
                              uci: loaded.lineUci,
                              san: loaded.lineSan,
                            },
                            loaded.side,
                            'guided',
                            true,
                          );
                        });
                      }}
                      onDeleteSavedStudy={(id) => { void openingStudy.deleteSavedStudy(id); }}
                      onLoadCustomOpening={(entry) => {
                        setTrainerFlipped(false);
                        trainer.actions.startOpening(entry, trainer.side, 'guided', true);
                      }}
                      onToggleCustomRecording={trainer.actions.toggleCustomRecording}
                      onUndoCustomMove={trainer.actions.undoCustomMove}
                      onCommitCustomLine={trainer.actions.commitCustomLine}
                      onToggleProbeDeviation={trainer.actions.toggleProbeDeviation}
                      onOpenSettings={() => setShowSettings(true)}
                    />
                    <OpeningTrainerPanel
                  loading={openings.loading}
                  error={openings.error}
                  totalOpenings={openings.index?.list.length ?? 0}
                  progress={trainer.progress}
                  filter={trainer.filter}
                  onFilterChange={trainer.setFilter}
                  side={trainer.side}
                  mode={trainer.mode}
                  showVariantArrows={openingPrefs.showOpeningArrows}
                  onToggleVariantArrows={(v) => updateOpeningPrefs({ ...openingPrefs, showOpeningArrows: v })}
                  session={trainer.session}
                  arrows={tBoard?.arrows ?? []}
                  hintSquare={tBoard?.hintSquare ?? null}
                  candidates={trainer.candidates}
                  continuations={trainer.continuations}
                  engineHint={trainer.activeEngineHint}
                  engineHintLoading={app.advisorLoading}
                  hasAdvisorEngine={Boolean(app.advisorEngineId)}
                  onRequestEngineAdvice={() => { if (trainer.session) app.actions.requestHint(undefined, trainer.session.game); }}
                  onPlayEngineMove={(uci) => trainer.actions.playMove({
                    from: uci.slice(0, 2),
                    to: uci.slice(2, 4),
                    ...(uci[4] ? { promotion: uci[4] as 'q' | 'r' | 'b' | 'n' } : {}),
                  })}
                  onOpenSettings={() => setShowSettings(true)}
                  currentOpeningId={trainer.currentOpeningId}
                  onSelectOpening={(entry) => { setTrainerFlipped(false); trainer.actions.startOpening(entry); }}
                  onSelectContinuation={(cont) => trainer.actions.selectContinuation(cont)}
                  onGotoPly={trainer.actions.gotoPly}
                  onRandom={() => { setTrainerFlipped(false); trainer.actions.startRandom(); }}
                  onSideChange={(s) => { setTrainerFlipped(false); trainer.actions.changeSide(s); }}
                  onModeChange={trainer.actions.changeMode}
                  onHint={trainer.actions.hint}
                  onReveal={trainer.actions.reveal}
                  onRetry={trainer.actions.retry}
                  onResetProgress={trainer.actions.resetProgress}
                  onPlayFromPosition={(pgn) => {
                    const loaded = fromPgn(pgn);
                    if (loaded) {
                      setActiveCompetition(null);
                      recordedHistoryMatchRef.current = matchCounterRef.current;
                      actions.loadGame(loaded);
                      setView('game');
                      setGameTab('moves');
                    }
                  }}
                />
                {trainer.session && (
                  <MoveHistoryPanel
                    game={trainer.session.game}
                    status={tBoard?.status ?? { result: '*', inCheck: false }}
                    opening={trainer.session.opening}
                    onGoto={trainer.actions.gotoPly}
                  />
                )}
                  </>
                ) : learnTab === 'endgames' ? (
                  <>
                    <EndgameTrainerPanel
                  engines={app.engines}
                  group={endgames.group}
                  presetId={endgames.presetId}
                  activePreset={endgames.activePreset}
                  customMaterial={endgames.customMaterial}
                  defend={endgames.defend}
                  assistMode={endgames.assistMode}
                  blunderAlerts={endgames.blunderAlerts}
                  strictSurvival={endgames.strictSurvival}
                  dbMaxPieces={endgames.dbMaxPieces}
                  hasSyzygyConfigured={endgames.hasSyzygyConfigured}
                  strength={endgames.strength}
                  engineId={endgames.engineId}
                  progress={endgames.progress}
                  session={endgames.session}
                  generating={endgames.generating}
                  opponentThinking={endgames.opponentThinking}
                  hintLoading={endgames.hintLoading}
                  activeHint={endgames.activeHint}
                  blunder={endgames.blunder}
                  claimState={endgames.claimState}
                  halfMoveClock={eBoard?.halfMoveClock ?? 0}
                  error={endgames.error}
                  onDismissError={() => endgames.setError(null)}
                  onSelectGroup={(g) => { setEndgameFlipped(false); endgames.actions.selectGroup(g); }}
                  onSelectPreset={(id) => { setEndgameFlipped(false); endgames.actions.selectPreset(id); }}
                  onChangeCustomMaterial={endgames.actions.setCustomMaterial}
                  onGenerateCustom={(preset) => { setEndgameFlipped(false); void endgames.actions.startNewPosition(preset); }}
                  onNewPosition={() => { setEndgameFlipped(false); void endgames.actions.startNewPosition(); }}
                  onChangeDefend={(v) => { setEndgameFlipped(false); endgames.actions.changeDefend(v); }}
                  onChangeAssistMode={endgames.actions.changeAssistMode}
                  onChangeBlunderAlerts={endgames.actions.setBlunderAlerts}
                  onChangeStrictSurvival={endgames.actions.setStrictSurvival}
                  onChangeDbMaxPieces={endgames.actions.setDbMaxPieces}
                  onDrawFromDatabase={(n) => {
                    setEndgameFlipped(false);
                    void endgames.actions.drawFromDatabase(n);
                  }}
                  onChangeStrength={endgames.actions.setStrength}
                  onChangeEngine={endgames.actions.setEngineId}
                  onRequestHint={endgames.actions.requestHint}
                  onPlayMoveUci={(uci) => endgames.actions.playMove({
                    from: uci.slice(0, 2),
                    to: uci.slice(2, 4),
                    ...(uci[4] ? { promotion: uci[4] as 'q' | 'r' | 'b' | 'n' } : {}),
                  })}
                  onUndo={endgames.actions.undoMove}
                  onRetry={endgames.actions.retrySamePosition}
                  onClaimObjective={endgames.actions.claimObjective}
                  onResetProgress={endgames.actions.resetProgress}
                  onOpenEngines={() => setShowEngines(true)}
                  onAnalyzeFen={(targetFen) => {
                    const loaded = fromFen(targetFen);
                    if (loaded) {
                      setActiveCompetition(null);
                      recordedHistoryMatchRef.current = matchCounterRef.current;
                      actions.loadGame(loaded);
                      setView('game');
                      setGameTab('moves');
                    }
                  }}
                />
                {endgames.session && (
                  <MoveHistoryPanel
                    game={endgames.session.game}
                    status={eBoard?.status ?? { result: '*', inCheck: false }}
                    onGoto={endgames.actions.gotoPly}
                  />
                )}
                  </>
                ) : learnTab === 'mates' ? (
                  <MatingPatternsPanel
                    pattern={learn.mates.pattern}
                    patternIdx={learn.mates.patternIdx}
                    mode={learn.mates.mode}
                    demoStep={learn.mates.demoStep}
                    status={learn.mates.status}
                    showHint={learn.mates.showHint}
                    masteredIds={learn.mates.masteredIds}
                    onSelectPattern={learn.mates.actions.selectPattern}
                    onModeChange={learn.mates.actions.changeMode}
                    onStepDemoPrev={learn.mates.actions.stepDemoPrev}
                    onStepDemoNext={learn.mates.actions.stepDemoNext}
                    onResetDemo={learn.mates.actions.resetDemo}
                    onToggleHint={learn.mates.actions.toggleHint}
                    onReveal={learn.mates.actions.reveal}
                    onRetry={learn.mates.actions.retry}
                    onNextPattern={learn.mates.actions.nextPattern}
                    onOpenLichessTheme={(themeId) => {
                      const nextFilter = { ...puzzles.filter, theme: themeId };
                      puzzles.setFilter(nextFilter);
                      setView('puzzles');
                      if (puzzles.dataset.loaded) void puzzles.actions.fetchNext(nextFilter);
                    }}
                    onOpenSi5Mates={() => setView('mates')}
                    onPlayFromFen={(targetFen) => {
                      const loaded = fromFen(targetFen);
                      if (loaded) {
                        setActiveCompetition(null);
                        recordedHistoryMatchRef.current = matchCounterRef.current;
                        actions.loadGame(loaded);
                        setView('game');
                        setGameTab('moves');
                      }
                    }}
                  />
                ) : learnTab === 'center' ? (
                  <CenterControlPanel
                    mode={learn.center.mode}
                    scope={learn.center.scope}
                    exercise={learn.center.exercise}
                    exerciseIdx={learn.center.exerciseIdx}
                    status={learn.center.status}
                    showHint={learn.center.showHint}
                    solvedIds={learn.center.solvedIds}
                    centerReport={learn.center.centerReport}
                    factors={learn.center.factors}
                    currentGameFen={learn.center.board.fen}
                    onModeChange={learn.center.actions.setMode}
                    onScopeChange={learn.center.actions.setScope}
                    onSelectExercise={learn.center.actions.selectExercise}
                    onNextExercise={learn.center.actions.nextExercise}
                    onToggleHint={learn.center.actions.toggleHint}
                    onReveal={learn.center.actions.reveal}
                    onRetry={learn.center.actions.retry}
                    onImportCurrentGame={() => learn.center.actions.loadSandboxFen(fenAt(game))}
                    onResetSandbox={learn.center.actions.resetSandbox}
                    onPlayFromFen={(targetFen) => {
                      const loaded = fromFen(targetFen);
                      if (loaded) {
                        setActiveCompetition(null);
                        recordedHistoryMatchRef.current = matchCounterRef.current;
                        actions.loadGame(loaded);
                        setView('game');
                        setGameTab('moves');
                      }
                    }}
                  />
                ) : learnTab === 'judge' ? (
                  <PositionJudgePanel
                    source={learn.judge.source}
                    curatedIdx={learn.judge.curatedIdx}
                    position={learn.judge.position}
                    dbInfo={learn.judge.dbInfo}
                    si5Eco={learn.judge.si5Eco}
                    si5MinElo={learn.judge.si5MinElo}
                    loadingPos={learn.judge.loadingPos}
                    error={learn.judge.error}
                    selectedVerdict={learn.judge.selectedVerdict}
                    selectedFactor={learn.judge.selectedFactor}
                    candidateMove={learn.judge.candidateMove}
                    revealed={learn.judge.revealed}
                    stats={learn.judge.stats}
                    engineEval={learn.judge.engineEval}
                    evaluating={learn.judge.evaluating}
                    hasEngine={learn.judge.hasEngine}
                    actualVerdict={learn.judge.actualVerdict}
                    factors={learn.judge.factors}
                    dangers={learn.judge.dangers}
                    pvLinesSan={learn.judge.pvLinesSan}
                    previewLineIdx={learn.judge.previewLineIdx}
                    onSi5EcoChange={learn.judge.actions.setSi5Eco}
                    onSi5MinEloChange={learn.judge.actions.setSi5MinElo}
                    onSelectVerdict={learn.judge.actions.setSelectedVerdict}
                    onSelectFactor={learn.judge.actions.setSelectedFactor}
                    onClearCandidate={learn.judge.actions.clearCandidateMove}
                    onSelectPreviewLine={learn.judge.actions.setPreviewLineIdx}
                    onNextCurated={learn.judge.actions.nextCurated}
                    onDrawSi5={() => void learn.judge.actions.drawFromSi5()}
                    onImportCurrentGame={() => learn.judge.actions.loadCustomFen(fenAt(game), 'Position de la partie en cours')}
                    onSubmit={learn.judge.actions.submitJudgement}
                    onOpenInViewer={(idx) => {
                      setView('viewer');
                      void viewer.actions.loadGame(idx);
                    }}
                    onPlayFromFen={(targetFen) => {
                      const loaded = fromFen(targetFen);
                      if (loaded) {
                        setActiveCompetition(null);
                        recordedHistoryMatchRef.current = matchCounterRef.current;
                        actions.loadGame(loaded);
                        setView('game');
                        setGameTab('moves');
                      }
                    }}
                  />
                ) : learnTab === 'tactics' ? (
                  <TacticsStrategyPanel
                    category={learn.tactics.category}
                    filtered={learn.tactics.filtered}
                    lesson={learn.tactics.lesson}
                    status={learn.tactics.status}
                    showHint={learn.tactics.showHint}
                    doneIds={learn.tactics.doneIds}
                    onCategoryChange={learn.tactics.actions.changeCategory}
                    onSelectLesson={learn.tactics.actions.selectLesson}
                    onToggleHint={learn.tactics.actions.toggleHint}
                    onReveal={learn.tactics.actions.reveal}
                    onRetry={learn.tactics.actions.retry}
                    onNextLesson={learn.tactics.actions.nextLesson}
                    onOpenLichessTheme={(themeId) => {
                      const nextFilter = { ...puzzles.filter, theme: themeId };
                      puzzles.setFilter(nextFilter);
                      setView('puzzles');
                      if (puzzles.dataset.loaded) void puzzles.actions.fetchNext(nextFilter);
                    }}
                    onPlayFromFen={(targetFen) => {
                      const loaded = fromFen(targetFen);
                      if (loaded) {
                        setActiveCompetition(null);
                        recordedHistoryMatchRef.current = matchCounterRef.current;
                        actions.loadGame(loaded);
                        setView('game');
                        setGameTab('moves');
                      }
                    }}
                  />
                ) : (
                  <LearnArticlesPanel
                    topicFilter={learn.articles.topicFilter}
                    filtered={learn.articles.filtered}
                    article={learn.articles.article}
                    boardMode={learn.articles.boardMode}
                    diagramStep={learn.articles.diagramStep}
                    challengeStatus={learn.articles.challengeStatus}
                    showHint={learn.articles.showHint}
                    doneIds={learn.articles.doneIds}
                    onTopicFilterChange={learn.articles.actions.setTopicFilter}
                    onSelectArticle={learn.articles.actions.openArticle}
                    onBoardModeChange={learn.articles.actions.switchBoardMode}
                    onResetDiagram={learn.articles.actions.resetDiagram}
                    onStepDiagramPrev={learn.articles.actions.stepDiagramPrev}
                    onStepDiagramNext={learn.articles.actions.stepDiagramNext}
                    onToggleHint={learn.articles.actions.toggleHint}
                    onRevealChallenge={learn.articles.actions.revealChallenge}
                    onRetryChallenge={learn.articles.actions.retryChallenge}
                    onPlayFromFen={(targetFen) => {
                      const loaded = fromFen(targetFen);
                      if (loaded) {
                        setActiveCompetition(null);
                        recordedHistoryMatchRef.current = matchCounterRef.current;
                        actions.loadGame(loaded);
                        setView('game');
                        setGameTab('moves');
                      }
                    }}
                  />
                )}
              </>
            ) : view === 'puzzles' ? (
              <>
                <PuzzlePanel
                  dataset={puzzles.dataset}
                  progress={puzzles.progress}
                  loadingStatus={puzzles.loadingStatus}
                  loadingFile={puzzles.loadingFile}
                  loadingNext={puzzles.loadingNext}
                  error={puzzles.error}
                  onDismissError={() => puzzles.setError(null)}
                  filter={puzzles.filter}
                  onFilterChange={puzzles.setFilter}
                  session={puzzles.session}
                  hintSquare={pBoard?.hintSquare ?? null}
                  lastUpdate={puzzles.lastUpdate}
                  onLoadFile={(fp) => void puzzles.actions.loadFile(fp)}
                  onNext={(f) => void puzzles.actions.fetchNext(f)}
                  onHint={puzzles.actions.hint}
                  onReveal={puzzles.actions.reveal}
                  onRetry={puzzles.actions.retry}
                  onResetStats={() => void puzzles.actions.updateProgress({ resetStats: true })}
                  onAnalyzeFen={(targetFen) => {
                    const loaded = fromFen(targetFen);
                    if (loaded) {
                      setActiveCompetition(null);
                      recordedHistoryMatchRef.current = matchCounterRef.current;
                      actions.loadGame(loaded);
                      setView('game');
                      setGameTab('moves');
                    }
                  }}
                  aiAvailable={ai.isAvailable}
                  aiVoiceAvailable={ai.voiceAvailable}
                  aiAutoSpeak={ai.autoSpeakEnabled}
                  aiSpeaking={ai.speaking}
                  onSpeakAi={ai.speakText}
                  onStopAiSpeaking={ai.stopSpeaking}
                  onAskAiCoach={ai.askCoach}
                />
                {puzzles.session && (
                  <MoveHistoryPanel
                    game={puzzles.session.game}
                    status={pBoard?.status ?? { result: '*', inCheck: false }}
                    onGoto={puzzles.actions.gotoPly}
                  />
                )}
              </>
            ) : (
              <>
                <CompetitionPanel
                  engines={app.engines}
                  phase={app.phase}
                  status={app.status}
                  activeMatch={activeCompetition}
                  profile={playerProfile}
                  movesCount={Math.ceil(game.moves.length / 2)}
                  openingName={currentOpening?.name}
                  pgn={game.moves.length > 0 ? toPgn(game, {
                    Event: 'Compétition SquareOne',
                    White: nameOf(settings.white),
                    Black: nameOf(settings.black),
                    Result: app.status.result,
                    Date: new Date().toISOString().slice(0, 10).replace(/-/g, '.'),
                  }) : undefined}
                  onReplayPgn={replayHistoryMatch}
                  onProfileLoaded={setPlayerProfile}
                  onOpenEngines={() => setShowEngines(true)}
                  onInspectMeta={setInspectedMeta}
                  onResign={(side) => actions.resign(side)}
                  onStop={actions.stopGame}
                  onClearMatch={() => setActiveCompetition(null)}
                  onStartMatch={(opponent, cadence) => {
                    app.setAnalysisOn(false);
                    app.setAdvisorAuto(false);
                    actions.clearHint();
                    setOrientation(opponent.playerColor);
                    const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Date.now());
                    setActiveCompetition({ id, opponent });
                    const humanSide: SideConfig = { kind: 'human' };
                    const engSide: SideConfig = {
                      kind: 'engine',
                      engineId: opponent.engineId,
                      ...(opponent.personality ? { personality: opponent.personality } : {}),
                      ...(opponent.personalityMeta ? { personalityMeta: opponent.personalityMeta } : {}),
                      ...(opponent.book ? { bookPath: opponent.book.path } : {}),
                      displayName: opponent.displayName,
                      targetElo: opponent.elo,
                    };
                    actions.startGame({
                      white: opponent.playerColor === 'w' ? humanSide : engSide,
                      black: opponent.playerColor === 'b' ? humanSide : engSide,
                      baseMin: cadence.baseMin,
                      incSec: cadence.incSec,
                      moveTimeMs: 1000,
                    });
                  }}
                />
                <MoveHistoryPanel game={game} status={app.status} opening={currentOpening} onGoto={actions.gotoPly} />
              </>
            )}
          </aside>
        </>
      )}

      {!inStudio && (
        <UciConsoleDrawer log={app.log} open={consoleOpen} onToggle={() => setConsoleOpen((o) => !o)} />
      )}
      {showEngines && <EngineManagerModal engines={app.engines} onChanged={app.refreshEngines} onClose={() => setShowEngines(false)} />}
      {showSettings && (
        <SettingsModal
          booksConfig={app.booksConfig}
          prefs={openingPrefs}
          onPrefsChange={updateOpeningPrefs}
          showArrows={app.showArrows}
          onShowArrowsChange={app.setShowArrows}
          moveCheckEnabled={app.moveCheckEnabled}
          onMoveCheckChange={app.setMoveCheckEnabled}
          hasAdvisorEngine={Boolean(app.advisorEngineId)}
          onSaveBooksDir={app.updateBooksDir}
          onRefreshBooks={app.refreshBooks}
          aiStatus={ai.status}
          onSaveAiConfig={ai.saveConfig}
          onTestAiConnection={ai.testConnection}
          onTestAiVoice={() =>
            ai.speakText(
              'Bonjour. Je suis votre professeur d’échecs. Contrôlez le centre et veillez à la sécurité de votre roi.',
              'settings-test',
            )
          }
          onClose={() => setShowSettings(false)}
        />
      )}
      <AiChatDrawer
        open={aiChatOpen && aiAllowedHere}
        available={aiAllowedHere}
        voiceAvailable={ai.voiceAvailable && aiAllowedHere}
        autoSpeak={ai.autoSpeakEnabled}
        speaking={ai.speaking}
        onSpeak={ai.speakText}
        onStopSpeaking={ai.stopSpeaking}
        coachPersonaId={ai.coachPersonaId}
        onCoachPersonaChange={ai.setCoachPersonaId}
        model={ai.status.model}
        context={buildEnrichedAiPositionContext({
          fen,
          fenBefore: view === 'game' && game.ply > 0 ? fenAt(game, game.ply - 1) : undefined,
          sideToMove: turn,
          playerColor: app.humanSide ?? undefined,
          playedSan: view === 'game' && game.ply > 0 ? game.moves[game.ply - 1]?.san : undefined,
          openingName: currentOpening?.name,
          openingEco: currentOpening?.eco,
          recentMovesSan: view === 'game' ? game.moves.slice(Math.max(0, game.ply - 10), game.ply).map((m) => m.san) : undefined,
          currentEval: intuition.currentEval,
          previousEval: intuition.previousEval,
          fallbackEval: effectiveEvalView,
          sharpness: intuition.sharpness,
          opponentSlip: intuition.opponentSlip,
        })}
        onSend={ai.sendChat}
        onClose={() => setAiChatOpen(false)}
      />
      {showPgn && (
        <PgnFenModal
          game={game}
          openings={openings.index}
          openingsLoading={openings.loading}
          openingsError={openings.error}
          detectedOpening={currentOpening}
          pgnMetadata={currentPgnMeta}
          reviewReport={review.report}
          onLoad={(g) => {
            recordedHistoryMatchRef.current = matchCounterRef.current;
            actions.loadGame(g);
          }}
          onClose={() => setShowPgn(false)}
        />
      )}
      {inspectedMeta && (
        <PersonalityCardModal
          meta={inspectedMeta}
          duel={playerProfile?.duels?.[inspectedMeta.id]}
          onClose={() => setInspectedMeta(null)}
          onChallenge={(m, side) => {
            const eng = app.engines.find((e) => e.dialect === m.dialect);
            if (eng) challengeOfficial(eng.id, m, side);
          }}
        />
      )}
    </div>
  );
}
