import type { EngineConfig } from '@rcg/shared';
import { pvToSan } from '../../domain/chessGame';
import { formatScore } from '../board/EvalBar';
import { Icon } from '../ui/Icon';
import type { AdvisorHint } from '../../state/useChessApp';

interface Props {
  engines: EngineConfig[];
  engineId: string | null;
  onEngine: (id: string) => void;
  auto: boolean;
  onAuto: (v: boolean) => void;
  moveCheck: boolean;
  onMoveCheck: (v: boolean) => void;
  loading: boolean;
  hint: AdvisorHint | null;
  disabled: boolean;
  canPlayHint: boolean;
  onRequestHint: () => void;
  onPlayHint: (uciMove: string) => void;
}

export function isStockfishEngine(e: EngineConfig | undefined): boolean {
  return Boolean(e && (e.dialect === 'stockfish' || /stockfish/i.test(e.name) || /stockfish/i.test(e.binaryPath)));
}

export function AdvisorPanel(p: Props) {
  const selected = p.engines.find((e) => e.id === p.engineId);
  const hasStockfish = p.engines.some(isStockfishEngine);
  const sanMove = p.hint ? (pvToSan(p.hint.fen, [p.hint.move], 1)[0] ?? p.hint.move) : null;
  const pvSan = p.hint ? pvToSan(p.hint.fen, p.hint.pv ?? [p.hint.move], 6).join(' ') : '';

  return (
    <section className="panel" aria-label="Mode conseil">
      <div className="row between" style={{ marginBottom: 6 }}>
        <h2 style={{ margin: 0 }}>Conseil</h2>
        {selected && (
          <span className={`chip ${isStockfishEngine(selected) ? 'pos' : ''}`}>
            {isStockfishEngine(selected) ? 'Stockfish' : hasStockfish ? selected.name : 'Stockfish absent · repli'}
          </span>
        )}
      </div>

      {p.engines.length === 0 ? (
        <p className="muted small">Ajoutez Stockfish ou un moteur UCI pour activer le mode conseil.</p>
      ) : (
        <>
          <div className="row wrap" style={{ marginBottom: 8 }}>
            <button
              type="button"
              className="primary"
              disabled={p.disabled || !p.engineId || p.loading}
              onClick={p.onRequestHint}
            >
              {p.loading ? 'Réflexion…' : <><Icon name="sparkles" size={15} /> Conseil</>}
            </button>
            <label className="check">
              <input
                type="checkbox"
                checked={p.auto}
                disabled={p.disabled || !p.engineId}
                onChange={(e) => p.onAuto(e.target.checked)}
              />
              Auto
            </label>
            <select
              aria-label="Moteur conseil"
              value={p.engineId ?? ''}
              disabled={p.disabled}
              onChange={(e) => p.onEngine(e.target.value)}
            >
              {p.engines.map((e) => (
                <option key={e.id} value={e.id}>{e.name}</option>
              ))}
            </select>
          </div>
          <label
            className="check"
            style={{ marginBottom: p.hint ? 8 : 0 }}
            title="Si coché, le moteur tourne en arrière-plan pour demander confirmation uniquement en cas de grosse gaffe (perte d'une pièce ou mat). Si décoché, le moteur ne tourne pas."
          >
            <input
              type="checkbox"
              checked={p.moveCheck}
              disabled={p.disabled || !p.engineId}
              onChange={(e) => p.onMoveCheck(e.target.checked)}
            />
            <span>« Es-tu sûr de ton coup ? » (grosses gaffes uniquement)</span>
          </label>

          {p.hint && sanMove && (
            <div className="comp-result">
              <div className="row between">
                <span>Coup conseillé : <strong className="mono">{sanMove}</strong></span>
                <span className="score mono">{formatScore(p.hint.score ?? null, p.hint.turn)}</span>
              </div>
              {pvSan && <p className="muted small mono" style={{ margin: '4px 0 6px' }}>{pvSan}</p>}
              {p.canPlayHint && (
                <button
                  type="button"
                  onClick={() => p.onPlayHint(p.hint!.move)}
                >
                  <Icon name="play" size={14} /> Jouer {sanMove}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
