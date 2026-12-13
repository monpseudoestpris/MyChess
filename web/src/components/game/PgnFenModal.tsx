import { useMemo, useState } from 'react';
import type { GameReviewReport } from '@rcg/shared';
import { fromFen, fromPgn, fenAt, type GameState } from '../../domain/chessGame';
import { searchOpenings, type OpeningEntry, type OpeningIndex } from '../../domain/openings';
import { buildPgnFilename, downloadPgnFile, formatAnnotatedPgn, type PgnMetadata } from '../../domain/pgnExport';
import { Icon } from '../ui/Icon';

interface Props {
  game: GameState;
  openings?: OpeningIndex | null;
  openingsLoading?: boolean;
  openingsError?: string | null;
  detectedOpening?: OpeningEntry | null;
  pgnMetadata?: PgnMetadata;
  reviewReport?: GameReviewReport | null;
  onLoad: (g: GameState) => void;
  onClose: () => void;
}

export function PgnFenModal({
  game,
  openings = null,
  openingsLoading = false,
  openingsError = null,
  detectedOpening = null,
  pgnMetadata,
  reviewReport = null,
  onLoad,
  onClose,
}: Props) {
  const effectiveMeta: PgnMetadata = useMemo(() => ({
    event: 'Partie SquareOne',
    ...(detectedOpening ? { eco: detectedOpening.eco, opening: detectedOpening.name } : {}),
    ...pgnMetadata,
  }), [detectedOpening, pgnMetadata]);

  const hasAnnotations = Boolean(reviewReport && reviewReport.moves.length > 0);
  const [includeReview, setIncludeReview] = useState(hasAnnotations);
  const [tab, setTab] = useState<'pgn' | 'fen' | 'openings'>('pgn');
  const [pgn, setPgn] = useState(() => formatAnnotatedPgn(game, effectiveMeta, hasAnnotations ? reviewReport : null));
  const [fen, setFen] = useState(() => fenAt(game));
  const [query, setQuery] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const matches = useMemo(() => searchOpenings(openings, query, 80), [openings, query]);

  const toggleAnnotations = (checked: boolean) => {
    setIncludeReview(checked);
    setErr(null);
    setPgn(formatAnnotatedPgn(game, effectiveMeta, checked ? reviewReport : null));
  };

  const text = tab === 'pgn' ? pgn : fen;
  const copy = async () => { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1200); };
  const download = () => {
    downloadPgnFile(pgn, buildPgnFilename(effectiveMeta));
  };
  const load = () => {
    const g = tab === 'pgn' ? fromPgn(pgn) : fromFen(fen.trim());
    if (!g) { setErr(tab === 'pgn' ? 'PGN invalide.' : 'FEN invalide.'); return; }
    onLoad(g); onClose();
  };
  const loadOpening = (entry: OpeningEntry) => {
    const g = fromPgn(entry.pgn);
    if (!g) { setErr(`Impossible de charger l'ouverture ${entry.eco}.`); return; }
    onLoad(g);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-label="Import / export et ouvertures" onClick={(e) => e.stopPropagation()}>
        <header className="modal-head"><h2>PGN / FEN / Ouvertures</h2><button onClick={onClose} aria-label="Fermer"><Icon name="close" size={16} /></button></header>
        <div className="seg" role="tablist">
          <button role="tab" aria-selected={tab === 'pgn'} className={tab === 'pgn' ? 'on' : ''} onClick={() => { setTab('pgn'); setErr(null); }}>PGN</button>
          <button role="tab" aria-selected={tab === 'fen'} className={tab === 'fen' ? 'on' : ''} onClick={() => { setTab('fen'); setErr(null); }}>FEN</button>
          <button role="tab" aria-selected={tab === 'openings'} className={tab === 'openings' ? 'on' : ''} onClick={() => { setTab('openings'); setErr(null); }}>
            Ouvertures{openings ? ` (${openings.list.length})` : ''}
          </button>
        </div>

        {tab !== 'openings' ? (
          <>
            {tab === 'pgn' && hasAnnotations && (
              <label className="check">
                <input
                  type="checkbox"
                  checked={includeReview}
                  onChange={(e) => toggleAnnotations(e.target.checked)}
                />
                Inclure les annotations Stockfish (évals, NAGs et meilleures variantes)
              </label>
            )}
            <textarea className="mono" rows={tab === 'pgn' ? 12 : 3} value={text} spellCheck={false}
              onChange={(e) => { setErr(null); (tab === 'pgn' ? setPgn : setFen)(e.target.value); }} />
            {err && <p className="note err" role="alert">{err}</p>}
            <div className="row wrap">
              <button onClick={copy}>{copied ? <><Icon name="check" size={14} /> Copié</> : <><Icon name="copy" size={14} /> Copier</>}</button>
              {tab === 'pgn' && (
                <button onClick={download}><Icon name="download" size={14} /> Télécharger .pgn</button>
              )}
              <span className="spacer" />
              <button className="primary" onClick={load}>Charger</button>
            </div>
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher par code ECO, nom ou coups (ex. B90, Najdorf, 1. e4 c5)…"
              aria-label="Rechercher une ouverture"
              autoFocus
            />
            {openingsLoading && <p className="muted small">Chargement du catalogue Lichess ECO…</p>}
            {openingsError && <p className="note err" role="alert">{openingsError}</p>}
            {err && <p className="note err" role="alert">{err}</p>}
            {!openingsLoading && !openingsError && (
              <ul className="fs-list" role="listbox" aria-label="Catalogue d'ouvertures ECO">
                {matches.map((o) => (
                  <li key={`${o.eco}-${o.pgn}`}>
                    <button type="button" className="fs-item" onClick={() => loadOpening(o)} title={`${o.eco} ${o.name} — ${o.pgn}`}>
                      <span className="row" style={{ gap: 8, minWidth: 0, flex: 1 }}>
                        <span className="chip mono">{o.eco}</span>
                        <span className="truncate">{o.name}</span>
                      </span>
                      <span className="muted mono small truncate" style={{ maxWidth: '40%' }}>{o.pgn}</span>
                    </button>
                  </li>
                ))}
                {matches.length === 0 && (
                  <li className="muted small" style={{ padding: '8px 10px' }}>Aucune ouverture ne correspond à cette recherche.</li>
                )}
              </ul>
            )}
            <p className="muted small" style={{ margin: 0 }}>
              Source : <code>lichess-org/chess-openings</code> (CC0 1.0). Cliquez une ligne pour la charger sur l'échiquier.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
