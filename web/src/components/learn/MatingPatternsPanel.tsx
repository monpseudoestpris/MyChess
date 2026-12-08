import { MATING_PATTERNS, type MatingPattern } from '../../domain/learn/matingPatterns';
import type { MatingPatternMode, MatingPracticeStatus } from '../../state/useMatingPatterns';
import { Icon } from '../ui/Icon';
import styles from './LearnHub.module.css';

interface Props {
  pattern: MatingPattern;
  patternIdx: number;
  mode: MatingPatternMode;
  demoStep: number;
  status: MatingPracticeStatus;
  showHint: boolean;
  masteredIds: readonly string[];
  onSelectPattern: (idx: number) => void;
  onModeChange: (m: MatingPatternMode) => void;
  onStepDemoPrev: () => void;
  onStepDemoNext: () => void;
  onResetDemo: () => void;
  onToggleHint: () => void;
  onReveal: () => void;
  onRetry: () => void;
  onNextPattern: () => void;
  onOpenLichessTheme: (themeId: string) => void;
  onOpenSi5Mates: () => void;
  onPlayFromFen: (fen: string) => void;
}

export function MatingPatternsPanel(p: Props) {
  const totalSteps = p.pattern.solutionUci.length;

  return (
    <section className={`panel ${styles.card}`}>
      <div className={styles.headerRow}>
        <h2 style={{ marginBottom: 0 }}>Figures de mat</h2>
        <span className={`${styles.badge} ${styles.badgeOk}`}>
          {p.masteredIds.length} / {MATING_PATTERNS.length}
        </span>
      </div>

      <div className="seg" role="group" aria-label="Mode d’étude">
        <button
          type="button"
          className={p.mode === 'demo' ? 'on' : ''}
          onClick={() => p.onModeChange('demo')}
        >
          Comprendre
        </button>
        <button
          type="button"
          className={p.mode === 'practice' ? 'on' : ''}
          onClick={() => p.onModeChange('practice')}
        >
          Pratiquer
        </button>
      </div>

      <div className={styles.sectionBox}>
        <div className={styles.headerRow}>
          <strong className="truncate">{p.pattern.name}</strong>
          <span className={styles.badge}>{p.pattern.piecesLabel}</span>
        </div>
        <p className={styles.prose}>{p.pattern.summary}</p>
        <p className="small muted">{p.pattern.keyIdea}</p>

        {p.mode === 'demo' ? (
          <div className={styles.actionBar}>
            <button type="button" className="small" disabled={p.demoStep === 0} onClick={p.onResetDemo}>
              <Icon name="first" size={14} />Début
            </button>
            <button type="button" className="small" disabled={p.demoStep === 0} onClick={p.onStepDemoPrev}>
              <Icon name="prev" size={14} />Préc.
            </button>
            <button type="button" className="primary small" disabled={p.demoStep >= totalSteps} onClick={p.onStepDemoNext}>
              <Icon name="next" size={14} />{p.demoStep >= totalSteps ? 'Mat atteint' : 'Voir le coup'}
            </button>
            <button type="button" className="small" onClick={() => p.onModeChange('practice')}>
              <Icon name="play" size={14} />S’exercer
            </button>
          </div>
        ) : (
          <>
            {p.status === 'wrong' && (
              <p className="note err small">Ce n’est pas le coup de mat. Cherchez l’échec forcé ou demandez un indice.</p>
            )}
            {p.status === 'solved' && (
              <p className="note ok small">Échec et mat ! Figure « {p.pattern.name} » validée.</p>
            )}
            {p.status === 'revealed' && (
              <p className="note small">Solution affichée sur le plateau. Réessayez pour la mémoriser.</p>
            )}
            <div className={styles.actionBar}>
              {p.status === 'playing' || p.status === 'wrong' ? (
                <>
                  <button type="button" className="small" onClick={p.onToggleHint}>
                    <Icon name="info" size={14} />{p.showHint ? 'Masquer indice' : 'Indice'}
                  </button>
                  <button type="button" className="small" onClick={p.onReveal}>
                    <Icon name="eye" size={14} />Solution
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="primary small" onClick={p.onNextPattern}>
                    <Icon name="next" size={14} />Figure suivante
                  </button>
                  <button type="button" className="small" onClick={p.onRetry}>
                    <Icon name="reset" size={14} />Rejouer
                  </button>
                </>
              )}
            </div>
          </>
        )}

        <div className={styles.divider} />

        <div className={styles.actionBar}>
          {p.pattern.lichessThemeId && (
            <button
              type="button"
              className="small"
              onClick={() => p.onOpenLichessTheme(p.pattern.lichessThemeId as string)}
            >
              <Icon name="puzzle" size={14} />S’entraîner (Puzzles Lichess)
            </button>
          )}
          <button type="button" className="small" onClick={p.onOpenSi5Mates}>
            <Icon name="crown" size={14} />Mats de ma base .si5
          </button>
          <button type="button" className="small" onClick={() => p.onPlayFromFen(p.pattern.fen)}>
            <Icon name="board" size={14} />Analyser
          </button>
        </div>
      </div>

      <div className={styles.list} role="list" aria-label="Catalogue des 16 figures de mat">
        {MATING_PATTERNS.map((pat, idx) => {
          const done = p.masteredIds.includes(pat.id);
          const isCurrent = idx === p.patternIdx;
          return (
            <button
              key={pat.id}
              type="button"
              className={`${styles.listItem} ${isCurrent ? styles.listItemActive : ''}`}
              onClick={() => p.onSelectPattern(idx)}
            >
              <span className={styles.itemMain}>
                <span className={styles.itemTitle}>{pat.name}</span>
                <span className={styles.itemSub}>{pat.piecesLabel} · Niv. {pat.difficulty}</span>
              </span>
              {done && <span className={`${styles.badge} ${styles.badgeOk}`}>OK</span>}
            </button>
          );
        })}
      </div>
    </section>
  );
}
