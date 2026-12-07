import { useState, type FormEvent } from 'react';
import type { GameDbInfo, RecentDatabase } from '@rcg/shared';
import type { GameTree } from '../../domain/gameTree';
import { guessAccuracy, type GuessSession, type GuessStats } from '../../domain/guessMoveSession';
import { EMPTY_MATE_FILTER, type MateFilterState } from '../../state/useMateTrainer';
import { FilePickerModal } from '../ui/FilePickerModal';
import { Icon } from '../ui/Icon';
import s from './MateTrainerPanel.module.css';

interface Props {
  database: GameDbInfo;
  recent: RecentDatabase[];
  movesBeforeMate: number;
  filter: MateFilterState;
  tree: GameTree | null;
  session: GuessSession | null;
  stats: GuessStats;
  matesSolved: number;
  hintSquare: string | null;
  loadingDb: boolean;
  loadingNext: boolean;
  error: string | null;
  onDismissError: () => void;
  onOpenDatabase: (filePath: string) => void;
  onMovesBeforeMateChange: (n: number) => void;
  onFilterChange: (next: MateFilterState) => void;
  onNextMate: (overrideMoves?: number, overrideFilter?: MateFilterState) => void;
  onHint: () => void;
  onReveal: () => void;
  onRetry: () => void;
  onResetStats: () => void;
  onOpenInViewer: (gameIndex: number) => void;
  onAnalyzeGame: (tree: GameTree) => void;
}

const QUICK_MOVES = [1, 2, 3, 4, 5] as const;
const EXTRA_MOVES = [6, 7, 8, 9, 10] as const;

export function MateTrainerPanel({
  database,
  recent,
  movesBeforeMate,
  filter,
  tree,
  session,
  stats,
  matesSolved,
  hintSquare,
  loadingDb,
  loadingNext,
  error,
  onDismissError,
  onOpenDatabase,
  onMovesBeforeMateChange,
  onFilterChange,
  onNextMate,
  onHint,
  onReveal,
  onRetry,
  onResetStats,
  onOpenInViewer,
  onAnalyzeGame,
}: Props) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const isPlaying = session?.status === 'playing';
  const isFinished = Boolean(session && session.status !== 'playing');
  const sideLabel = session ? (session.playerColor === 'w' ? 'Blancs' : 'Noirs') : null;
  const remaining = session?.mateMovesRemaining ?? movesBeforeMate;
  const totalInPuzzle = session?.mateMovesTotal ?? movesBeforeMate;

  const handleFilterSubmit = (e: FormEvent) => {
    e.preventDefault();
    onNextMate(movesBeforeMate, filter);
  };

  const resetFilters = () => {
    onFilterChange(EMPTY_MATE_FILTER);
  };

  const hasFilters = Boolean(
    filter.player.trim()
    || filter.eco.trim()
    || filter.result
    || filter.minElo.trim()
    || filter.minYear.trim()
    || filter.maxYear.trim(),
  );

  return (
    <div className={s.panelStack}>
      <section className="panel" aria-label="Entraînement aux mats depuis la base">
        <div className="row spread" style={{ marginBottom: 8 }}>
          <h2 style={{ marginBottom: 0 }}>Mats de la base</h2>
          <button type="button" className="small" onClick={() => setPickerOpen(true)} disabled={loadingDb}>
            {loadingDb ? 'Ouverture…' : (database.loaded ? 'Changer de base' : 'Ouvrir (.si5 / .si4 / .pgn)')}
          </button>
        </div>

        {error && (
          <div className="note err row spread" role="alert" style={{ marginBottom: 8 }}>
            <span className="small">{error}</span>
            <button type="button" onClick={onDismissError} aria-label="Fermer">
              <Icon name="close" size={14} />
            </button>
          </div>
        )}

        {database.loaded ? (
          <div className="viewer-db-meta" style={{ marginBottom: 10 }}>
            <div className="row spread" style={{ gap: 6 }}>
              <strong className="truncate" title={database.filePath ?? ''}>{database.name}</strong>
              <span className="chip mono">{database.format?.toUpperCase()}</span>
            </div>
            <div className="muted small mono">
              {database.totalGames.toLocaleString('fr-FR')} parties · extraction des mats à la volée
            </div>
          </div>
        ) : (
          <p className="muted small" style={{ margin: '0 0 10px' }}>
            Ouvrez votre base <code>.si5</code> (ou <code>.si4</code> / <code>.pgn</code>) pour extraire des parties terminées par échec et mat et chercher le mat côté vainqueur.
          </p>
        )}

        {recent.length > 0 && !database.loaded && (
          <label className="field-inline small" style={{ marginBottom: 10 }}>
            <span className="muted">Récentes :</span>
            <select
              value={database.filePath ?? ''}
              onChange={(e) => { if (e.target.value) onOpenDatabase(e.target.value); }}
              disabled={loadingDb}
            >
              <option value="">— Choisir une base —</option>
              {recent.map((r) => (
                <option key={r.filePath} value={r.filePath}>
                  [{r.format.toUpperCase()}] {r.name} ({r.totalGames.toLocaleString('fr-FR')})
                </option>
              ))}
            </select>
          </label>
        )}

        {database.loaded && (
          <>
            <div className={s.movesSection}>
              <div className={s.movesLabelRow}>
                <span className="small muted">Coups avant le mat (côté vainqueur)</span>
                <strong className="small mono">{movesBeforeMate} coup{movesBeforeMate > 1 ? 's' : ''}</strong>
              </div>
              <div className={s.movesPills} role="group" aria-label="Nombre de coups avant le mat">
                {QUICK_MOVES.map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`small ${s.movePill} ${movesBeforeMate === n ? 'primary' : ''}`}
                    aria-pressed={movesBeforeMate === n}
                    onClick={() => onMovesBeforeMateChange(n)}
                  >
                    {n}
                  </button>
                ))}
                <select
                  className={`small ${s.moreSelect}`}
                  aria-label="Plus de coups avant le mat"
                  value={movesBeforeMate > 5 ? movesBeforeMate : ''}
                  onChange={(e) => {
                    const n = Number.parseInt(e.target.value, 10);
                    if (Number.isFinite(n)) onMovesBeforeMateChange(n);
                  }}
                >
                  <option value="">6+…</option>
                  {EXTRA_MOVES.map((n) => (
                    <option key={n} value={n}>{n} coups</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="row wrap" style={{ gap: 6, marginTop: 10 }}>
              <button
                type="button"
                className="primary"
                style={{ flex: 1 }}
                disabled={loadingNext}
                onClick={() => onNextMate()}
              >
                <Icon name="sparkles" size={15} />
                {loadingNext ? 'Recherche d’un mat…' : (session ? 'Mat suivant' : 'Tirer un mat')}
              </button>
              <button
                type="button"
                className="small"
                onClick={() => setFiltersOpen((v) => !v)}
                aria-expanded={filtersOpen}
              >
                <Icon name="sliders" size={14} /> {filtersOpen ? 'Masquer' : `Filtres${hasFilters ? ' •' : ''}`}
              </button>
            </div>

            {filtersOpen && (
              <form className={s.filtersGrid} onSubmit={handleFilterSubmit} style={{ marginTop: 10 }}>
                <input
                  placeholder="Joueur (ex: Tal, Kasparov)"
                  value={filter.player}
                  onChange={(e) => onFilterChange({ ...filter, player: e.target.value })}
                />
                <div className={s.filtersRow}>
                  <select
                    aria-label="Camp vainqueur"
                    value={filter.result}
                    onChange={(e) => onFilterChange({ ...filter, result: e.target.value as MateFilterState['result'] })}
                  >
                    <option value="">Blancs ou Noirs</option>
                    <option value="1-0">Blancs matent (1-0)</option>
                    <option value="0-1">Noirs matent (0-1)</option>
                  </select>
                  <input
                    placeholder="ECO (ex: B90)"
                    value={filter.eco}
                    onChange={(e) => onFilterChange({ ...filter, eco: e.target.value })}
                  />
                </div>
                <div className={s.filtersRow}>
                  <input
                    type="number"
                    placeholder="Elo min"
                    value={filter.minElo}
                    onChange={(e) => onFilterChange({ ...filter, minElo: e.target.value })}
                  />
                  <input
                    type="number"
                    placeholder="Année min"
                    value={filter.minYear}
                    onChange={(e) => onFilterChange({ ...filter, minYear: e.target.value })}
                  />
                  <input
                    type="number"
                    placeholder="Année max"
                    value={filter.maxYear}
                    onChange={(e) => onFilterChange({ ...filter, maxYear: e.target.value })}
                  />
                </div>
                <div className="row" style={{ gap: 6 }}>
                  <button type="submit" className="primary small" disabled={loadingNext}>
                    Appliquer et tirer
                  </button>
                  <button type="button" className="small" onClick={resetFilters} disabled={!hasFilters}>
                    Réinitialiser
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </section>

      {session && tree && (
        <section className={`${s.statusCard} ${session.status === 'solved' ? s.statusCardSolved : ''}`} aria-live="polite">
          <div className={s.statusHeader}>
            <span className={s.statusTitle}>
              {isPlaying
                ? (remaining === 1
                  ? `Mat en 1 coup · Trait aux ${sideLabel}`
                  : `Encore ${remaining} coups avant le mat · ${sideLabel}`)
                : (session.status === 'solved' ? 'Échec et mat trouvé !' : 'Solution révélée')}
            </span>
            <span className="chip mono">
              {totalInPuzzle} coup{totalInPuzzle > 1 ? 's' : ''}
            </span>
          </div>

          {hintSquare && isPlaying && (
            <p className="note small" style={{ margin: 0 }}>
              Indice : jouez la pièce en <strong className="mono">{hintSquare}</strong>
              {session.hintLevel >= 2 ? ' (flèche affichée sur le plateau).' : '.'}
            </p>
          )}

          {session.feedback && (
            <p
              className={`note small ${session.feedback.kind === 'wrong' ? 'err' : ''}`}
              role="status"
              style={{ margin: 0 }}
            >
              {session.feedback.text}
            </p>
          )}

          {isPlaying && (
            <div className="row wrap" style={{ gap: 6 }}>
              <button type="button" className="small" onClick={onHint} disabled={session.hintLevel >= 2}>
                {session.hintLevel === 0 ? 'Indice (pièce)' : 'Indice (flèche)'}
              </button>
              <button type="button" className="small" onClick={onReveal}>
                Révéler le coup
              </button>
            </div>
          )}

          {isFinished && (
            <>
              <div className={s.gameMeta}>
                <strong className="small truncate">
                  {tree.game.summary.white}
                  {tree.game.summary.whiteElo ? ` (${tree.game.summary.whiteElo})` : ''} – {tree.game.summary.black}
                  {tree.game.summary.blackElo ? ` (${tree.game.summary.blackElo})` : ''}
                </strong>
                <span className="muted small truncate">
                  {[tree.game.summary.event, tree.game.summary.year ?? tree.game.summary.date.slice(0, 4), tree.game.summary.eco, tree.game.summary.result].filter(Boolean).join(' · ')}
                </span>
              </div>
              <div className="row wrap" style={{ gap: 6 }}>
                <button type="button" className="small" onClick={onRetry}>
                  <Icon name="reset" size={14} /> Rejouer
                </button>
                <button type="button" className="small" onClick={() => onOpenInViewer(tree.game.index)}>
                  <Icon name="database" size={14} /> Voir dans Bases
                </button>
                <button type="button" className="small" onClick={() => onAnalyzeGame(tree)}>
                  <Icon name="sparkles" size={14} /> Analyser
                </button>
              </div>
            </>
          )}
        </section>
      )}

      {database.loaded && (
        <section className="panel">
          <div className="row spread" style={{ marginBottom: 8 }}>
            <h3 style={{ margin: 0 }}>Session</h3>
            {(stats.total > 0 || matesSolved > 0) && (
              <button type="button" className="small" onClick={onResetStats}>
                Réinitialiser
              </button>
            )}
          </div>
          <div className={s.statsGrid}>
            <div className={s.statCell}>
              <span className="muted small">Mats résolus</span>
              <strong className={s.statValue}>{matesSolved}</strong>
            </div>
            <div className={s.statCell}>
              <span className="muted small">Précision</span>
              <strong className={s.statValue}>{guessAccuracy(stats)} %</strong>
            </div>
            <div className={s.statCell}>
              <span className="muted small">Série</span>
              <strong className={s.statValue}>{stats.streak} <span className="muted small">({stats.bestStreak})</span></strong>
            </div>
          </div>
        </section>
      )}

      {pickerOpen && (
        <FilePickerModal
          mode="file"
          initialPath={database.filePath ?? undefined}
          title="Ouvrir une base (.si5, .si4 ou .pgn)"
          onSelect={(fp) => { setPickerOpen(false); onOpenDatabase(fp); }}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </div>
  );
}
