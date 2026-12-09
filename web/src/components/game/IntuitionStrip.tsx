import type {
  CascadingHintLevel,
  CascadingHintOutput,
  OpponentSlipReport,
  PositionSharpnessReport,
  TacticalScanOverlay,
} from '../../domain/intuitionAssist';
import { Icon } from '../ui/Icon';
import styles from './IntuitionStrip.module.css';

interface Props {
  hasEngine: boolean;
  isHumanTurn: boolean;
  probing: boolean;
  liveSignalsEnabled: boolean;
  sharpness: PositionSharpnessReport | null;
  opponentSlip: OpponentSlipReport | null;
  hintLevel: CascadingHintLevel;
  hintOutput: CascadingHintOutput;
  hintLoading: boolean;
  scanActive: boolean;
  scanOverlay: TacticalScanOverlay | null;
  hideEvalBar: boolean;
  onToggleHideEvalBar: () => void;
  onAdvanceHint: () => void;
  onClearHint: () => void;
}

const HINT_BUTTON_LABELS: Readonly<Record<CascadingHintLevel, string>> = {
  0: 'Indice (1/3)',
  1: 'Indice 2/3 · Pièce',
  2: 'Indice 3/3 · Coup',
  3: 'Revoir menace (1/3)',
};

export function IntuitionStrip(p: Props) {
  const showSignals = p.liveSignalsEnabled || Boolean(p.opponentSlip?.triggered) || p.scanActive;
  if (!p.hasEngine && !p.scanActive) return null;
  if (!showSignals && p.hintLevel === 0 && !p.hideEvalBar) return null;

  const level = p.sharpness?.level ?? 'calm';
  const sharpnessClass =
    level === 'sharp' ? styles.pillSharp : level === 'tense' ? styles.pillTense : styles.pillCalm;
  const barLitClass =
    level === 'sharp'
      ? styles.barLitSharp
      : level === 'tense'
        ? styles.barLitTense
        : styles.barLitCalm;
  const litCount = level === 'sharp' ? 3 : level === 'tense' ? 2 : 1;

  return (
    <div className={styles.strip} role="region" aria-label="Intuition et indices sans spoiler">
      <div className={styles.topRow}>
        <div className={styles.signals}>
          {p.liveSignalsEnabled && p.hasEngine && (
            <span
              className={`${styles.pill} ${p.sharpness ? sharpnessClass : styles.pillCalm}`}
              title="Tension WDL / MultiPV de la position, sans révéler quel camp a l’avantage"
            >
              <span className={styles.meter} aria-hidden="true">
                <span className={`${styles.bar} ${styles.bar1} ${p.sharpness && litCount >= 1 ? barLitClass : ''}`} />
                <span className={`${styles.bar} ${styles.bar2} ${p.sharpness && litCount >= 2 ? barLitClass : ''}`} />
                <span className={`${styles.bar} ${styles.bar3} ${p.sharpness && litCount >= 3 ? barLitClass : ''}`} />
              </span>
              {p.sharpness ? (
                <span>
                  Position {p.sharpness.label.toLowerCase()} · {p.sharpness.sharpnessScore}
                </span>
              ) : p.probing ? (
                <span>Lecture…</span>
              ) : (
                <span>{p.isHumanTurn ? 'En attente' : 'Tour adverse'}</span>
              )}
            </span>
          )}

          {p.sharpness?.isCritical && (
            <span
              className={`${styles.pill} ${styles.pillCritical}`}
              role="status"
              title={`Écart important (${p.sharpness.winGap} pts Win%) entre le meilleur coup et le 2e choix`}
            >
              <Icon name="target" size={13} />
              Position critique · prenez votre temps
            </span>
          )}

          {p.opponentSlip?.triggered && (
            <span
              className={`${styles.pill} ${styles.pillOpportunity}`}
              role="status"
              title="Le dernier coup adverse vous offre une opportunité concrète"
            >
              <Icon name="sparkles" size={13} />
              Opportunité (+{Math.round(p.opponentSlip.winGain)}%)
            </span>
          )}

          {p.scanActive && p.scanOverlay && (
            <span className={`${styles.pill} ${styles.pillScan}`} role="status">
              <Icon name="eye" size={13} />
              Scan : {p.scanOverlay.summary.ownHanging} en prise · {p.scanOverlay.summary.ownLoose} non déf. ·{' '}
              {p.scanOverlay.summary.opponentVulnerable} cibles
            </span>
          )}
        </div>

        <div className={styles.actions}>
          <button
            type="button"
            className={`btn-compact ${p.hideEvalBar ? 'on' : ''}`}
            onClick={p.onToggleHideEvalBar}
            aria-pressed={p.hideEvalBar}
            title={
              p.hideEvalBar
                ? 'Réafficher la barre d’évaluation'
                : 'Masquer la barre d’évaluation pour juger sans spoiler'
            }
          >
            <Icon name="scale" size={13} />
            {p.hideEvalBar ? 'Éval masquée' : 'Sans éval'}
          </button>

          {p.hasEngine && (
            <button
              type="button"
              className={`btn-compact ${p.hintLevel > 0 ? 'primary' : ''}`}
              disabled={!p.isHumanTurn || p.hintLoading}
              onClick={p.onAdvanceHint}
              title="Dévoiler un indice progressif : 1. Menace adverse → 2. Pièce à jouer → 3. Coup complet"
            >
              <Icon name="sparkles" size={13} />
              {p.hintLoading ? 'Radar…' : HINT_BUTTON_LABELS[p.hintLevel]}
            </button>
          )}

          {p.hintLevel > 0 && (
            <button
              type="button"
              className="btn-compact"
              onClick={p.onClearHint}
              aria-label="Masquer l’indice"
              title="Masquer l’indice"
            >
              <Icon name="close" size={13} />
            </button>
          )}
        </div>
      </div>

      {p.hintLevel > 0 && (
        <div className={styles.hintRow} aria-live="polite">
          <div className={styles.hintText}>
            <span className={styles.hintTitle}>{p.hintOutput.title}</span>
            <span>{p.hintLoading ? 'Analyse du radar en cours…' : p.hintOutput.detail}</span>
          </div>
        </div>
      )}
    </div>
  );
}
