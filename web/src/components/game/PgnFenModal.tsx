import { useState } from 'react';
import { fromFen, fromPgn, toPgn, fenAt, type GameState } from '../../domain/chessGame';
import { Icon } from '../ui/Icon';

interface Props { game: GameState; onLoad: (g: GameState) => void; onClose: () => void }

export function PgnFenModal({ game, onLoad, onClose }: Props) {
  const [tab, setTab] = useState<'pgn' | 'fen'>('pgn');
  const [pgn, setPgn] = useState(() => toPgn(game, { Event: 'MyChess' }));
  const [fen, setFen] = useState(() => fenAt(game));
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const text = tab === 'pgn' ? pgn : fen;
  const copy = async () => { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1200); };
  const load = () => {
    const g = tab === 'pgn' ? fromPgn(pgn) : fromFen(fen.trim());
    if (!g) { setErr(tab === 'pgn' ? 'PGN invalide.' : 'FEN invalide.'); return; }
    onLoad(g); onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-label="Import / export" onClick={(e) => e.stopPropagation()}>
        <header className="modal-head"><h2>PGN / FEN</h2><button onClick={onClose} aria-label="Fermer"><Icon name="close" size={16} /></button></header>
        <div className="seg" role="tablist">
          <button role="tab" aria-selected={tab === 'pgn'} className={tab === 'pgn' ? 'on' : ''} onClick={() => { setTab('pgn'); setErr(null); }}>PGN</button>
          <button role="tab" aria-selected={tab === 'fen'} className={tab === 'fen' ? 'on' : ''} onClick={() => { setTab('fen'); setErr(null); }}>FEN</button>
        </div>
        <textarea className="mono" rows={tab === 'pgn' ? 12 : 3} value={text} spellCheck={false}
          onChange={(e) => { setErr(null); (tab === 'pgn' ? setPgn : setFen)(e.target.value); }} />
        {err && <p className="note err" role="alert">{err}</p>}
        <div className="row"><button onClick={copy}>{copied ? <><Icon name="check" size={14} /> Copié</> : <><Icon name="copy" size={14} /> Copier</>}</button><button className="primary" onClick={load}>Charger</button></div>
      </div>
    </div>
  );
}
