import { useCallback, useEffect, useRef, useState } from 'react';
import type { PlayerIndexPage } from '@rcg/shared';
import { api } from '../../services/apiClient';
import { Icon } from '../ui/Icon';
import styles from './PlayerIndexView.module.css';

interface Props {
  databasePath: string | null;
  activePlayer?: string;
  onSelectPlayer: (name: string) => void;
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const PAGE_SIZE = 50;

/** Index paginé, filtrable (texte + A–Z) des joueurs présents dans la base ouverte. */
export function PlayerIndexView({ databasePath, activePlayer, onSelectPlayer }: Props) {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [prefix, setPrefix] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<PlayerIndexPage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reqIdRef = useRef(0);

  // Réinitialiser la navigation lorsqu'on change de base
  useEffect(() => {
    setSearch('');
    setDebouncedSearch('');
    setPrefix('');
    setPage(1);
    setData(null);
    setError(null);
  }, [databasePath]);

  // Debounce léger pour la saisie de recherche
  useEffect(() => {
    const id = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 180);
    return () => window.clearTimeout(id);
  }, [search]);

  const loadPlayers = useCallback(async (q: string, pfx: string, pg: number) => {
    const reqId = ++reqIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await api.listDatabasePlayers({
        ...(q ? { q } : {}),
        ...(pfx ? { prefix: pfx } : {}),
        page: pg,
        pageSize: PAGE_SIZE,
      });
      if (reqId === reqIdRef.current) setData(res);
    } catch (e) {
      if (reqId === reqIdRef.current) {
        setError(e instanceof Error ? e.message : "Impossible de charger l'index des joueurs");
      }
    } finally {
      if (reqId === reqIdRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!databasePath) return;
    void loadPlayers(debouncedSearch, prefix, page);
  }, [databasePath, debouncedSearch, prefix, page, loadPlayers]);

  const togglePrefix = (letter: string) => {
    setPrefix((cur) => (cur === letter ? '' : letter));
    setPage(1);
  };

  const countText = data
    ? `${data.totalMatches.toLocaleString('fr-FR')} joueur${data.totalMatches > 1 ? 's' : ''}`
    : '';

  return (
    <div className={styles.wrap} aria-label="Index des joueurs">
      <div className={styles.searchRow}>
        <input
          type="search"
          className={styles.searchInput}
          placeholder="Rechercher un joueur (ex. Carlsen, Tal)…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Rechercher un joueur dans l'index"
        />
        {(search || prefix) && (
          <button
            type="button"
            className="small"
            onClick={() => { setSearch(''); setDebouncedSearch(''); setPrefix(''); setPage(1); }}
            title="Effacer la recherche"
          >
            <Icon name="close" size={14} />
          </button>
        )}
      </div>

      <div className={styles.alpha} role="group" aria-label="Filtrer par initiale">
        {LETTERS.map((letter) => (
          <button
            key={letter}
            type="button"
            className={`${styles.letter} ${prefix === letter ? styles.letterActive : ''}`}
            aria-pressed={prefix === letter}
            onClick={() => togglePrefix(letter)}
          >
            {letter}
          </button>
        ))}
      </div>

      {error && (
        <div className="note err row spread" role="alert">
          <span className="small">{error}</span>
          <button
            type="button"
            className="small"
            onClick={() => void loadPlayers(debouncedSearch, prefix, page)}
          >
            Réessayer
          </button>
        </div>
      )}

      <div className="row spread muted small">
        <span>{loading ? 'Chargement des joueurs…' : countText}</span>
        <div className="row" style={{ gap: 4 }}>
          <button
            type="button"
            className="small"
            disabled={loading || page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            aria-label="Page précédente"
          >
            ‹
          </button>
          <span className="mono">p.{page}</span>
          <button
            type="button"
            className="small"
            disabled={loading || !data?.hasMore}
            onClick={() => setPage((p) => p + 1)}
            aria-label="Page suivante"
          >
            ›
          </button>
        </div>
      </div>

      <ul className={styles.list} role="listbox" aria-label="Liste des joueurs">
        {(data?.items ?? []).map((p) => {
          const isActive = activePlayer?.toLowerCase() === p.name.toLowerCase();
          return (
            <li key={p.name}>
              <button
                type="button"
                className={`${styles.item} ${isActive ? styles.itemActive : ''}`}
                onClick={() => onSelectPlayer(p.name)}
                title={`Voir les parties de ${p.name}`}
              >
                <span className={styles.name}>{p.name}</span>
                <span className={styles.meta}>
                  {p.games !== undefined && (
                    <span className="chip mono">{p.games.toLocaleString('fr-FR')}</span>
                  )}
                  <span className="muted small" aria-hidden="true">→</span>
                </span>
              </button>
            </li>
          );
        })}
        {!loading && data && data.items.length === 0 && (
          <li className={styles.empty}>Aucun joueur ne correspond à cette recherche.</li>
        )}
      </ul>
    </div>
  );
}
