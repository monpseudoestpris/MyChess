import type { EngineConfig } from '@rcg/shared';
import type {
  CascadingHintLevel,
  CascadingHintOutput,
  OpponentSlipReport,
  PositionSharpnessReport,
} from '../../domain/intuitionAssist';
import type { IntuitionPrefs } from '../../state/useIntuitionAssist';
import type { PvPreviewRequest, PvPreviewState } from '../../state/usePvPreview';
import { PvLinePlayer } from './PvLinePlayer';
import { Icon } from '../ui/Icon';

interface Props {
  engines: EngineConfig[];
  engineId: string | null;
  onEngine: (id: string) => void;
  moveCheck: boolean;
  onMoveCheck: (v: boolean) => void;
  disabled: boolean;
  canPlayHint: boolean;
  currentFen: string;
  currentPly: number;
  prefs: IntuitionPrefs;
  onUpdatePrefs: (patch: Partial<IntuitionPrefs>) => void;
  hintLevel: CascadingHintLevel;
  hintOutput: CascadingHintOutput;
  hintLoading: boolean;
  sharpness: PositionSharpnessReport | null;
  opponentSlip: OpponentSlipReport | null;
  scanActive: boolean;
  onToggleScan: () => void;
  onSetHintLevel: (level: CascadingHintLevel) => void;
  onClearHint: () => void;
  onPlayHint: (uciMove: string) => void;
  activePreview?: PvPreviewState | null;
  onOpenPreview?: (req: PvPreviewRequest) => void;
  onGotoPreviewStep?: (step: number) => void;
  onTogglePreviewAutoPlay?: () => void;
  onClosePreview?: () => void;
}

export function isStockfishEngine(e: EngineConfig | undefined): boolean {
  return Boolean(e && (e.dialect === 'stockfish' || /stockfish/i.test(e.name) || /stockfish/i.test(e.binaryPath)));
}

export function AdvisorPanel(p: Props) {
  const selected = p.engines.find((e) => e.id === p.engineId);
  const hasStockfish = p.engines.some(isStockfishEngine);

  return (
    <section className="panel" aria-label="Conseil et intuition sans spoiler">
      <div className="row between" style={{ marginBottom: 8 }}>
        <h2 style={{ margin: 0 }}>Conseil & Intuition</h2>
        {selected && (
          <span className={`chip ${isStockfishEngine(selected) ? 'pos' : ''}`}>
            {isStockfishEngine(selected) ? 'Stockfish' : hasStockfish ? selected.name : 'Stockfish absent · repli'}
          </span>
        )}
      </div>

      {p.engines.length === 0 ? (
        <p className="muted small">Ajoutez Stockfish ou un moteur UCI pour activer les indices gradués et le radar de menaces.</p>
      ) : p.disabled ? (
        <p className="muted small">
          Les aides en direct, indices gradués et calques tactiques sont verrouillés en mode Compétition FIDE ou une fois la partie terminée.
        </p>
      ) : (
        <>
          <div className="row between wrap" style={{ gap: 8, marginBottom: 10 }}>
            <span className="small muted">Moteur analyste</span>
            <select
              aria-label="Moteur conseil"
              value={p.engineId ?? ''}
              onChange={(e) => p.onEngine(e.target.value)}
              style={{ maxWidth: 210 }}
            >
              {p.engines.map((e) => (
                <option key={e.id} value={e.id}>{e.name}</option>
              ))}
            </select>
          </div>

          <div style={{ marginBottom: 10 }}>
            <div className="row between" style={{ marginBottom: 6 }}>
              <strong className="small">Indices en cascade (sans spoiler)</strong>
              {p.hintLevel > 0 && (
                <button type="button" className="link small" onClick={p.onClearHint}>
                  Masquer
                </button>
              )}
            </div>
            <div className="seg" role="group" aria-label="Paliers d'indices gradués" style={{ width: '100%' }}>
              <button
                type="button"
                className={p.hintLevel === 1 ? 'on' : ''}
                disabled={!p.engineId}
                onClick={() => p.onSetHintLevel(p.hintLevel === 1 ? 0 : 1)}
                style={{ flex: 1 }}
                title="Inversion du trait : affiche la menace immédiate de l’adversaire"
              >
                <Icon name="shield" size={14} /> 1 · Menace
              </button>
              <button
                type="button"
                className={p.hintLevel === 2 ? 'on' : ''}
                disabled={!p.engineId}
                onClick={() => p.onSetHintLevel(p.hintLevel === 2 ? 0 : 2)}
                style={{ flex: 1 }}
                title="Surligne uniquement la pièce à jouer, sans sa case d’arrivée"
              >
                <Icon name="target" size={14} /> 2 · Pièce
              </button>
              <button
                type="button"
                className={p.hintLevel === 3 ? 'on' : ''}
                disabled={!p.engineId}
                onClick={() => p.onSetHintLevel(p.hintLevel === 3 ? 0 : 3)}
                style={{ flex: 1 }}
                title="Révèle le meilleur coup et sa suite"
              >
                <Icon name="sparkles" size={14} /> 3 · Coup
              </button>
            </div>
          </div>

          {p.hintLevel > 0 && (
            <div className="comp-result" style={{ marginBottom: 10 }}>
              <div className="row between" style={{ marginBottom: 4 }}>
                <strong>{p.hintOutput.title}</strong>
                <span className="muted small mono">{p.hintLevel}/3</span>
              </div>
              <p className="muted small" style={{ margin: '0 0 8px' }}>
                {p.hintLoading ? 'Analyse moteur en cours…' : p.hintOutput.detail}
              </p>

              {p.hintLevel === 3 &&
                p.hintOutput.bestPvUci &&
                p.hintOutput.bestPvUci.length > 0 &&
                p.onOpenPreview &&
                p.onGotoPreviewStep &&
                p.onTogglePreviewAutoPlay &&
                p.onClosePreview && (
                  <div style={{ marginBottom: 8 }}>
                    <PvLinePlayer
                      lineId={`advisor-pv-${p.currentPly}`}
                      title={`Suite : ${p.hintOutput.bestMoveSan ?? p.hintOutput.bestMoveUci ?? ''}`}
                      kind="best"
                      basePly={p.currentPly}
                      baseFen={p.currentFen}
                      pvUci={p.hintOutput.bestPvUci}
                      activePreview={p.activePreview ?? null}
                      onOpenPreview={p.onOpenPreview}
                      onGotoStep={p.onGotoPreviewStep}
                      onToggleAutoPlay={p.onTogglePreviewAutoPlay}
                      onClosePreview={p.onClosePreview}
                    />
                  </div>
                )}

              {p.hintLevel === 3 && p.canPlayHint && p.hintOutput.bestMoveUci && (
                <button
                  type="button"
                  className="primary small"
                  onClick={() => p.onPlayHint(p.hintOutput.bestMoveUci!)}
                >
                  <Icon name="play" size={14} /> Jouer {p.hintOutput.bestMoveSan ?? p.hintOutput.bestMoveUci}
                </button>
              )}
            </div>
          )}

          {(p.sharpness || p.opponentSlip?.triggered) && (
            <div
              style={{
                padding: '8px 10px',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border)',
                background: 'var(--well)',
                marginBottom: 10,
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              {p.sharpness && (
                <div className="row between small">
                  <span>Tension WDL : <strong>{p.sharpness.label}</strong></span>
                  <span className="mono muted">{p.sharpness.sharpnessScore}/100</span>
                </div>
              )}
              {p.sharpness?.isCritical && (
                <p className="small" style={{ margin: 0, color: 'var(--warn)' }}>
                  Moment critique : un seul coup maintient le cap (écart {p.sharpness.winGap}% avec le 2e choix).
                </p>
              )}
              {p.opponentSlip?.triggered && (
                <p className="small" style={{ margin: 0, color: 'var(--ok)' }}>
                  Opportunité détectée : le dernier coup adverse vous offre +{Math.round(p.opponentSlip.winGain)}% de gain potentiel.
                </p>
              )}
            </div>
          )}

          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <label className="check">
              <input
                type="checkbox"
                checked={p.prefs.liveSignalsEnabled}
                onChange={(e) => p.onUpdatePrefs({ liveSignalsEnabled: e.target.checked })}
              />
              <span>Voyant « Position critique » & Jauge de tranchant (WDL)</span>
            </label>

            <label className="check">
              <input
                type="checkbox"
                checked={p.prefs.opponentSlipEnabled}
                onChange={(e) => p.onUpdatePrefs({ opponentSlipEnabled: e.target.checked })}
              />
              <span>Chasse aux erreurs adverses (« Opportunité ! »)</span>
            </label>

            <label className="check">
              <input
                type="checkbox"
                checked={p.prefs.hideEvalBar}
                onChange={(e) => p.onUpdatePrefs({ hideEvalBar: e.target.checked })}
              />
              <span>Masquer la barre d’évaluation (entraînement sans spoiler)</span>
            </label>

            <label
              className="check"
              title="Demande confirmation uniquement en cas de grosse gaffe (perte >= 3,5 pions ou mat)"
            >
              <input
                type="checkbox"
                checked={p.moveCheck}
                disabled={!p.engineId}
                onChange={(e) => p.onMoveCheck(e.target.checked)}
              />
              <span>« Es-tu sûr de ton coup ? » (filet anti-gaffe)</span>
            </label>

            <div className="row between wrap" style={{ marginTop: 2, gap: 8 }}>
              <span className="muted small">Calque pièces en l’air (raccourci maintien <strong className="mono">Alt</strong>)</span>
              <button
                type="button"
                className={`btn-compact ${p.scanActive ? 'on' : ''}`}
                onClick={p.onToggleScan}
                aria-pressed={p.scanActive}
              >
                <Icon name="eye" size={14} /> {p.scanActive ? 'Scan actif' : 'Activer Scan'}
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
