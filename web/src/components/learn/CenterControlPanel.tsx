import { CENTER_EXERCISES, type CenterExercise } from '../../domain/learn/centerExercises';
import type {
  CenterControlReport,
  CenterOverlayScope,
  PositionFactorsReport,
} from '../../domain/learn/positionFeatures';
import type { CenterExerciseStatus, CenterLabMode } from '../../state/useCenterLab';
import { Icon } from '../ui/Icon';
import styles from './LearnHub.module.css';

interface Props {
  mode: CenterLabMode;
  scope: CenterOverlayScope;
  exercise: CenterExercise;
  exerciseIdx: number;
  status: CenterExerciseStatus;
  showHint: boolean;
  solvedIds: readonly string[];
  centerReport: CenterControlReport;
  factors: PositionFactorsReport;
  currentGameFen: string;
  onModeChange: (m: CenterLabMode) => void;
  onScopeChange: (s: CenterOverlayScope) => void;
  onSelectExercise: (idx: number) => void;
  onNextExercise: () => void;
  onToggleHint: () => void;
  onReveal: () => void;
  onRetry: () => void;
  onImportCurrentGame: () => void;
  onResetSandbox: () => void;
  onPlayFromFen: (fen: string) => void;
}

const THEME_LABELS: Record<CenterExercise['theme'], string> = {
  occupation: 'Occupation',
  contestation: 'Contestation',
  rupture: 'Rupture',
  'avant-poste': 'Avant-poste',
};

export function CenterControlPanel(p: Props) {
  const coreSquares = p.centerReport.squares.filter((s) => s.zone === 'core');

  return (
    <section className={`panel ${styles.card}`}>
      <div className={styles.headerRow}>
        <h2 style={{ marginBottom: 0 }}>Contrôle du centre</h2>
        <span className={`${styles.badge} ${styles.badgeOk}`}>
          {p.solvedIds.length} / {CENTER_EXERCISES.length}
        </span>
      </div>

      <div className="seg" role="group" aria-label="Mode du laboratoire">
        <button
          type="button"
          className={p.mode === 'exercises' ? 'on' : ''}
          onClick={() => p.onModeChange('exercises')}
        >
          Exercices guidés
        </button>
        <button
          type="button"
          className={p.mode === 'sandbox' ? 'on' : ''}
          onClick={() => p.onModeChange('sandbox')}
        >
          Bac à sable visuel
        </button>
      </div>

      <div className={styles.sectionBox}>
        <div className={styles.headerRow}>
          <span className="small muted">Carte d’emprise sur l’échiquier 2D</span>
          <div className="seg" role="group" aria-label="Portée de la carte centrale">
            {([
              ['core', 'Centre (4)'],
              ['extended', 'Élargi (16)'],
              ['none', 'Masquer'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={p.scope === id ? 'on' : ''}
                onClick={() => p.onScopeChange(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.metricGrid}>
          <div className={styles.metricCell}>
            <span className={styles.metricLabel}>Centre (B / N)</span>
            <span className={styles.metricValue}>
              {p.centerReport.coreWhite} / {p.centerReport.coreBlack}
            </span>
          </div>
          <div className={styles.metricCell}>
            <span className={styles.metricLabel}>Élargi (B / N)</span>
            <span className={styles.metricValue}>
              {p.centerReport.extendedWhite} / {p.centerReport.extendedBlack}
            </span>
          </div>
          <div className={styles.metricCell}>
            <span className={styles.metricLabel}>Pions centraux</span>
            <span className={styles.metricValue}>
              {p.centerReport.whiteCenterPawns} / {p.centerReport.blackCenterPawns}
            </span>
          </div>
        </div>

        <p className="small muted">{p.centerReport.summary}</p>

        <table className={styles.table}>
          <thead>
            <tr>
              <th>Case</th>
              <th>Blancs</th>
              <th>Noirs</th>
              <th>Bilan</th>
            </tr>
          </thead>
          <tbody>
            {coreSquares.map((s) => (
              <tr key={s.square}>
                <td className="mono">{s.square}</td>
                <td className="mono">{s.whiteControl}</td>
                <td className="mono">{s.blackControl}</td>
                <td className={s.diff > 0 ? 'pos mono' : s.diff < 0 ? 'neg mono' : 'muted mono'}>
                  {s.diff > 0 ? `+${s.diff}` : s.diff === 0 ? '=' : s.diff}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {p.mode === 'exercises' ? (
        <>
          <div className={styles.sectionBox}>
            <div className={styles.headerRow}>
              <strong className="truncate">{p.exercise.title}</strong>
              <span className={styles.badge}>{THEME_LABELS[p.exercise.theme]}</span>
            </div>
            <p className={styles.prose}>{p.exercise.prompt}</p>

            {p.status === 'wrong' && (
              <p className="note err small">
                Ce coup ne renforce pas suffisamment le centre. Essayez un autre coup ou demandez un indice.
              </p>
            )}
            {p.showHint && p.status !== 'solved' && p.status !== 'revealed' && (
              <p className="note small">{p.exercise.hint}</p>
            )}
            {(p.status === 'solved' || p.status === 'revealed') && (
              <p className={`note ${p.status === 'solved' ? 'ok' : ''} small`}>
                {p.exercise.explanation}
              </p>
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
                  <button type="button" className="primary small" onClick={p.onNextExercise}>
                    <Icon name="next" size={14} />Exercice suivant
                  </button>
                  <button type="button" className="small" onClick={p.onRetry}>
                    <Icon name="reset" size={14} />Rejouer
                  </button>
                  <button type="button" className="small" onClick={() => p.onPlayFromFen(p.exercise.fen)}>
                    <Icon name="play" size={14} />Jouer vs moteur
                  </button>
                </>
              )}
            </div>
          </div>

          <div className={styles.list} role="list" aria-label="Liste des exercices sur le centre">
            {CENTER_EXERCISES.map((ex, idx) => {
              const solved = p.solvedIds.includes(ex.id);
              const isCurrent = idx === p.exerciseIdx;
              return (
                <button
                  key={ex.id}
                  type="button"
                  className={`${styles.listItem} ${isCurrent ? styles.listItemActive : ''}`}
                  onClick={() => p.onSelectExercise(idx)}
                >
                  <span className={styles.itemMain}>
                    <span className={styles.itemTitle}>{ex.title}</span>
                    <span className={styles.itemSub}>{THEME_LABELS[ex.theme]} · Niv. {ex.difficulty}</span>
                  </span>
                  {solved && <span className={`${styles.badge} ${styles.badgeOk}`}>OK</span>}
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <div className={styles.sectionBox}>
          <p className={styles.prose}>
            Jouez librement des coups pour les deux camps et observez l’évolution immédiate de l’emprise sur le centre.
          </p>
          {p.factors.insights.length > 0 && (
            <ul className={styles.bulletList}>
              {p.factors.insights.slice(0, 4).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
          <div className={styles.actionBar}>
            <button type="button" className="small" onClick={p.onResetSandbox}>
              <Icon name="reset" size={14} />Position initiale
            </button>
            <button type="button" className="small" onClick={p.onImportCurrentGame}>
              <Icon name="board" size={14} />Importer la partie en cours
            </button>
            <button type="button" className="small" onClick={() => p.onPlayFromFen(p.currentGameFen)}>
              <Icon name="play" size={14} />Jouer vs moteur
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
