import { useEffect, useRef, type KeyboardEvent as ReactKbEvent } from 'react';
import type { GameState, GameStatus } from '../../domain/chessGame';
import type { OpeningEntry } from '../../domain/openings';
import { Icon } from '../ui/Icon';

const REASONS: Record<string, string> = {
  checkmate: 'échec et mat', stalemate: 'pat', repetition: 'triple répétition', 'fifty-moves': 'règle des 50 coups',
  insufficient: 'matériel insuffisant', timeout: 'chute du drapeau', resign: 'abandon',
};

export function MoveHistoryPanel({
  game, status, opening, onGoto,
}: {
  game: GameState; status: GameStatus; opening?: OpeningEntry | null; onGoto: (ply: number) => void;
}) {
  const ref = useRef<HTMLOListElement>(null);
  useEffect(() => { ref.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' }); }, [game.ply]);

  const rows: Array<{ n: number; w?: number; b?: number }> = [];
  game.moves.forEach((_, i) => {
    const n = Math.floor(i / 2);
    (rows[n] ??= { n: n + 1 })[i % 2 === 0 ? 'w' : 'b'] = i + 1;
  });

  const cell = (ply?: number) => ply === undefined ? <span /> : (
    <button className="mv mono" aria-current={game.ply === ply} onClick={() => onGoto(ply)}>{(game.moves[ply - 1] as { san: string }).san}</button>
  );

  const onKeyDown = (e: ReactKbEvent) => {
    const nav: Record<string, number> = {
      ArrowLeft: game.ply - 1, ArrowRight: game.ply + 1, Home: 0, End: game.moves.length,
    };
    const target = nav[e.code];
    if (target !== undefined) { e.preventDefault(); onGoto(target); }
  };

  return (
    <section className="panel history" aria-label="Coups" tabIndex={0} onKeyDown={onKeyDown}>
      <h2>Coups</h2>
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
