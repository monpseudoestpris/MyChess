import { useEffect } from 'react';
import type { GameResultSummary } from '../../domain/gameResultSummary';
import { Icon } from '../ui/Icon';
import styles from './GameResultModal.module.css';

interface Props {
  summary: GameResultSummary;
  movesCount: number;
  openingName?: string;
  canReplay: boolean;
  onClose: () => void;
  onReplay: () => void;
  onAnalyze?: () => void;
  onDownloadPgn?: () => void;
}

/** Modale explicative affichée à la fin d'une partie (victoire, défaite ou nulle). */
export function GameResultModal({
  summary,
  movesCount,
  openingName,
  canReplay,
  onClose,
  onReplay,
  onAnalyze,
  onDownloadPgn,
}: Props) {
  useEffect(() => {
    const onKeyDown = (evt: KeyboardEvent) => {
      if (evt.code === 'Escape') {
        evt.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const emblemIcon = summary.tone === 'win'
    ? 'trophy'
    : summary.tone === 'loss'
      ? 'flag'
      : summary.tone === 'draw'
        ? 'shield'
        : 'crown';

  return (
    <div
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="game-result-title"
      aria-describedby="game-result-explanation"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className={`${styles.modal} ${styles[summary.tone]}`}>
        <button
          type="button"
          className={styles.closeBtn}
          onClick={onClose}
          aria-label="Fermer et consulter l'échiquier"
          title="Fermer (Échap)"
        >
          <Icon name="close" size={16} />
        </button>

        <div className={styles.header}>
          <div className={styles.emblem} aria-hidden="true">
            <Icon name={emblemIcon} size={24} />
          </div>
          <div className={styles.titleBlock}>
            <h2 id="game-result-title" className={styles.headline}>{summary.headline}</h2>
            <p className={styles.subline}>{summary.subline}</p>
          </div>
          <div className={`${styles.score} mono`} aria-label={`Score ${summary.scoreLabel}`}>
            {summary.scoreLabel}
          </div>
        </div>

        <div className={styles.divider} />

        <div className={styles.reasonSection} id="game-result-explanation">
          <div className={styles.reasonHeading}>
            <Icon name="info" size={16} />
            <strong>{summary.reasonTitle}</strong>
          </div>
          <p className={styles.explanation}>{summary.explanation}</p>
          {summary.tip && <p className={styles.tip}>{summary.tip}</p>}
        </div>

        {(movesCount > 0 || openingName) && (
          <div className={styles.metaRow}>
            {movesCount > 0 && (
              <span className="mono">
                {movesCount} {movesCount > 1 ? 'coups' : 'coup'}
              </span>
            )}
            {openingName && <span className={styles.openingName}>{openingName}</span>}
          </div>
        )}

        <div className={styles.divider} />

        <div className={styles.actions}>
          <button type="button" onClick={onClose}>
            <Icon name="eye" size={15} /> Voir l’échiquier
          </button>
          {onDownloadPgn && (
            <button type="button" onClick={onDownloadPgn}>
              <Icon name="download" size={15} /> Sauver PGN
            </button>
          )}
          {onAnalyze && (
            <button type="button" onClick={onAnalyze}>
              <Icon name="sparkles" size={15} /> Analyser
            </button>
          )}
          {canReplay && (
            <button type="button" className="primary" autoFocus onClick={onReplay}>
              <Icon name="reset" size={15} /> Rejouer
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
