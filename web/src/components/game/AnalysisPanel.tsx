import type { EngineConfig } from '@rcg/shared';
import { pvToSan } from '../../domain/chessGame';
import { formatScore } from '../board/EvalBar';
import type { AnalysisLine } from '../../state/useChessApp';

interface Props {
  engines: EngineConfig[];
  on: boolean;
  onToggle: (v: boolean) => void;
  engineId: string | null;
  onEngine: (id: string) => void;
  multipv: number;
  onMultipv: (n: number) => void;
  arrows: boolean;
  onArrows: (v: boolean) => void;
  lines: Record<number, AnalysisLine>;
}

export function AnalysisPanel(p: Props) {
  const sorted = Object.entries(p.lines).sort(([a], [b]) => Number(a) - Number(b));
  return (
    <section className="panel" aria-label="Analyse">
      <h2>Analyse</h2>
      <div className="row wrap">
        <label className="check"><input type="checkbox" checked={p.on} disabled={!p.engineId} onChange={(e) => p.onToggle(e.target.checked)} /> Analyse continue</label>
        <label className="field-inline"><span>Moteur</span>
          <select value={p.engineId ?? ''} onChange={(e) => p.onEngine(e.target.value)}>
            <option value="" disabled>Choisir…</option>
            {p.engines.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
        </label>
        <label className="field-inline"><span>Lignes</span>
          <select value={p.multipv} onChange={(e) => p.onMultipv(Number(e.target.value))}>{[1, 2, 3, 4].map((n) => <option key={n}>{n}</option>)}</select>
        </label>
        <label className="check"><input type="checkbox" checked={p.arrows} onChange={(e) => p.onArrows(e.target.checked)} /> Flèches</label>
      </div>
      {p.on && sorted.length === 0 && <p className="muted">En attente du moteur…</p>}
      <ol className="pv-list">
        {sorted.map(([k, l]) => (
          <li key={k}>
            <span className="score mono">{formatScore(l.score ?? null, l.turn)}</span>
            <span className="depth mono muted">d{l.depth ?? '?'}</span>
            {l.wdl && <span className="muted small mono" title="Gain / Nulle / Perte">{Math.round(l.wdl[0] / 10)}/{Math.round(l.wdl[1] / 10)}/{Math.round(l.wdl[2] / 10)}%</span>}
            <span className="pv mono">{pvToSan(l.fen, l.pv ?? [], 7).join(' ')}</span>
          </li>
        ))}
      </ol>
      {sorted[0] && sorted[0][1].nps ? <p className="muted small mono">{Math.round((sorted[0][1].nps ?? 0) / 1000)} kn/s</p> : null}
    </section>
  );
}
