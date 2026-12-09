import type { GuessSession, GuessSideChoice, ViewerMode } from '../../domain/guessMoveSession';
import { guessAccuracy } from '../../domain/guessMoveSession';
import type { GameTree } from '../../domain/gameTree';
import { Icon } from '../ui/Icon';

interface Props {
  mode: ViewerMode;
  sideChoice: GuessSideChoice;
  startPly: number;
  session: GuessSession | null;
  tree: GameTree | null;
  hintSquare: string | null;
  loading: boolean;
  onModeChange: (mode: ViewerMode) => void;
  onSideChoiceChange: (side: GuessSideChoice) => void;
  onStartPlyChange: (ply: number) => void;
  onStartGuessOnCurrent: () => void;
  onStartRandomGuess: () => void;
  onHint: () => void;
  onReveal: () => void;
  onViewFullGame: () => void;
  hasToleranceEngine?: boolean;
  engineTolerance?: boolean;
  verifyingGuess?: boolean;
  onEngineToleranceChange?: (v: boolean) => void;
}

export function GuessMoveControls({
  mode,
  sideChoice,
  startPly,
  session,
  tree,
  hintSquare,
  loading,
  onModeChange,
  onSideChoiceChange,
  onStartPlyChange,
  onStartGuessOnCurrent,
  onStartRandomGuess,
  onHint,
  onReveal,
  onViewFullGame,
  hasToleranceEngine = false,
  engineTolerance = true,
  verifyingGuess = false,
  onEngineToleranceChange,
}: Props) {
  return (
    <div className="guess-box">
      <div className="guess-tabs" role="tablist" aria-label="Mode du viewer">
        <button type="button" role="tab" aria-selected={mode === 'browse'} className={`small ${mode === 'browse' ? 'primary' : ''}`} onClick={() => onModeChange('browse')}>
          Lecture
        </button>
        <button type="button" role="tab" aria-selected={mode === 'guess-game'} className={`small ${mode === 'guess-game' ? 'primary' : ''}`} onClick={() => onModeChange('guess-game')}>
          Deviner la partie
        </button>
        <button type="button" role="tab" aria-selected={mode === 'guess-single'} className={`small ${mode === 'guess-single' ? 'primary' : ''}`} onClick={() => onModeChange('guess-single')}>
          1 coup au hasard
        </button>
      </div>

      {mode === 'guess-game' && (
        <>
          <div className="row wrap" style={{ gap: 6 }}>
            <select
              className="small"
              aria-label="Camp à deviner"
              value={sideChoice}
              onChange={(e) => onSideChoiceChange(e.target.value as GuessSideChoice)}
              style={{ flex: 1 }}
            >
              <option value="winner">Camp du vainqueur</option>
              <option value="w">Blancs</option>
              <option value="b">Noirs</option>
            </select>
            <select
              className="small"
              aria-label="Coup de départ"
              value={startPly}
              onChange={(e) => onStartPlyChange(Number(e.target.value))}
              style={{ flex: 1 }}
            >
              <option value={0}>Depuis le début</option>
              <option value={10}>Après le coup 5</option>
              <option value={16}>Après le coup 8</option>
            </select>
          </div>
          <div className="row wrap" style={{ gap: 6 }}>
            <button type="button" className="primary small" onClick={onStartRandomGuess} disabled={loading}>
              <Icon name="sparkles" size={14} /> Partie au hasard
            </button>
            {tree && (
              <button type="button" className="small" onClick={onStartGuessOnCurrent} disabled={loading}>
                Sur cette partie
              </button>
            )}
          </div>
        </>
      )}

      {mode === 'guess-single' && (
        <div className="row wrap" style={{ gap: 6 }}>
          <button type="button" className="primary small" onClick={onStartRandomGuess} disabled={loading}>
            <Icon name="sparkles" size={14} /> {session ? 'Position suivante' : 'Tirer un coup au hasard'}
          </button>
          {tree && session && session.status !== 'playing' && (
            <button type="button" className="small" onClick={onViewFullGame}>
              Voir la partie complète
            </button>
          )}
        </div>
      )}

      {mode !== 'browse' && hasToleranceEngine && onEngineToleranceChange && (
        <label
          className="check small"
          style={{ marginTop: 4 }}
          title="Accepte toute alternative que Stockfish évalue à moins de 0,30 pion (3,5 % Win) du meilleur coup"
        >
          <input
            type="checkbox"
            checked={engineTolerance}
            onChange={(e) => onEngineToleranceChange(e.target.checked)}
          />
          <span>Tolérance Stockfish (valide les alternatives ≤ 0,3 pion)</span>
        </label>
      )}

      {mode !== 'browse' && session && (
        <>
          <div className="guess-stats small">
            <div>
              <span className="muted">Précision</span>
              <strong className="mono">{guessAccuracy(session.stats)} %</strong>
            </div>
            <div>
              <span className="muted">Coups</span>
              <strong className="mono">{session.stats.firstTry + session.stats.withRetry}/{session.stats.total}</strong>
            </div>
            <div>
              <span className="muted">Série</span>
              <strong className="mono">{session.stats.streak}</strong>
            </div>
          </div>

          {hintSquare && session.status === 'playing' && (
            <p className="note small">
              Indice : jouez la pièce en <strong className="mono">{hintSquare}</strong>
              {session.hintLevel >= 2 ? ' (flèche affichée sur le plateau).' : '.'}
            </p>
          )}

          {verifyingGuess && (
            <p className="note small" role="status">
              Stockfish vérifie la valeur de votre alternative…
            </p>
          )}

          {session.feedback && !verifyingGuess && (
            <p className={`note small ${session.feedback.kind === 'wrong' ? 'err' : ''}`} role="status">
              {session.feedback.text}
            </p>
          )}

          {session.status === 'playing' && (
            <div className="row wrap" style={{ gap: 6 }}>
              <button type="button" className="small" onClick={onHint} disabled={session.hintLevel >= 2}>
                {session.hintLevel === 0 ? 'Indice (pièce)' : 'Indice (flèche)'}
              </button>
              <button type="button" className="small" onClick={onReveal}>
                Révéler le coup
              </button>
              <button type="button" className="small" onClick={onViewFullGame}>
                Quitter vers lecture
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
