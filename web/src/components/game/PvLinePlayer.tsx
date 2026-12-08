import { useMemo } from 'react';
import { buildPvSteps, formatPvStepLabel } from '../../domain/pvExplorer';
import type { PvPreviewKind, PvPreviewRequest, PvPreviewState } from '../../state/usePvPreview';
import { Icon } from '../ui/Icon';
import styles from './PvLinePlayer.module.css';

interface Props {
  lineId: string;
  title: string;
  kind: PvPreviewKind;
  basePly: number;
  baseFen: string;
  pvUci: readonly string[];
  scoreLabel?: string;
  depth?: number;
  activePreview: PvPreviewState | null;
  onOpenPreview: (req: PvPreviewRequest) => void;
  onGotoStep: (stepIndex: number) => void;
  onToggleAutoPlay: () => void;
  onClosePreview: () => void;
}

export function PvLinePlayer(p: Props) {
  const steps = useMemo(() => buildPvSteps(p.baseFen, p.pvUci, 24), [p.baseFen, p.pvUci]);
  if (steps.length === 0) return null;

  const isActive = p.activePreview?.id === p.lineId;
  const activeStep = isActive ? p.activePreview!.stepIndex : -1;
  const isPlaying = isActive && p.activePreview!.autoPlaying;

  const handleStepClick = (stepIndex: number) => {
    if (isActive) {
      p.onGotoStep(stepIndex);
    } else {
      p.onOpenPreview({
        id: p.lineId,
        title: p.title,
        kind: p.kind,
        basePly: p.basePly,
        baseFen: p.baseFen,
        pvUci: p.pvUci,
        initialStep: stepIndex,
        autoPlay: false,
      });
    }
  };

  const handlePlayLine = () => {
    if (isActive) {
      p.onToggleAutoPlay();
    } else {
      p.onOpenPreview({
        id: p.lineId,
        title: p.title,
        kind: p.kind,
        basePly: p.basePly,
        baseFen: p.baseFen,
        pvUci: p.pvUci,
        initialStep: 0,
        autoPlay: true,
      });
    }
  };

  return (
    <div className={`${styles.line} ${isActive ? styles.lineActive : ''}`}>
      <div className={styles.head}>
        <div className={styles.meta}>
          {p.scoreLabel && (
            <span className={`${styles.score} ${styles[`score_${p.kind}`] ?? ''}`}>{p.scoreLabel}</span>
          )}
          {p.depth !== undefined && <span className={styles.depth}>p{p.depth}</span>}
          <span className={styles.count}>{steps.length} {steps.length > 1 ? 'coups' : 'coup'}</span>
        </div>
        <div className={styles.actions}>
          <button
            type="button"
            className="btn-compact"
            onClick={handlePlayLine}
            title={isPlaying ? 'Mettre en pause la variante' : 'Jouer toute la variante sur l’échiquier'}
          >
            <Icon name={isPlaying ? 'pause' : 'play'} size={12} />
            {isPlaying ? 'Pause' : 'Voir au bout'}
          </button>
          {isActive && (
            <button
              type="button"
              className="btn-compact"
              onClick={p.onClosePreview}
              title="Revenir à la position de la partie (Échap)"
            >
              <Icon name="close" size={12} />
            </button>
          )}
        </div>
      </div>

      <div className={styles.moves} role="list" aria-label={`Variante ${p.title}`}>
        {steps.map((step, idx) => {
          const isCurrent = isActive && activeStep === step.stepIndex;
          const isPast = isActive && activeStep > step.stepIndex;
          return (
            <button
              key={`${step.stepIndex}-${step.uci}`}
              type="button"
              role="listitem"
              className={`${styles.moveBtn} ${isCurrent ? styles.moveCurrent : ''} ${isPast ? styles.movePast : ''}`}
              onClick={() => handleStepClick(step.stepIndex)}
              title={`Voir la position après ${formatPvStepLabel(step, true)}`}
            >
              {formatPvStepLabel(step, idx === 0)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
