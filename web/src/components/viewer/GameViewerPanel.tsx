import { useState, type FormEvent, type ReactNode } from 'react';
import type { GameDbInfo, GameFilter, GamePage, GameResultTag, RecentDatabase } from '@rcg/shared';
import type { GameTree } from '../../domain/gameTree';
import { treeToPgn } from '../../domain/gameTree';
import { FilePickerModal } from '../ui/FilePickerModal';
import { Icon } from '../ui/Icon';
import { PlayerIndexView } from './PlayerIndexView';

interface Props {
  database: GameDbInfo;
  recent: RecentDatabase[];
  filter: GameFilter;
  pageData: GamePage | null;
  tree: GameTree | null;
  currentFen: string;
  loadingDb: boolean;
  loadingList: boolean;
  loadingGame: boolean;
  error: string | null;
  onDismissError: () => void;
  onOpenDatabase: (filePath: string) => void;
  onApplyFilter: (filter: GameFilter) => void;
  onSelectGame: (index: number) => void;
  onPickRandom: () => void;
  onStepGame: (delta: -1 | 1) => void;
  onPlayFromPosition: () => void;
  children?: ReactNode;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} Go`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} Mo`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${bytes} o`;
}

export function GameViewerPanel({
  database,
  recent,
  filter,
  pageData,
  tree,
  currentFen,
  loadingDb,
  loadingList,
  loadingGame,
  error,
  onDismissError,
  onOpenDatabase,
  onApplyFilter,
  onSelectGame,
  onPickRandom,
  onStepGame,
  onPlayFromPosition,
  children,
}: Props) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [browseTab, setBrowseTab] = useState<'games' | 'players'>('games');
  const [copied, setCopied] = useState<string | null>(null);

  // Brouillon de formulaire de filtres
  const [player, setPlayer] = useState(filter.player ?? '');
  const [event, setEvent] = useState(filter.event ?? '');
  const [eco, setEco] = useState(filter.eco ?? '');
  const [result, setResult] = useState<string>(filter.result ?? '');
  const [minYear, setMinYear] = useState(filter.minYear ? String(filter.minYear) : '');
  const [maxYear, setMaxYear] = useState(filter.maxYear ? String(filter.maxYear) : '');
  const [minElo, setMinElo] = useState(filter.minElo ? String(filter.minElo) : '');
  const [maxElo, setMaxElo] = useState(filter.maxElo ? String(filter.maxElo) : '');
  const [endsInMate, setEndsInMate] = useState(Boolean(filter.endsInMate));

  const submitFilter = (e: FormEvent) => {
    e.preventDefault();
    const parseOpt = (s: string) => {
      const n = Number.parseInt(s.trim(), 10);
      return Number.isFinite(n) && n > 0 ? n : undefined;
    };
    const next: GameFilter = {
      page: 1,
      pageSize: filter.pageSize ?? 50,
      ...(player.trim() ? { player: player.trim() } : {}),
      ...(event.trim() ? { event: event.trim() } : {}),
      ...(eco.trim() ? { eco: eco.trim().toUpperCase() } : {}),
      ...(result ? { result: result as GameResultTag } : {}),
      ...(parseOpt(minYear) !== undefined ? { minYear: parseOpt(minYear) } : {}),
      ...(parseOpt(maxYear) !== undefined ? { maxYear: parseOpt(maxYear) } : {}),
      ...(parseOpt(minElo) !== undefined ? { minElo: parseOpt(minElo) } : {}),
      ...(parseOpt(maxElo) !== undefined ? { maxElo: parseOpt(maxElo) } : {}),
      ...(endsInMate ? { endsInMate: true } : {}),
    };
    onApplyFilter(next);
  };

  const resetFilters = () => {
    setPlayer('');
    setEvent('');
    setEco('');
    setResult('');
    setMinYear('');
    setMaxYear('');
    setMinElo('');
    setMaxElo('');
    setEndsInMate(false);
    onApplyFilter({ page: 1, pageSize: filter.pageSize ?? 50 });
  };

  const copyText = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      window.setTimeout(() => setCopied(null), 1600);
    } catch {
      /* clipboard indisponible */
    }
  };

  const selectPlayerFromIndex = (name: string) => {
    setPlayer(name);
    setBrowseTab('games');
    onApplyFilter({
      ...filter,
      player: name,
      page: 1,
      pageSize: filter.pageSize ?? 50,
    });
  };

  const clearActivePlayer = () => {
    setPlayer('');
    const { player: _removed, ...rest } = filter;
    onApplyFilter({ ...rest, page: 1, pageSize: filter.pageSize ?? 50 });
  };

  const curPage = pageData?.page ?? filter.page ?? 1;
  const totalMatchesText = pageData
    ? (pageData.totalMatches !== null
      ? `${pageData.totalMatches.toLocaleString('fr-FR')} partie${pageData.totalMatches > 1 ? 's' : ''}`
      : `${pageData.items.length}+ (scan partiel)`)
    : '';

  return (
    <section className="panel viewer-panel" aria-label="Base de parties">
      <div className="row spread">
        <h2>Bases de parties</h2>
        <button type="button" className="primary small" onClick={() => setPickerOpen(true)} disabled={loadingDb}>
          {loadingDb ? 'Ouverture…' : 'Ouvrir (.si5 / .si4 / .pgn)'}
        </button>
      </div>

      {error && (
        <div className="note err row spread" role="alert">
          <span className="small">{error}</span>
          <button type="button" onClick={onDismissError} aria-label="Fermer"><Icon name="close" size={14} /></button>
        </div>
      )}

      {database.loaded ? (
        <div className="viewer-db-meta">
          <div className="row spread" style={{ gap: 6 }}>
            <strong className="truncate" title={database.filePath ?? ''}>{database.name}</strong>
            <span className="chip mono">{database.format?.toUpperCase()}</span>
          </div>
          <div className="row spread muted small mono">
            <span>{database.totalGames.toLocaleString('fr-FR')} parties</span>
            {database.sizeBytes ? <span>{formatBytes(database.sizeBytes)}</span> : null}
          </div>
        </div>
      ) : (
        <p className="muted small">
          Ouvrez une base locale <code>.si5</code>, <code>.si4</code> ou <code>.pgn</code> pour parcourir, filtrer, analyser ou deviner les coups.
        </p>
      )}

      {recent.length > 0 && (
        <label className="field-inline small">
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

      {children}

      {database.loaded && (
        <>
          <div className="row spread wrap" style={{ gap: 6 }}>
            <div className="seg" role="tablist" aria-label="Vue de la base">
              <button
                type="button"
                role="tab"
                aria-selected={browseTab === 'games'}
                className={browseTab === 'games' ? 'on' : ''}
                onClick={() => setBrowseTab('games')}
              >
                Parties
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={browseTab === 'players'}
                className={browseTab === 'players' ? 'on' : ''}
                onClick={() => setBrowseTab('players')}
              >
                Joueurs
              </button>
            </div>
            <div className="row wrap" style={{ gap: 6 }}>
              <button type="button" className="primary small" onClick={onPickRandom} disabled={loadingGame}>
                <Icon name="sparkles" size={14} /> Hasard
              </button>
              {browseTab === 'games' && (
                <button type="button" className="small" onClick={() => setFiltersOpen((v) => !v)}>
                  {filtersOpen ? 'Masquer filtres' : 'Filtres'}
                </button>
              )}
              {tree && (
                <>
                  <button type="button" className="small" onClick={() => onStepGame(-1)} disabled={loadingGame} title="Partie précédente">←</button>
                  <button type="button" className="small" onClick={() => onStepGame(1)} disabled={loadingGame} title="Partie suivante">→</button>
                </>
              )}
            </div>
          </div>

          {browseTab === 'players' ? (
            <PlayerIndexView
              databasePath={database.filePath}
              activePlayer={filter.player}
              onSelectPlayer={selectPlayerFromIndex}
            />
          ) : (
            <>
              {filter.player && (
                <div className="row spread" style={{ padding: '4px 8px', borderRadius: 8, background: 'var(--accent-tint)', border: '1px solid var(--border-accent)' }}>
                  <span className="small truncate">
                    Joueur : <strong>{filter.player}</strong>
                  </span>
                  <button
                    type="button"
                    className="icon"
                    onClick={clearActivePlayer}
                    title="Retirer le filtre joueur"
                    aria-label="Retirer le filtre joueur"
                  >
                    <Icon name="close" size={13} />
                  </button>
                </div>
              )}

              {filtersOpen && (
                <form className="viewer-filters" onSubmit={submitFilter}>
                  <input placeholder="Joueur (Blancs ou Noirs)" value={player} onChange={(e) => setPlayer(e.target.value)} />
                  <input placeholder="Événement" value={event} onChange={(e) => setEvent(e.target.value)} />
                  <div className="row" style={{ gap: 6 }}>
                    <input placeholder="ECO (ex: C65)" value={eco} onChange={(e) => setEco(e.target.value)} style={{ flex: 1 }} />
                    <select value={result} onChange={(e) => setResult(e.target.value)} style={{ flex: 1 }}>
                      <option value="">Tous résultats</option>
                      <option value="1-0">1-0</option>
                      <option value="0-1">0-1</option>
                      <option value="1/2-1/2">1/2-1/2</option>
                      <option value="*">*</option>
                    </select>
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <input type="number" placeholder="Année min" value={minYear} onChange={(e) => setMinYear(e.target.value)} style={{ flex: 1 }} />
                    <input type="number" placeholder="Année max" value={maxYear} onChange={(e) => setMaxYear(e.target.value)} style={{ flex: 1 }} />
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <input type="number" placeholder="Elo min (ex: 1400)" value={minElo} onChange={(e) => setMinElo(e.target.value)} style={{ flex: 1 }} />
                    <input type="number" placeholder="Elo max (ex: 1900)" value={maxElo} onChange={(e) => setMaxElo(e.target.value)} style={{ flex: 1 }} />
                  </div>
                  <label className="check small">
                    <input
                      type="checkbox"
                      checked={endsInMate}
                      onChange={(e) => setEndsInMate(e.target.checked)}
                    />
                    Terminées par échec et mat uniquement
                  </label>
                  <div className="row" style={{ gap: 6 }}>
                    <button type="submit" className="primary small" disabled={loadingList}>Rechercher</button>
                    <button type="button" className="small" onClick={resetFilters} disabled={loadingList}>Réinitialiser</button>
                  </div>
                </form>
              )}

              <div className="row spread muted small">
                <span>{loadingList ? 'Recherche en cours…' : totalMatchesText}</span>
                <div className="row" style={{ gap: 4 }}>
                  <button
                    type="button"
                    className="small"
                    disabled={loadingList || curPage <= 1}
                    onClick={() => onApplyFilter({ ...filter, page: curPage - 1 })}
                  >
                    ‹
                  </button>
                  <span className="mono">p.{curPage}</span>
                  <button
                    type="button"
                    className="small"
                    disabled={loadingList || !pageData?.hasMore}
                    onClick={() => onApplyFilter({ ...filter, page: curPage + 1 })}
                  >
                    ›
                  </button>
                </div>
              </div>

              <ul className="viewer-game-list" role="listbox" aria-label="Liste des parties">
                {(pageData?.items ?? []).map((g) => {
                  const isSelected = tree?.game.index === g.index;
                  return (
                    <li key={g.index}>
                      <button
                        type="button"
                        className={`viewer-game-item ${isSelected ? 'on' : ''}`}
                        onClick={() => onSelectGame(g.index)}
                      >
                        <div className="row spread" style={{ gap: 6 }}>
                          <span className="truncate">
                            <strong>{g.white}</strong>{g.whiteElo ? ` (${g.whiteElo})` : ''} – <strong>{g.black}</strong>{g.blackElo ? ` (${g.blackElo})` : ''}
                          </span>
                          <span className="chip mono">{g.result}</span>
                        </div>
                        <div className="row spread muted small">
                          <span className="truncate">{g.event}</span>
                          <span className="mono">{[g.eco, g.year ?? g.date.slice(0, 4)].filter(Boolean).join(' · ')}</span>
                        </div>
                      </button>
                    </li>
                  );
                })}
                {!loadingList && pageData && pageData.items.length === 0 && (
                  <li className="muted small" style={{ padding: '8px 6px' }}>Aucune partie trouvée.</li>
                )}
              </ul>
            </>
          )}
        </>
      )}

      {tree && (
        <div className="row wrap" style={{ gap: 6, marginTop: 4 }}>
          <button type="button" className="primary small" onClick={onPlayFromPosition}>
            Jouer depuis cette position
          </button>
          <button type="button" className="small" onClick={() => void copyText('FEN', currentFen)}>
            <Icon name="copy" size={14} /> {copied === 'FEN' ? 'FEN copié !' : 'FEN'}
          </button>
          <button type="button" className="small" onClick={() => void copyText('PGN', treeToPgn(tree))}>
            <Icon name="copy" size={14} /> {copied === 'PGN' ? 'PGN copié !' : 'PGN'}
          </button>
        </div>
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
    </section>
  );
}
