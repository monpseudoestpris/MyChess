import {
  ARTICLE_TOPIC_LABELS,
  type ArticleTopic,
  type LearnArticle,
} from '../../domain/learn/articlesTypes';
import {
  ALL_LEARN_ARTICLES,
  type ArticleBoardMode,
  type ChallengeStatus,
} from '../../state/useLearnArticles';
import { Icon } from '../ui/Icon';
import styles from './LearnHub.module.css';

interface Props {
  topicFilter: 'all' | ArticleTopic;
  filtered: readonly LearnArticle[];
  article: LearnArticle;
  boardMode: ArticleBoardMode;
  diagramStep: number;
  challengeStatus: ChallengeStatus;
  showHint: boolean;
  doneIds: readonly string[];
  onTopicFilterChange: (t: 'all' | ArticleTopic) => void;
  onSelectArticle: (id: string) => void;
  onBoardModeChange: (m: ArticleBoardMode) => void;
  onResetDiagram: () => void;
  onStepDiagramPrev: () => void;
  onStepDiagramNext: () => void;
  onToggleHint: () => void;
  onRevealChallenge: () => void;
  onRetryChallenge: () => void;
  onPlayFromFen: (fen: string) => void;
}

const TOPICS: Array<'all' | ArticleTopic> = [
  'all',
  'center',
  'judge',
  'tactics',
  'strategy',
  'mates',
  'transitions',
];

export function LearnArticlesPanel(p: Props) {
  const totalSteps = p.article.diagram.lineUci.length;

  return (
    <section className={`panel ${styles.card}`}>
      <div className={styles.headerRow}>
        <h2 style={{ marginBottom: 0 }}>Articles & Parcours</h2>
        <span className={`${styles.badge} ${styles.badgeOk}`}>
          {p.doneIds.length} / {ALL_LEARN_ARTICLES.length} validés
        </span>
      </div>

      <div className={styles.pillRow} role="group" aria-label="Filtrer par thème">
        {TOPICS.map((t) => (
          <button
            key={t}
            type="button"
            className={`small ${p.topicFilter === t ? 'on' : ''}`}
            onClick={() => p.onTopicFilterChange(t)}
          >
            {t === 'all' ? 'Tous' : ARTICLE_TOPIC_LABELS[t]}
          </button>
        ))}
      </div>

      <div className={styles.list} style={{ maxHeight: 170 }} role="list" aria-label="Bibliothèque d’articles">
        {p.filtered.map((a) => {
          const done = p.doneIds.includes(a.id);
          const isCur = a.id === p.article.id;
          return (
            <button
              key={a.id}
              type="button"
              className={`${styles.listItem} ${isCur ? styles.listItemActive : ''}`}
              onClick={() => p.onSelectArticle(a.id)}
            >
              <span className={styles.itemMain}>
                <span className={styles.itemTitle}>{a.title}</span>
                <span className={styles.itemSub}>
                  {ARTICLE_TOPIC_LABELS[a.topic]} · {a.level} · {a.readMin} min
                </span>
              </span>
              {done && <span className={`${styles.badge} ${styles.badgeOk}`}>Validé</span>}
            </button>
          );
        })}
      </div>

      <article className={styles.sectionBox}>
        <div className={styles.headerRow}>
          <span className={styles.badge}>
            {ARTICLE_TOPIC_LABELS[p.article.topic]} · {p.article.level}
          </span>
          <span className="small muted">{p.article.readMin} min de lecture</span>
        </div>

        <h3 className={styles.articleTitle} style={{ margin: '2px 0 4px' }}>
          {p.article.title}
        </h3>

        {p.article.paragraphs.map((para) => (
          <p key={para.slice(0, 32)} className={styles.prose}>
            {para}
          </p>
        ))}

        <div className={styles.divider} />

        <div>
          <strong className="small">À retenir :</strong>
          <ul className={styles.bulletList} style={{ marginTop: 4 }}>
            {p.article.takeaways.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>

        <div className={styles.divider} />

        <div className="seg" role="group" aria-label="Plateau synchronisé">
          <button
            type="button"
            className={p.boardMode === 'diagram' ? 'on' : ''}
            onClick={() => p.onBoardModeChange('diagram')}
          >
            Diagramme illustré
          </button>
          <button
            type="button"
            className={p.boardMode === 'challenge' ? 'on' : ''}
            onClick={() => p.onBoardModeChange('challenge')}
          >
            Mini-défi « À vous de jouer »
          </button>
        </div>

        {p.boardMode === 'diagram' ? (
          <>
            <p className="small">
              <strong>{p.article.diagram.title}</strong> — {p.article.diagram.caption}
            </p>
            <div className={styles.actionBar}>
              <button type="button" className="small" disabled={p.diagramStep === 0} onClick={p.onResetDiagram}>
                <Icon name="first" size={14} />Début
              </button>
              <button type="button" className="small" disabled={p.diagramStep === 0} onClick={p.onStepDiagramPrev}>
                <Icon name="prev" size={14} />Préc.
              </button>
              <button type="button" className="primary small" disabled={p.diagramStep >= totalSteps} onClick={p.onStepDiagramNext}>
                <Icon name="next" size={14} />{p.diagramStep >= totalSteps ? 'Fin' : 'Coup suivant'}
              </button>
              <button type="button" className="small" onClick={() => p.onPlayFromFen(p.article.diagram.fen)}>
                <Icon name="play" size={14} />Jouer vs moteur
              </button>
            </div>
          </>
        ) : (
          <>
            <p className={styles.prose}>{p.article.challenge.prompt}</p>
            {p.challengeStatus === 'wrong' && (
              <p className="note err small">Pas tout à fait. Réessayez ou demandez un indice.</p>
            )}
            {p.showHint && p.challengeStatus !== 'solved' && p.challengeStatus !== 'revealed' && (
              <p className="note small">{p.article.challenge.hint}</p>
            )}
            {(p.challengeStatus === 'solved' || p.challengeStatus === 'revealed') && (
              <p className={`note ${p.challengeStatus === 'solved' ? 'ok' : ''} small`}>
                {p.article.challenge.explanation}
              </p>
            )}
            <div className={styles.actionBar}>
              {p.challengeStatus === 'playing' || p.challengeStatus === 'wrong' ? (
                <>
                  <button type="button" className="small" onClick={p.onToggleHint}>
                    <Icon name="info" size={14} />{p.showHint ? 'Masquer indice' : 'Indice'}
                  </button>
                  <button type="button" className="small" onClick={p.onRevealChallenge}>
                    <Icon name="eye" size={14} />Solution
                  </button>
                </>
              ) : (
                <button type="button" className="small" onClick={p.onRetryChallenge}>
                  <Icon name="reset" size={14} />Rejouer le défi
                </button>
              )}
            </div>
          </>
        )}
      </article>
    </section>
  );
}
