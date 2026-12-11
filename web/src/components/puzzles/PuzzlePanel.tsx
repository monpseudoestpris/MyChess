import { useState } from 'react';
import {
  formatPuzzleTheme,
  type AiCoachRequest,
  type AiCoachResponse,
  type EloUpdateResult,
  type PuzzleDatasetStatus,
  type PuzzleProgress,
} from '@rcg/shared';
import type { PuzzleSessionState } from '../../domain/puzzleSession';
import { fenAt } from '../../domain/chessGame';
import type { PuzzleFilterState } from '../../state/usePuzzleMode';
import type { AiSpeakingState } from '../../state/useAiCoach';
import { AiTutorCard } from '../ai/AiTutorCard';
import { PathPickerInput } from '../ui/FilePickerModal';
import { Icon } from '../ui/Icon';

interface Props {
  dataset: PuzzleDatasetStatus;
  progress: PuzzleProgress;
  loadingStatus: boolean;
  loadingFile: boolean;
  loadingNext: boolean;
  error: string | null;
  onDismissError: () => void;
  filter: PuzzleFilterState;
  onFilterChange: (next: PuzzleFilterState) => void;
  session: PuzzleSessionState | null;
  hintSquare: string | null;
  lastUpdate: EloUpdateResult | null;
  onLoadFile: (filePath: string) => void;
  onNext: (overrideFilter?: PuzzleFilterState) => void;
  onHint: () => void;
  onReveal: () => void;
  onRetry: () => void;
  onResetStats: () => void;
  onAnalyzeFen: (fen: string) => void;
  aiAvailable?: boolean;
  aiVoiceAvailable?: boolean;
  aiAutoSpeak?: boolean;
  aiSpeaking?: AiSpeakingState;
  onSpeakAi?: (text: string, sourceId: string) => void | Promise<void>;
  onStopAiSpeaking?: () => void;
  onAskAiCoach?: (req: AiCoachRequest, signal?: AbortSignal) => Promise<AiCoachResponse>;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} Ko`;
  return `${bytes} o`;
}

export function PuzzlePanel(p: Props) {
  const [fileInput, setFileInput] = useState(p.dataset.filePath ?? p.progress.filePath ?? '');
  const [showFilePicker, setShowFilePicker] = useState(false);

  const fileName = p.dataset.filePath ? p.dataset.filePath.split('/').pop() : null;
  const isFinished = p.session?.status === 'solved' || p.session?.status === 'failed';
  const canHint = p.session?.status === 'playing' || p.session?.status === 'wrong';

  const applyFilter = (patch: Partial<PuzzleFilterState>) => {
    const next = { ...p.filter, ...patch };
    p.onFilterChange(next);
  };

  return (
    <>
      <section className="panel">
        <div className="row between" style={{ marginBottom: 8 }}>
          <h2 style={{ marginBottom: 0 }}>Problèmes</h2>
          {p.dataset.loaded && (
            <button
              type="button"
              className="small"
              onClick={() => {
                setFileInput(p.dataset.filePath ?? '');
                setShowFilePicker((v) => !v);
              }}
            >
              {showFilePicker ? 'Fermer' : 'Changer de base'}
            </button>
          )}
        </div>

        <div className="puzzle-stats">
          <div>
            <span className="muted small">Elo tactique</span>
            <strong className="mono">{p.progress.rating}</strong>
          </div>
          <div>
            <span className="muted small">Série</span>
            <strong className="mono">{p.progress.streak} <span className="muted small">(max {p.progress.bestStreak})</span></strong>
          </div>
          <div>
            <span className="muted small">Bilan</span>
            <strong className="mono">{p.progress.solved} / {p.progress.solved + p.progress.failed}</strong>
          </div>
        </div>

        {p.error && (
          <div className="banner err" role="alert" style={{ marginTop: 10 }}>
            <span className="small">{p.error}</span>
            <button type="button" onClick={p.onDismissError} aria-label="Fermer"><Icon name="close" size={14} /></button>
          </div>
        )}

        {p.loadingStatus && !p.dataset.loaded && (
          <p className="muted small" style={{ marginTop: 10 }}>Chargement de la base de problèmes…</p>
        )}

        {(!p.dataset.loaded || showFilePicker) && (
          <div className="puzzle-loader" style={{ marginTop: 10 }}>
            {!p.dataset.loaded && (
              <p className="muted small" style={{ margin: '0 0 8px' }}>
                Sélectionnez votre fichier local <code>lichess_db_puzzle.csv.zst</code> (ou <code>.csv</code>) pour lancer des problèmes tactiques hors ligne.
              </p>
            )}
            <label className="small muted" style={{ display: 'block', marginBottom: 4 }}>
              Fichier Lichess (.csv.zst ou .csv)
            </label>
            <PathPickerInput
              mode="file"
              value={fileInput}
              onChange={setFileInput}
              placeholder="/chemin/vers/lichess_db_puzzle.csv.zst"
              title="Choisir lichess_db_puzzle.csv.zst"
            />
            <div className="row between" style={{ marginTop: 8 }}>
              <button
                type="button"
                className="primary"
                disabled={p.loadingFile || !fileInput.trim()}
                onClick={() => {
                  p.onLoadFile(fileInput);
                  setShowFilePicker(false);
                }}
              >
                {p.loadingFile ? 'Indexation…' : 'Charger la base'}
              </button>
              {p.progress.solved + p.progress.failed > 0 && (
                <button type="button" className="small" onClick={p.onResetStats}>
                  Réinitialiser stats
                </button>
              )}
            </div>
          </div>
        )}

        {p.dataset.loaded && !showFilePicker && (
          <div className="muted small mono" style={{ marginTop: 8, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={p.dataset.filePath ?? undefined}>
            {fileName} · {p.dataset.indexedCount.toLocaleString('fr-FR')} indexés{p.dataset.fileSizeBytes ? ` · ${formatBytes(p.dataset.fileSizeBytes)}` : ''}
          </div>
        )}
      </section>

      {p.dataset.loaded && (
        <>
          <section className="panel">
            <h3>Filtres</h3>
            <label className="check small" style={{ marginBottom: 8 }}>
              <input
                type="checkbox"
                checked={p.filter.adaptive}
                onChange={(e) => applyFilter({ adaptive: e.target.checked })}
              />
              Niveau adaptatif ({Math.max(400, p.progress.rating - 150)}–{Math.min(3500, p.progress.rating + 150)} Elo)
            </label>

            {!p.filter.adaptive && (
              <div className="row" style={{ marginBottom: 8 }}>
                <label className="small muted" style={{ flex: 1 }}>
                  Elo min
                  <input
                    type="number"
                    className="mono"
                    style={{ width: '100%', marginTop: 2 }}
                    min={400}
                    max={3500}
                    step={50}
                    value={p.filter.minRating}
                    onChange={(e) => applyFilter({ minRating: Number(e.target.value) || 400 })}
                  />
                </label>
                <label className="small muted" style={{ flex: 1 }}>
                  Elo max
                  <input
                    type="number"
                    className="mono"
                    style={{ width: '100%', marginTop: 2 }}
                    min={400}
                    max={3500}
                    step={50}
                    value={p.filter.maxRating}
                    onChange={(e) => applyFilter({ maxRating: Number(e.target.value) || 3000 })}
                  />
                </label>
              </div>
            )}

            <label className="small muted" style={{ display: 'block', marginBottom: 8 }}>
              Thème tactique
              <select
                style={{ width: '100%', marginTop: 4 }}
                value={p.filter.theme}
                onChange={(e) => {
                  const next = { ...p.filter, theme: e.target.value };
                  p.onFilterChange(next);
                  p.onNext(next);
                }}
              >
                <option value="">Tous les thèmes</option>
                {p.dataset.themes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {formatPuzzleTheme(t.id)} ({t.count})
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              className={isFinished || !p.session ? 'primary' : ''}
              style={{ width: '100%' }}
              disabled={p.loadingNext}
              onClick={() => p.onNext()}
            >
              {p.loadingNext ? 'Recherche…' : 'Problème suivant'}
            </button>
          </section>

          {p.session && (
            <section className="panel">
              <div className="row between" style={{ marginBottom: 8 }}>
                <strong>
                  {p.session.playerColor === 'w' ? 'Trait aux Blancs' : 'Trait aux Noirs'}
                </strong>
                <span className="chip mono">
                  #{p.session.puzzle.id}{isFinished ? ` · ${p.session.puzzle.rating} Elo` : ''}
                </span>
              </div>

              {p.session.status === 'intro' && (
                <p className="note muted">Mise en place de la position…</p>
              )}
              {p.session.status === 'playing' && (
                <p className="note">Trouvez le meilleur coup.</p>
              )}
              {p.session.status === 'replying' && (
                <p className="note ok"><Icon name="check" size={14} /> Bon coup ! Réponse adverse…</p>
              )}
              {p.session.status === 'wrong' && (
                <p className="note err" role="status">
                  Coup incorrect{p.session.lastWrongSan ? ` (${p.session.lastWrongSan})` : ''} — réessayez.
                </p>
              )}
              {p.session.status === 'solved' && (
                <p className="note ok" role="status">
                  <Icon name="check" size={14} />
                  {p.session.mistakes === 0 && !p.session.usedHint
                    ? 'Problème résolu !'
                    : 'Problème terminé (avec aide/erreur).'}
                  {p.lastUpdate && (
                    <span className="mono" style={{ marginLeft: 4 }}>
                      ({p.lastUpdate.delta >= 0 ? `+${p.lastUpdate.delta}` : p.lastUpdate.delta} Elo)
                    </span>
                  )}
                </p>
              )}
              {p.session.status === 'failed' && (
                <p className="note err" role="status">
                  Solution révélée.
                  {p.lastUpdate && (
                    <span className="mono" style={{ marginLeft: 4 }}>
                      ({p.lastUpdate.delta >= 0 ? `+${p.lastUpdate.delta}` : p.lastUpdate.delta} Elo)
                    </span>
                  )}
                </p>
              )}

              {p.hintSquare && p.session.hintLevel === 1 && (
                <p className="note" style={{ color: 'var(--accent-hi)' }}>
                  Indice : déplacez la pièce en <strong className="mono">{p.hintSquare}</strong>.
                </p>
              )}

              <div className="row wrap" style={{ marginTop: 10 }}>
                {canHint && (
                  <>
                    <button type="button" onClick={p.onHint}>
                      {p.session.hintLevel === 0 ? 'Indice' : 'Montrer le coup'}
                    </button>
                    <button type="button" onClick={p.onReveal}>
                      Solution
                    </button>
                  </>
                )}
                {isFinished && (
                  <>
                    <button type="button" className="primary" disabled={p.loadingNext} onClick={() => p.onNext()}>
                      Suivant
                    </button>
                    <button type="button" onClick={p.onRetry}>
                      <Icon name="reset" size={14} /> Rejouer
                    </button>
                    <button type="button" onClick={() => p.onAnalyzeFen(p.session!.game.moves[0]?.fen ?? p.session!.puzzle.fen)}>
                      Analyser
                    </button>
                  </>
                )}
              </div>

              {canHint && p.aiAvailable && p.onAskAiCoach && (
                <div style={{ marginTop: 10 }}>
                  <AiTutorCard
                    available={p.aiAvailable}
                    contextKey={`puzzle-hint-${p.session.puzzle.id}-${p.session.moveIndex}`}
                    title="Indice Prof IA (sans spoiler)"
                    buttonLabel="Indice pédagogique (IA)"
                    compact
                    onAsk={p.onAskAiCoach}
                    voiceAvailable={p.aiVoiceAvailable}
                    autoSpeak={p.aiAutoSpeak}
                    speaking={p.aiSpeaking}
                    onSpeak={p.onSpeakAi}
                    onStopSpeaking={p.onStopAiSpeaking}
                    buildRequest={() => {
                      const s = p.session!;
                      return {
                        kind: 'hint',
                        context: {
                          fen: fenAt(s.game),
                          sideToMove: s.playerColor,
                          playerColor: s.playerColor,
                          puzzleThemes: s.puzzle.themes.slice(0, 6),
                          hiddenSolutionSan: s.puzzle.moves[s.moveIndex],
                          hintLevel: s.hintLevel >= 1 ? 2 : 1,
                        },
                      };
                    }}
                  />
                </div>
              )}

              {isFinished && p.session.puzzle.themes.length > 0 && (
                <div className="puzzle-themes" style={{ marginTop: 12 }}>
                  {p.session.puzzle.themes.map((t) => (
                    <span key={t} className="chip">{formatPuzzleTheme(t)}</span>
                  ))}
                </div>
              )}

              {isFinished && p.session.puzzle.gameUrl && (
                <div style={{ marginTop: 10 }}>
                  <a
                    href={p.session.puzzle.gameUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="small"
                    style={{ color: 'var(--accent-hi)' }}
                  >
                    Voir la partie sur Lichess ↗
                  </a>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </>
  );
}
