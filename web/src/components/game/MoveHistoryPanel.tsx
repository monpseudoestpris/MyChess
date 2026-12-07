import { useEffect, useRef, type KeyboardEvent as ReactKbEvent } from 'react';
import type { MoveClassification, ReviewedMove } from '@rcg/shared';
import type { GameState, GameStatus } from '../../domain/chessGame';
import type { OpeningEntry } from '../../domain/openings';
import { Icon } from '../ui/Icon';

const REASONS: Record<string, string> = {
  checkmate: 'échec et mat', stalemate: 'pat', repetition: 'triple répétition', 'fifty-moves': 'règle des 50 coups',
  insufficient: 'matériel insuffisant', timeout: 'temps écoulé', resign: 'abandon',
};

const CLASSIFICATION_LABELS: Record<MoveClassification, string> = {
  book: 'Coup théorique',
  great: 'Coup clé',
  best: 'Meilleur coup',
  excellent: 'Excellent coup',
  good: 'Bon coup',
  inaccuracy: 'Imprécision',
  mistake: 'Erreur',
  blunder: 'Gaffe',
};

export function MoveHistoryPanel({
  game, status, opening, annotations, onGoto, onDownloadPgn, onOpenReview,
}: {
  game: GameState;
  status: GameStatus;
  opening?: OpeningEntry | null;
  annotations?: ReadonlyMap<number, ReviewedMove>;
  onGoto: (ply: number) => void;
  onDownloadPgn?: () => void;
  onOpenReview?: () => void;
}) {
  const ref = useRef<HTMLOListElement>(null);
  useEffect(() => { ref.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' }); }, [game.ply]);

  const rows: Array<{ n: number; w?: number; b?: number }> = [];
  game.moves.forEach((_, i) => {
    const n = Math.floor(i / 2);
    (rows[n] ??= { n: n + 1 })[i % 2 === 0 ? 'w' : 'b'] = i + 1;
  });

  const cell = (ply?: number) => {
    if (ply === undefined) return <span />;
    const mv = game.moves[ply - 1] as { san: string };
    const ann = annotations?.get(ply);
    const nag = ann?.nag;
    return (
      <button
        className="mv mono"
        aria-current={game.ply === ply}
        onClick={() => onGoto(ply)}
        title={ann ? `${CLASSIFICATION_LABELS[ann.classification]}${ann.bestMoveSan ? ` · Meilleur : ${ann.bestMoveSan}` : ''}` : undefined}
      >
        <span>{mv.san}</span>
        {nag && (
          <span className={`mv-nag mv-nag-${ann.classification}`} aria-label={CLASSIFICATION_LABELS[ann.classification]}>
            {nag}
          </span>
        )}
      </button>
    );
  };

  const onKeyDown = (e: ReactKbEvent) => {
    const nav: Record<string, number> = {
      ArrowLeft: game.ply - 1, ArrowRight: game.ply + 1, Home: 0, End: game.moves.length,
    };
    const target = nav[e.code];
    if (target !== undefined) { e.preventDefault(); onGoto(target); }
  };

  return (
    <section className="panel history" aria-label="Coups" tabIndex={0} onKeyDown={onKeyDown}>
      <div className="row between" style={{ gap: 8 }}>
        <h2>Coups</h2>
        {game.moves.length > 0 && (onDownloadPgn || onOpenReview) && (
          <div className="row" style={{ gap: 6 }}>
            {onDownloadPgn && (
              <button type="button" className="btn-compact" onClick={onDownloadPgn} title="Télécharger la partie au format PGN">
                <Icon name="download" size={13} /> PGN
              </button>
            )}
            {onOpenReview && (
              <button type="button" className="btn-compact" onClick={onOpenReview} title="Analyser la partie avec Stockfish">
                <Icon name="sparkles" size={13} /> Analyser
              </button>
            )}
          </div>
        )}
      </div>
      {opening && (
        <div className="row" style={{ gap: 6, minWidth: 0 }} title={`${opening.eco} — ${opening.name}`}>
          <span className="chip mono">{opening.eco}</span>
          <span className="small truncate">{opening.name}</span>
        </div>
      )}
      {rows.length === 0 && <p className="muted">Aucun coup joué.</p>}
      <ol ref={ref} className="moves">
        {rows.map((r) => <li key={r.n}><span className="num mono">{r.n}.</span>{cell(r.w)}{cell(r.b)}</li>)}
      </ol>
      <div className="row nav">
        <button onClick={() => onGoto(0)} aria-label="Début"><Icon name="first" size={16} /></button>
        <button onClick={() => onGoto(game.ply - 1)} aria-label="Précédent"><Icon name="prev" size={16} /></button>
        <button onClick={() => onGoto(game.ply + 1)} aria-label="Suivant"><Icon name="next" size={16} /></button>
        <button onClick={() => onGoto(game.moves.length)} aria-label="Fin"><Icon name="last" size={16} /></button>
      </div>
      {status.result !== '*' && (
        <p className="result" role="status"><strong>{status.result}</strong>{status.reason ? ` — ${REASONS[status.reason]}` : ''}</p>
      )}
    </section>
  );
}
