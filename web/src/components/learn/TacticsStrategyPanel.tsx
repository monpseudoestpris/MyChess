import {
  TACTICS_STRATEGY_LESSONS,
  type LessonCategory,
  type TacticsStrategyLesson,
} from '../../domain/learn/tacticsStrategyCatalog';
import type { LessonAttemptStatus } from '../../state/useTacticsStrategy';
import { Icon } from '../ui/Icon';
import styles from './LearnHub.module.css';

interface Props {
  category: 'all' | LessonCategory;
  filtered: readonly TacticsStrategyLesson[];
  lesson: TacticsStrategyLesson;
  status: LessonAttemptStatus;
  showHint: boolean;
  doneIds: readonly string[];
  onCategoryChange: (c: 'all' | LessonCategory) => void;
  onSelectLesson: (id: string) => void;
  onToggleHint: () => void;
  onReveal: () => void;
  onRetry: () => void;
  onNextLesson: () => void;
  onOpenLichessTheme: (themeId: string) => void;
  onPlayFromFen: (fen: string) => void;
}

export function TacticsStrategyPanel(p: Props) {
  return (
    <section className={`panel ${styles.card}`}>
      <div className={styles.headerRow}>
        <h2 style={{ marginBottom: 0 }}>Tactique & Stratégie</h2>
        <span className={`${styles.badge} ${styles.badgeOk}`}>
          {p.doneIds.length} / {TACTICS_STRATEGY_LESSONS.length}
        </span>
      </div>

      <div className="seg" role="group" aria-label="Filtre de discipline">
        {([
          ['all', 'Tout (16)'],
          ['tactics', 'Tactique (9)'],
          ['strategy', 'Stratégie (7)'],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={p.category === id ? 'on' : ''}
            onClick={() => p.onCategoryChange(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className={styles.sectionBox}>
        <div className={styles.headerRow}>
          <strong className="truncate">{p.lesson.title}</strong>
          <span className={styles.badge}>
            {p.lesson.category === 'tactics' ? 'Tactique' : 'Stratégie'} · Niv. {p.lesson.difficulty}
          </span>
        </div>
        <p className={styles.prose}>{p.lesson.summary}</p>
        <p className="small muted">{p.lesson.principle}</p>

        <div className={styles.divider} />

        <p className={styles.prose}>
          <strong>Exercice :</strong> {p.lesson.prompt}
        </p>

        {p.status === 'wrong' && (
          <p className="note err small">Ce n’est pas le coup thématique attendu. Réessayez ou affichez l’indice.</p>
        )}
        {p.showHint && p.status !== 'solved' && p.status !== 'revealed' && (
          <p className="note small">{p.lesson.hint}</p>
        )}
        {(p.status === 'solved' || p.status === 'revealed') && (
          <p className={`note ${p.status === 'solved' ? 'ok' : ''} small`}>{p.lesson.explanation}</p>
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
              <button type="button" className="primary small" onClick={p.onNextLesson}>
                <Icon name="next" size={14} />Fiche suivante
              </button>
              <button type="button" className="small" onClick={p.onRetry}>
                <Icon name="reset" size={14} />Rejouer
              </button>
            </>
          )}
        </div>

        <div className={styles.divider} />

        <div className={styles.actionBar}>
          {p.lesson.lichessThemeId && (
            <button
              type="button"
              className="small"
              onClick={() => p.onOpenLichessTheme(p.lesson.lichessThemeId as string)}
            >
              <Icon name="puzzle" size={14} />S’entraîner (Puzzles Lichess)
            </button>
          )}
          <button type="button" className="small" onClick={() => p.onPlayFromFen(p.lesson.fen)}>
            <Icon name="play" size={14} />Jouer le plan vs moteur
          </button>
        </div>
      </div>

      <div className={styles.list} role="list" aria-label="Liste des fiches tactique et stratégie">
        {p.filtered.map((item) => {
          const done = p.doneIds.includes(item.id);
          const isCur = item.id === p.lesson.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`${styles.listItem} ${isCur ? styles.listItemActive : ''}`}
              onClick={() => p.onSelectLesson(item.id)}
            >
              <span className={styles.itemMain}>
                <span className={styles.itemTitle}>{item.title}</span>
                <span className={styles.itemSub}>
                  {item.category === 'tactics' ? 'Tactique' : 'Stratégie'} · Niv. {item.difficulty}
                </span>
              </span>
              {done && <span className={`${styles.badge} ${styles.badgeOk}`}>OK</span>}
            </button>
          );
        })}
      </div>
    </section>
  );
}
