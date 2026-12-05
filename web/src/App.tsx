import { useEffect, useMemo, useState } from 'react';
import type { CompetitionOpponent, PlayerProfile } from '@rcg/shared';
import { START_FEN, fenAt, fromFen, fromPgn, statusAt, turnAt, uciMoves } from './domain/chessGame';
import { detectOpening, getPositionContinuations } from './domain/openings';
import { remaining, formatClock } from './domain/clockController';
import { useChessApp } from './state/useChessApp';
import { useOpenings } from './state/useOpenings';
import { useOpeningTrainer } from './state/useOpeningTrainer';
import { useEndgameTrainer } from './state/useEndgameTrainer';
import { usePuzzleMode } from './state/usePuzzleMode';
import { ChessBoardContainer, type ViewMode } from './components/board/ChessBoardContainer';
import { EvalBar } from './components/board/EvalBar';
import { findKingSquare } from './components/board/boardTypes';
import { EngineManagerModal } from './components/engines/EngineManagerModal';
import { NewGameControls } from './components/game/NewGameControls';
import { MoveHistoryPanel } from './components/game/MoveHistoryPanel';
import { AnalysisPanel } from './components/game/AnalysisPanel';
import { AdvisorPanel } from './components/game/AdvisorPanel';
import { PgnFenModal } from './components/game/PgnFenModal';
import { SettingsModal, loadOpeningPrefs, saveOpeningPrefs, type AppOpeningPrefs } from './components/settings/SettingsModal';
import { UciConsoleDrawer } from './components/game/UciConsoleDrawer';
import { PersonalityStudio } from './components/personality/PersonalityStudio';
import { CompetitionPanel } from './components/competition/CompetitionPanel';
import { PuzzlePanel } from './components/puzzles/PuzzlePanel';
import { OpeningTrainerPanel } from './components/openings/OpeningTrainerPanel';
import { EndgameTrainerPanel } from './components/endgames/EndgameTrainerPanel';
import { Icon } from './components/ui/Icon';
import { DEFAULT_PIECE_STYLE_ID } from './themes/pieceStyles';
import { DEFAULT_PIECE_MODEL_2D_ID } from './themes/pieceModels2d';
import { DEFAULT_PIECE_MODEL_ID, getPieceModel } from './themes/pieceModelRegistry';

type View = 'game' | 'openings' | 'endgames' | 'puzzles' | 'competition' | 'studio';

function readPref(key: string, fallback: string): string {
  try { return window.localStorage.getItem(key) || fallback; } catch { return fallback; }
}
function writePref(key: string, value: string): void {
  try { window.localStorage.setItem(key, value); } catch { /* sandbox / CSP */ }
}

interface PlayerBarProps { name: string; side: 'w' | 'b'; active: boolean; ms: number; showClock: boolean; thinking: boolean }

function PlayerBar({ name, side, active, ms, showClock, thinking }: PlayerBarProps) {
  return (
    <div className={`player ${active ? 'active' : ''} ${showClock && ms > 0 && ms < 20_000 ? 'low' : ''}`}>
      <span className={`dot ${side}`} aria-hidden />
      <span className="pname">{name}</span>
      {thinking && <span className="muted small">réfléchit…</span>}
      {showClock && <span className="clock mono" aria-label={`Pendule ${side === 'w' ? 'Blancs' : 'Noirs'}`}>{formatClock(ms)}</span>}
    </div>
  );
}

export function App() {
  const app = useChessApp();
  const openings = useOpenings();
  const [view, setView] = useState<View>('game');
  const [openingPrefs, setOpeningPrefs] = useState<AppOpeningPrefs>(() => loadOpeningPrefs());
  const updateOpeningPrefs = (next: AppOpeningPrefs) => { setOpeningPrefs(next); saveOpeningPrefs(next); };
  const puzzles = usePuzzleMode(view === 'puzzles');
  const trainer = useOpeningTrainer(view === 'openings', openings.index, {
    prefs: openingPrefs,
    engineHint: app.advisorHint,
    engineHintLoading: app.advisorLoading,
    hasAdvisorEngine: Boolean(app.advisorEngineId),
    onRequestEngineAdvice: (g) => app.actions.requestHint(undefined, g),
  });
  const endgames = useEndgameTrainer(view === 'endgames', app.engines);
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
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [playerProfile, setPlayerProfile] = useState<PlayerProfile | null>(null);
  const [activeCompetition, setActiveCompetition] = useState<{ id: string; opponent: CompetitionOpponent } | null>(null);
  const { game, settings, actions } = app;
  const { orientation, setOrientation } = app;
  const currentOpening = useMemo(() => detectOpening(openings.index, game), [openings.index, game]);
  const gameArrows = useMemo(() => {
    if (!openingPrefs.guideInGame || !openingPrefs.showOpeningArrows || activeCompetition || app.humanSide === null) {
      return app.arrows;
    }
    const conts = getPositionContinuations(openings.index, uciMoves(game), 3);
    if (conts.length === 0) return app.arrows;
    const merged = [...app.arrows];
    conts.forEach((c, idx) => {
      if (c.uci.length < 4) return;
      const from = c.uci.slice(0, 2);
      const to = c.uci.slice(2, 4);
      if (!merged.some((a) => a.from === from && a.to === to)) {
        merged.push({ from, to, rank: idx, label: c.san });
      }
    });
    return merged;
  }, [openingPrefs.guideInGame, openingPrefs.showOpeningArrows, activeCompetition, app.humanSide, app.arrows, openings.index, game]);

  useEffect(() => {
    const onKeyDown = (e: { code: string; target: EventTarget | null }) => {
      const el = e.target as HTMLElement | null;
      if (el?.closest('input, textarea, select')) return;
      if (view === 'puzzles') {
        const pid = puzzles.session?.puzzle.id ?? null;
        if (e.code === 'KeyF' && pid) setPuzzleFlipId((cur) => (cur === pid ? null : pid));
        else if (e.code === 'ArrowLeft' && puzzles.session) puzzles.actions.gotoPly(puzzles.session.game.ply - 1);
        else if (e.code === 'ArrowRight' && puzzles.session) puzzles.actions.gotoPly(puzzles.session.game.ply + 1);
        return;
      }
      if (view === 'openings') {
        if (e.code === 'KeyF') setTrainerFlipped((cur) => !cur);
        else if (e.code === 'ArrowLeft' && trainer.session) trainer.actions.gotoPly(trainer.session.game.ply - 1);
        else if (e.code === 'ArrowRight' && trainer.session) trainer.actions.gotoPly(trainer.session.game.ply + 1);
        return;
      }
      if (view === 'endgames') {
        if (e.code === 'KeyF') setEndgameFlipped((cur) => !cur);
        else if (e.code === 'ArrowLeft' && endgames.session) endgames.actions.gotoPly(endgames.session.game.ply - 1);
        else if (e.code === 'ArrowRight' && endgames.session) endgames.actions.gotoPly(endgames.session.game.ply + 1);
        return;
      }
      if (e.code === 'KeyF') setOrientation(orientation === 'w' ? 'b' : 'w');
      else if (e.code === 'ArrowLeft') actions.gotoPly(game.ply - 1);
      else if (e.code === 'ArrowRight') actions.gotoPly(game.ply + 1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view, orientation, setOrientation, actions, game.ply, puzzles.session, puzzles.actions, trainer.session, trainer.actions, endgames.session, endgames.actions]);

  const inPuzzles = view === 'puzzles';
  const inOpenings = view === 'openings';
  const inEndgames = view === 'endgames';
  const pBoard = puzzles.board;
  const tBoard = trainer.board;
  const eBoard = endgames.board;
  const puzzleOrientation = pBoard
    ? (puzzleFlipId === puzzles.session?.puzzle.id ? (pBoard.orientation === 'w' ? 'b' : 'w') : pBoard.orientation)
    : 'w';
  const trainerOrientation: 'w' | 'b' = tBoard
    ? (trainerFlipped ? (tBoard.orientation === 'w' ? 'b' : 'w') : tBoard.orientation)
    : 'w';
  const endgameOrientation: 'w' | 'b' = eBoard
    ? (endgameFlipped ? (eBoard.orientation === 'w' ? 'b' : 'w') : eBoard.orientation)
    : 'w';

  const fen = inPuzzles ? (pBoard?.fen ?? START_FEN) : inOpenings ? (tBoard?.fen ?? START_FEN) : inEndgames ? (eBoard?.fen ?? START_FEN) : fenAt(game);
  const turn = inPuzzles ? (pBoard?.turn ?? 'w') : inOpenings ? (tBoard?.turn ?? 'w') : inEndgames ? (eBoard?.turn ?? 'w') : turnAt(game);
  const lastMove = inPuzzles
    ? (pBoard?.lastMove ?? null)
    : inOpenings
      ? (tBoard?.lastMove ?? null)
      : inEndgames
        ? (eBoard?.lastMove ?? null)
        : (game.ply > 0 ? (game.moves[game.ply - 1] as { from: string; to: string }) : null);
  const checkSquare = inPuzzles
    ? (pBoard?.status.inCheck ? findKingSquare(fen, turn) : null)
    : inOpenings
      ? (tBoard?.status.inCheck ? findKingSquare(fen, turn) : null)
      : inEndgames
        ? (eBoard?.status.inCheck ? findKingSquare(fen, turn) : null)
        : (statusAt(game).inCheck ? findKingSquare(fen, turn) : null);
  const boardOrientation = inPuzzles ? puzzleOrientation : inOpenings ? trainerOrientation : inEndgames ? endgameOrientation : orientation;
  const engineName = (id?: string) => app.engines.find((e) => e.id === id)?.name ?? 'Moteur';
  const nameOf = (s: typeof settings.white) => {
    if (s.kind === 'human') {
      return activeCompetition && playerProfile ? `${playerProfile.name} (${playerProfile.elo})` : 'Humain';
    }
    if (activeCompetition && s.targetElo !== undefined) {
      return `${activeCompetition.opponent.displayName} (${activeCompetition.opponent.elo})`;
    }
    return s.displayName ?? engineName(s.engineId);
  };
  const clockMs = (side: 'w' | 'b') => (app.usesClock ? remaining(app.clock, side, app.now) : 0);
  const top = orientation === 'w' ? 'b' : 'w';
  const bottom = orientation === 'w' ? 'w' : 'b';
  const bar = (side: 'w' | 'b') => (
    <PlayerBar
      name={nameOf(side === 'w' ? settings.white : settings.black)} side={side}
      active={app.phase === 'running' && turn === side} ms={clockMs(side)}
      showClock={app.usesClock && app.phase !== 'idle'} thinking={app.thinking === (side === 'w' ? 'white' : 'black')}
    />
  );

  return (
    <div className="app">
      <nav className="sidebar" aria-label="Navigation">
        <h1 className="wordmark"><span className="mark" aria-hidden><Icon name="game" size={20} /></span>MyChess</h1>
        <button className={view === 'game' ? 'on' : ''} onClick={() => setView('game')} aria-current={view === 'game'}><Icon name="game" />Partie</button>
        <button className={view === 'openings' ? 'on' : ''} onClick={() => setView('openings')} aria-current={view === 'openings'}><Icon name="book" />Ouvertures</button>
        <button className={view === 'endgames' ? 'on' : ''} onClick={() => setView('endgames')} aria-current={view === 'endgames'}><Icon name="endgame" />Finales</button>
        <button className={view === 'puzzles' ? 'on' : ''} onClick={() => setView('puzzles')} aria-current={view === 'puzzles'}><Icon name="puzzle" />Problèmes</button>
        <button className={view === 'competition' ? 'on' : ''} onClick={() => setView('competition')} aria-current={view === 'competition'}><Icon name="trophy" />Compétition</button>
        <button className={view === 'studio' ? 'on' : ''} onClick={() => setView('studio')} aria-current={view === 'studio'}><Icon name="studio" />Personnalités</button>
        <span className="spacer" />
        <button onClick={() => setShowEngines(true)}><Icon name="engine" />Moteurs</button>
        <button onClick={() => setShowSettings(true)}><Icon name="settings" />Paramètres</button>
        <button onClick={() => setShowPgn(true)}><Icon name="pgn" />PGN / FEN</button>
      </nav>

      <main className="center">
        {app.error && (
          <div className="banner err" role="alert">{app.error}<button onClick={() => app.setError(null)} aria-label="Fermer"><Icon name="close" size={16} /></button></div>
        )}
        <div className="board-wrap">
          {!inPuzzles && !inOpenings && !inEndgames && <EvalBar score={app.evalView?.score ?? null} turn={app.evalView?.turn ?? turn} orientation={orientation} />}
          {inEndgames && endgames.assistMode !== 'none' && <EvalBar score={endgames.lastEval?.score ?? null} turn={endgames.lastEval?.turn ?? turn} orientation={boardOrientation} />}
          <div className="board-col">
            {inPuzzles ? (
              <div className="player">
                <span className={`dot ${boardOrientation === 'w' ? 'b' : 'w'}`} aria-hidden />
                <span className="pname">Adversaire</span>
                {puzzles.session && <span className="muted small mono">#{puzzles.session.puzzle.id}</span>}
              </div>
            ) : inOpenings ? (
              <div className="player">
                <span className={`dot ${boardOrientation === 'w' ? 'b' : 'w'}`} aria-hidden />
                <span className="pname">{trainer.session ? trainer.session.opening.name : 'Apprentissage des ouvertures'}</span>
                {trainer.session && <span className="chip mono">{trainer.session.opening.eco}</span>}
              </div>
            ) : inEndgames ? (
              <div className={`player ${endgames.opponentThinking ? 'active' : ''}`}>
                <span className={`dot ${boardOrientation === 'w' ? 'b' : 'w'}`} aria-hidden />
                <span className="pname">
                  {endgames.engineId ? engineName(endgames.engineId) : 'Adversaire (manuel)'}
                  {endgames.engineId && endgames.strength !== 'max' ? ` (${endgames.strength})` : ''}
                </span>
                {endgames.opponentThinking && <span className="muted small">réfléchit…</span>}
                {endgames.session && <span className="chip">{endgames.session.preset.shortLabel}</span>}
              </div>
            ) : bar(top)}
            <ChessBoardContainer
              mode={mode} onModeChange={setMode} themeId={themeId} onThemeChange={changeTheme}
              pieceStyleId={pieceStyleId} onPieceStyleChange={changePieceStyle}
              pieceModel2dId={pieceModel2dId} onPieceModel2dChange={changePieceModel2d}
              pieceModelId={pieceModelId} onPieceModelChange={changePieceModel}
              onFlip={() => {
                if (inPuzzles) {
                  const pid = puzzles.session?.puzzle.id ?? null;
                  if (pid) setPuzzleFlipId((cur) => (cur === pid ? null : pid));
                } else if (inOpenings) {
                  setTrainerFlipped((cur) => !cur);
                } else if (inEndgames) {
                  setEndgameFlipped((cur) => !cur);
                } else {
                  setOrientation(orientation === 'w' ? 'b' : 'w');
                }
              }}
              fen={fen} orientation={boardOrientation} lastMove={lastMove} checkSquare={checkSquare}
              arrows={inPuzzles ? (pBoard?.arrows ?? []) : inOpenings ? (tBoard?.arrows ?? []) : inEndgames ? (eBoard?.arrows ?? []) : gameArrows}
              interactive={inPuzzles ? Boolean(pBoard?.interactive) : inOpenings ? Boolean(tBoard?.interactive) : inEndgames ? Boolean(eBoard?.interactive) : app.humanSide !== null}
              humanSide={inPuzzles ? (pBoard?.humanSide ?? null) : inOpenings ? (tBoard?.humanSide ?? null) : inEndgames ? (eBoard?.humanSide ?? null) : app.humanSide}
              legalTargets={inPuzzles ? (pBoard?.legalTargets ?? (() => [])) : inOpenings ? (tBoard?.legalTargets ?? (() => [])) : inEndgames ? (eBoard?.legalTargets ?? (() => [])) : app.helpers.legalTargets}
              needsPromotion={inPuzzles ? (pBoard?.needsPromotion ?? (() => false)) : inOpenings ? (tBoard?.needsPromotion ?? (() => false)) : inEndgames ? (eBoard?.needsPromotion ?? (() => false)) : app.helpers.needsPromotion}
              onMove={inPuzzles ? puzzles.actions.playMove : inOpenings ? trainer.actions.playMove : inEndgames ? endgames.actions.playMove : actions.humanMove}
            />
            {inPuzzles ? (
              <div className={`player ${pBoard?.interactive ? 'active' : ''}`}>
                <span className={`dot ${boardOrientation}`} aria-hidden />
                <span className="pname">
                  {puzzles.session
                    ? (puzzles.session.playerColor === 'w' ? 'Vous (Blancs)' : 'Vous (Noirs)')
                    : 'Mode Problèmes'}
                </span>
                <span className="muted small mono">Elo {puzzles.progress.rating}</span>
              </div>
            ) : inOpenings ? (
              <div className={`player ${tBoard?.interactive ? 'active' : ''}`}>
                <span className={`dot ${boardOrientation}`} aria-hidden />
                <span className="pname">
                  {trainer.side === 'both' ? 'Vous (Blancs & Noirs)' : trainer.side === 'w' ? 'Vous (Blancs)' : 'Vous (Noirs)'}
                </span>
                <span className="muted small">{trainer.mode === 'guided' ? 'Mode guidé' : 'Mode test'}</span>
              </div>
            ) : inEndgames ? (
              <div className={`player ${eBoard?.interactive ? 'active' : ''}`}>
                <span className={`dot ${boardOrientation}`} aria-hidden />
                <span className="pname">
                  {endgames.session
                    ? (endgames.session.playerColor === 'w' ? 'Vous (Blancs)' : 'Vous (Noirs)')
                    : 'Mode Finales'}
                </span>
                <span className="muted small">
                  {endgames.assistMode === 'guided' ? 'Guidé' : endgames.assistMode === 'on-demand' ? 'Indice à la demande' : 'Sans aide'}
                </span>
              </div>
            ) : bar(bottom)}
            {!inPuzzles && !inOpenings && !inEndgames && app.status.result !== '*' && (
              <div className="result-toast" role="status">
                <strong>{{ '1-0': 'Les Blancs gagnent', '0-1': 'Les Noirs gagnent', '1/2-1/2': 'Partie nulle' }[app.status.result]}</strong>
                <span className="muted">{app.status.reason ? ({ checkmate: 'échec et mat', stalemate: 'pat', repetition: 'triple répétition', 'fifty-moves': 'règle des 50 coups', insufficient: 'matériel insuffisant', timeout: 'chute du drapeau', resign: 'abandon' } as Record<string, string>)[app.status.reason] : ''}</span>
                {!activeCompetition && <button className="primary" onClick={() => actions.startGame()}>Rejouer</button>}
              </div>
            )}
          </div>
        </div>
      </main>

      <aside className="right">
        {view === 'game' ? (
          <>
            <NewGameControls
              engines={app.engines} settings={settings} onSettings={app.setSettings} phase={app.phase}
              onStart={() => { setActiveCompetition(null); actions.startGame(); }} onPause={actions.togglePause}
              onStop={() => { setActiveCompetition(null); actions.stopGame(); }} onUndo={actions.undoMove}
              onResign={() => actions.resign(turn)} onOpenEngines={() => setShowEngines(true)}
              booksConfig={app.booksConfig} onOpenBooks={() => setShowSettings(true)}
              random={app.random} onRandom={app.setRandom} onDraw={actions.drawRandom}
              onStartRandom={() => { setActiveCompetition(null); actions.startRandomGame(); }}
            />
            <MoveHistoryPanel game={game} status={app.status} opening={currentOpening} onGoto={actions.gotoPly} />
            <AdvisorPanel
              engines={app.engines}
              engineId={app.advisorEngineId}
              onEngine={app.setAdvisorEngineId}
              auto={app.advisorAuto}
              onAuto={app.setAdvisorAuto}
              loading={app.advisorLoading}
              hint={app.advisorHint}
              disabled={Boolean(activeCompetition) || app.status.result !== '*'}
              canPlayHint={app.humanSide !== null && !activeCompetition}
              onRequestHint={() => actions.requestHint()}
              onPlayHint={(uci) => actions.humanMove({
                from: uci.slice(0, 2),
                to: uci.slice(2, 4),
                ...(uci[4] ? { promotion: uci[4] as 'q' | 'r' | 'b' | 'n' } : {}),
              })}
            />
            <AnalysisPanel
              engines={app.engines} on={app.analysisOn} onToggle={app.setAnalysisOn} engineId={app.analyzerEngineId}
              onEngine={app.setAnalyzerEngineId} multipv={app.multipv} onMultipv={app.setMultipv}
              arrows={app.showArrows} onArrows={app.setShowArrows} lines={app.lines}
            />
          </>
        ) : view === 'openings' ? (
          <>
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
                  actions.loadGame(loaded);
                  setView('game');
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
        ) : view === 'endgames' ? (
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
                  actions.loadGame(loaded);
                  setView('game');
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
                  actions.loadGame(loaded);
                  setView('game');
                }
              }}
            />
            {puzzles.session && (
              <MoveHistoryPanel
                game={puzzles.session.game}
                status={pBoard?.status ?? { result: '*', inCheck: false }}
                onGoto={puzzles.actions.gotoPly}
              />
            )}
          </>
        ) : view === 'competition' ? (
          <>
            <CompetitionPanel
              engines={app.engines}
              phase={app.phase}
              status={app.status}
              activeMatch={activeCompetition}
              onProfileLoaded={setPlayerProfile}
              onOpenEngines={() => setShowEngines(true)}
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
                const humanSide = { kind: 'human' as const };
                const engSide = {
                  kind: 'engine' as const,
                  engineId: opponent.engineId,
                  ...(opponent.personality ? { personality: opponent.personality } : {}),
                  ...(opponent.book ? { bookPath: opponent.book.path } : {}),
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
        ) : (
          <PersonalityStudio
            engines={app.engines}
            onUse={(engineId, personality, side) => {
              setActiveCompetition(null);
              app.setSettings({ ...settings, [side]: { kind: 'engine' as const, engineId, personality } });
              setView('game');
            }}
          />
        )}
      </aside>

      <UciConsoleDrawer log={app.log} open={consoleOpen} onToggle={() => setConsoleOpen((o) => !o)} />
      {showEngines && <EngineManagerModal engines={app.engines} onChanged={app.refreshEngines} onClose={() => setShowEngines(false)} />}
      {showSettings && (
        <SettingsModal
          booksConfig={app.booksConfig}
          prefs={openingPrefs}
          onPrefsChange={updateOpeningPrefs}
          onSaveBooksDir={app.updateBooksDir}
          onRefreshBooks={app.refreshBooks}
          onClose={() => setShowSettings(false)}
        />
      )}
      {showPgn && (
        <PgnFenModal
          game={game}
          openings={openings.index}
          openingsLoading={openings.loading}
          openingsError={openings.error}
          detectedOpening={currentOpening}
          onLoad={actions.loadGame}
          onClose={() => setShowPgn(false)}
        />
      )}
    </div>
  );
}
