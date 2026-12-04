import { useEffect, useState } from 'react';
import type { CompetitionOpponent, PlayerProfile } from '@rcg/shared';
import { fenAt, statusAt, turnAt } from './domain/chessGame';
import { remaining, formatClock } from './domain/clockController';
import { useChessApp } from './state/useChessApp';
import { ChessBoardContainer, type ViewMode } from './components/board/ChessBoardContainer';
import { EvalBar } from './components/board/EvalBar';
import { findKingSquare } from './components/board/boardTypes';
import { EngineManagerModal } from './components/engines/EngineManagerModal';
import { NewGameControls } from './components/game/NewGameControls';
import { MoveHistoryPanel } from './components/game/MoveHistoryPanel';
import { AnalysisPanel } from './components/game/AnalysisPanel';
import { AdvisorPanel } from './components/game/AdvisorPanel';
import { PgnFenModal } from './components/game/PgnFenModal';
import { UciConsoleDrawer } from './components/game/UciConsoleDrawer';
import { PersonalityStudio } from './components/personality/PersonalityStudio';
import { CompetitionPanel } from './components/competition/CompetitionPanel';
import { Icon } from './components/ui/Icon';
import { DEFAULT_PIECE_STYLE_ID } from './themes/pieceStyles';
import { DEFAULT_PIECE_MODEL_ID, getPieceModel } from './themes/pieceModelRegistry';

type View = 'game' | 'competition' | 'studio';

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
  const [view, setView] = useState<View>('game');
  const [mode, setMode] = useState<ViewMode>('2d');
  const [themeId, setThemeId] = useState(() => readPref('mychess.boardTheme', 'walnut-maple'));
  const [pieceStyleId, setPieceStyleId] = useState(() => readPref('mychess.pieceStyle', DEFAULT_PIECE_STYLE_ID));
  const [pieceModelId, setPieceModelId] = useState(() => readPref('mychess.pieceModel3d', DEFAULT_PIECE_MODEL_ID));
  const changeTheme = (id: string) => { setThemeId(id); writePref('mychess.boardTheme', id); };
  const changePieceStyle = (id: string) => { setPieceStyleId(id); writePref('mychess.pieceStyle', id); };
  const changePieceModel = (id: string) => {
    setPieceModelId(id);
    writePref('mychess.pieceModel3d', id);
    const defaultStyle = getPieceModel(id).defaultPieceStyleId;
    setPieceStyleId(defaultStyle);
    writePref('mychess.pieceStyle', defaultStyle);
  };
  const [showEngines, setShowEngines] = useState(false);
  const [showPgn, setShowPgn] = useState(false);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [playerProfile, setPlayerProfile] = useState<PlayerProfile | null>(null);
  const [activeCompetition, setActiveCompetition] = useState<{ id: string; opponent: CompetitionOpponent } | null>(null);
  const { game, settings, actions } = app;
  const { orientation, setOrientation } = app;

  useEffect(() => {
    const onKeyDown = (e: { code: string; target: EventTarget | null }) => {
      const el = e.target as HTMLElement | null;
      if (el?.closest('input, textarea, select')) return;
      if (e.code === 'KeyF') setOrientation(orientation === 'w' ? 'b' : 'w');
      else if (e.code === 'ArrowLeft') actions.gotoPly(game.ply - 1);
      else if (e.code === 'ArrowRight') actions.gotoPly(game.ply + 1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [orientation, setOrientation, actions, game.ply]);

  const fen = fenAt(game);
  const turn = turnAt(game);
  const lastMove = game.ply > 0 ? (game.moves[game.ply - 1] as { from: string; to: string }) : null;
  const checkSquare = statusAt(game).inCheck ? findKingSquare(fen, turn) : null;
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
        <button className={view === 'competition' ? 'on' : ''} onClick={() => setView('competition')} aria-current={view === 'competition'}><Icon name="trophy" />Compétition</button>
        <button className={view === 'studio' ? 'on' : ''} onClick={() => setView('studio')} aria-current={view === 'studio'}><Icon name="studio" />Personnalités</button>
        <span className="spacer" />
        <button onClick={() => setShowEngines(true)}><Icon name="engine" />Moteurs</button>
        <button onClick={() => setShowPgn(true)}><Icon name="pgn" />PGN / FEN</button>
      </nav>

      <main className="center">
        {app.error && (
          <div className="banner err" role="alert">{app.error}<button onClick={() => app.setError(null)} aria-label="Fermer"><Icon name="close" size={16} /></button></div>
        )}
        <div className="board-wrap">
          <EvalBar score={app.evalView?.score ?? null} turn={app.evalView?.turn ?? turn} orientation={orientation} />
          <div className="board-col">
            {bar(top)}
            <ChessBoardContainer
              mode={mode} onModeChange={setMode} themeId={themeId} onThemeChange={changeTheme}
              pieceStyleId={pieceStyleId} onPieceStyleChange={changePieceStyle}
              pieceModelId={pieceModelId} onPieceModelChange={changePieceModel}
              onFlip={() => setOrientation(orientation === 'w' ? 'b' : 'w')}
              fen={fen} orientation={orientation} lastMove={lastMove} checkSquare={checkSquare} arrows={app.arrows}
              interactive={app.humanSide !== null} humanSide={app.humanSide}
              legalTargets={app.helpers.legalTargets} needsPromotion={app.helpers.needsPromotion} onMove={actions.humanMove}
            />
            {bar(bottom)}
            {app.status.result !== '*' && (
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
              random={app.random} onRandom={app.setRandom} onDraw={actions.drawRandom}
              onStartRandom={() => { setActiveCompetition(null); actions.startRandomGame(); }}
            />
            <MoveHistoryPanel game={game} status={app.status} onGoto={actions.gotoPly} />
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
            <MoveHistoryPanel game={game} status={app.status} onGoto={actions.gotoPly} />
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
      {showPgn && <PgnFenModal game={game} onLoad={actions.loadGame} onClose={() => setShowPgn(false)} />}
    </div>
  );
}
