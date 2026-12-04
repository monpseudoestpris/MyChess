import { useEffect, useState } from 'react';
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
import { PgnFenModal } from './components/game/PgnFenModal';
import { UciConsoleDrawer } from './components/game/UciConsoleDrawer';
import { PersonalityStudio } from './components/personality/PersonalityStudio';
import { Icon } from './components/ui/Icon';

type View = 'game' | 'studio';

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
  const [themeId, setThemeId] = useState('walnut-maple');
  const [showEngines, setShowEngines] = useState(false);
  const [showPgn, setShowPgn] = useState(false);
  const [consoleOpen, setConsoleOpen] = useState(false);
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
  const nameOf = (s: typeof settings.white) => (s.kind === 'human' ? 'Humain' : (s.displayName ?? engineName(s.engineId)));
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
              mode={mode} onModeChange={setMode} themeId={themeId} onThemeChange={setThemeId}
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
                <button className="primary" onClick={actions.startGame}>Rejouer</button>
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
              onStart={actions.startGame} onPause={actions.togglePause} onStop={actions.stopGame} onUndo={actions.undoMove}
              onResign={() => actions.resign(turn)} onOpenEngines={() => setShowEngines(true)}
              random={app.random} onRandom={app.setRandom} onDraw={actions.drawRandom} onStartRandom={actions.startRandomGame}
            />
            <MoveHistoryPanel game={game} status={app.status} onGoto={actions.gotoPly} />
            <AnalysisPanel
              engines={app.engines} on={app.analysisOn} onToggle={app.setAnalysisOn} engineId={app.analyzerEngineId}
              onEngine={app.setAnalyzerEngineId} multipv={app.multipv} onMultipv={app.setMultipv}
              arrows={app.showArrows} onArrows={app.setShowArrows} lines={app.lines}
            />
          </>
        ) : (
          <PersonalityStudio
            engines={app.engines}
            onUse={(engineId, personality, side) => {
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
