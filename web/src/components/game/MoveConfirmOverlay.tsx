import { useEffect, useState } from 'react';
import type { MoveWarning, MoveWarningSeverity } from '../../domain/moveCheck';
import styles from './MoveConfirmOverlay.module.css';

interface Props {
  checking: boolean;
  warning: MoveWarning | null;
  engineLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
}

const SEVERITY_LABEL: Record<MoveWarningSeverity, string> = {
  inaccuracy: 'Imprécision',
  mistake: 'Erreur',
  blunder: 'Grosse gaffe',
};

/** Overlay de vérification et de confirmation « Es-tu sûr de ton coup ? ». */
export function MoveConfirmOverlay({ checking, warning, engineLabel = 'Stockfish', onCancel, onConfirm }: Props) {
  const [revealBest, setRevealBest] = useState(false);

  const warningId = warning ? `${warning.uci}:${warning.reason}` : '';
  useEffect(() => {
    setRevealBest(false);
  }, [warningId]);

  useEffect(() => {
    if (!warning) return;
    const handleEsc = (evt: KeyboardEvent) => {
      if (evt.code === 'Escape') {
        evt.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [warning, onCancel]);

  if (checking && !warning) {
    return (
      <div className={styles.checkingPill} role="status" aria-live="polite">
        {engineLabel} vérifie le coup…
      </div>
    );
  }

  if (!warning) return null;

  return (
    <div className={styles.backdrop} role="dialog" aria-modal="true" aria-labelledby="move-confirm-title">
      <div className={styles.card}>
        <div className={styles.head}>
          <h3 id="move-confirm-title" className={styles.title}>Es-tu sûr de ton coup ?</h3>
          <span className={`${styles.badge} ${styles[warning.severity]}`}>
            {SEVERITY_LABEL[warning.severity]}
          </span>
        </div>
        <p className={styles.body}>
          Le coup <span className={`${styles.moveTag} mono`}>{warning.san}</span> semble risqué : {warning.reason}
        </p>
        {warning.bestMoveSan && (
          <div className={styles.hintRow}>
            {revealBest ? (
              <span className={styles.hintReveal}>
                Meilleur coup suggéré : <strong className="mono">{warning.bestMoveSan}</strong>
              </span>
            ) : (
              <button type="button" className={styles.hintBtn} onClick={() => setRevealBest(true)}>
                Voir le meilleur coup
              </button>
            )}
          </div>
        )}
        <div className={styles.actions}>
          <button type="button" onClick={onConfirm}>
            Jouer quand même
          </button>
          <button type="button" className="primary" autoFocus onClick={onCancel}>
            Annuler et rejouer
          </button>
        </div>
      </div>
    </div>
  );
}
