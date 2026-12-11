import {
  GAME_PHASE_LABELS,
  MISTAKE_NATURE_LABELS,
  type AiCoachRequest,
  type AiCoachResponse,
  type MistakeNature,
  type SrsCard,
  type WeaknessDashboardReport,
} from '@rcg/shared';
import type {
  SrsDrillMode,
  SrsFeedbackBanner,
  SrsQueueFilter,
  SrsStage,
  SrsStageStatus,
  SrsSubView,
} from '../../state/useSrsTrainer';
import { AiTutorCard } from '../ai/AiTutorCard';
import type { AiSpeakingState } from '../../state/useAiCoach';
import { Icon } from '../ui/Icon';
import styles from './LearnHub.module.css';

interface Props {
  subView: SrsSubView;
  onSubViewChange: (v: SrsSubView) => void;
  drillMode: SrsDrillMode;
  onDrillModeChange: (m: SrsDrillMode) => void;
  queueFilter: SrsQueueFilter;
  onQueueFilterChange: (f: SrsQueueFilter) => void;
  cards: readonly SrsCard[];
  queue: readonly SrsCard[];
  dueCount: number;
  loading: boolean;
  error: string | null;
  currentCard: SrsCard | null;
  stage: SrsStage;
  stageStatus: SrsStageStatus;
  hintLevel: 0 | 1 | 2;
  feedback: SrsFeedbackBanner | null;
  scheduledDaysResult: number | null;
  waitingForPunishStep: boolean;
  dashboard: WeaknessDashboardReport;
  onSelectCard: (card: SrsCard) => void;
  onProceedToPunish: () => void;
  onRequestHint: () => void;
  onReveal: () => void;
  onNextCard: () => void;
  onDeleteCard: (id: string) => void;
  onDismissError: () => void;
  onGoToCoach: () => void;
  onGoToReview: () => void;
  aiAvailable?: boolean;
  aiVoiceAvailable?: boolean;
  aiAutoSpeak?: boolean;
  aiSpeaking?: AiSpeakingState;
  onSpeakAi?: (text: string, sourceId: string) => void | Promise<void>;
  onStopAiSpeaking?: () => void;
  onAskAiCoach?: (req: AiCoachRequest, signal?: AbortSignal) => Promise<AiCoachResponse>;
}

function natureBadgeClass(nature: MistakeNature): string {
  if (nature === 'only-defense') return `${styles.badge ?? ''} ${styles.badgeErr ?? ''}`;
  if (nature === 'calculation') return `${styles.badge ?? ''} ${styles.badgeWarn ?? ''}`;
  return styles.badge ?? '';
}

function formatDueRelative(dueAtIso: string): string {
  const diffMs = Date.parse(dueAtIso) - Date.now();
  if (!Number.isFinite(diffMs) || diffMs <= 0) return 'À réviser';
  const hours = Math.round(diffMs / 3600_000);
  if (hours < 24) return `dans ${Math.max(1, hours)} h`;
  const days = Math.round(diffMs / (24 * 3600_000));
  return `J+${days}`;
}

export function SrsReviewPanel(p: Props) {
  const card = p.currentCard;
  const d = p.dashboard;

  return (
    <section className={`panel ${styles.card}`} aria-label="Révisions SRS et Cartographie des faiblesses">
      <div className={styles.headerRow}>
        <h2 style={{ marginBottom: 0 }}>Révisions & Profil</h2>
        <div className="seg" role="tablist" aria-label="Vue SRS">
          <button
            type="button"
            role="tab"
            aria-selected={p.subView === 'review'}
            className={p.subView === 'review' ? 'on' : ''}
            onClick={() => p.onSubViewChange('review')}
          >
            Flashcards ({p.dueCount}/{p.cards.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={p.subView === 'weaknesses'}
            className={p.subView === 'weaknesses' ? 'on' : ''}
            onClick={() => p.onSubViewChange('weaknesses')}
          >
            Faiblesses
          </button>
        </div>
      </div>

      {p.error && (
        <div className="note err small row between">
          <span>{p.error}</span>
          <button type="button" className="link small" onClick={p.onDismissError}>
            Fermer
          </button>
        </div>
      )}

      {p.loading ? (
        <div className={styles.sectionBox}>
          <p className="small muted">Chargement de votre deck SRS et de vos statistiques…</p>
        </div>
      ) : p.subView === 'weaknesses' ? (
        <>
          <div className={styles.sectionBox}>
            <div className={styles.headerRow}>
              <strong className="small">Diagnostic prioritaire</strong>
              <span className={styles.badge}>
                {d.analyzedGamesCount} bilan{d.analyzedGamesCount > 1 ? 's' : ''} · {d.historyGamesCount} partie{d.historyGamesCount > 1 ? 's' : ''}
              </span>
            </div>
            <p className={styles.prose} style={{ margin: 0 }}>
              {d.headlineAdvice}
            </p>
          </div>

          <div className={styles.metricGrid}>
            <div className={styles.metricCell}>
              <span className={styles.metricLabel}>Conversion ≥ +2,0</span>
              <span className={styles.metricValue}>
                {d.conversion.conversionRatePct !== null
                  ? `${d.conversion.conversionRatePct}%`
                  : '—'}
              </span>
              <span className="small muted">
                {d.conversion.winningGames > 0
                  ? `${d.conversion.convertedWins}/${d.conversion.winningGames} gagnées`
                  : 'Aucun échantillon'}
              </span>
            </div>
            <div className={styles.metricCell}>
              <span className={styles.metricLabel}>Sauvetage ≤ −2,0</span>
              <span className={styles.metricValue}>
                {d.conversion.saveRatePct !== null ? `${d.conversion.saveRatePct}%` : '—'}
              </span>
              <span className="small muted">
                {d.conversion.difficultGames > 0
                  ? `${d.conversion.savedGames}/${d.conversion.difficultGames} sauvées`
                  : 'Aucun échantillon'}
              </span>
            </div>
            <div className={styles.metricCell}>
              <span className={styles.metricLabel}>Cartes maîtrisées</span>
              <span className={styles.metricValue}>
                {d.deckSummary.masteredCards}/{d.deckSummary.totalCards}
              </span>
              <span className="small muted">{d.deckSummary.dueNow} à réviser</span>
            </div>
          </div>

          <div className={styles.sectionBox}>
            <strong className="small">Précision & pertes par phase de jeu</strong>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Phase</th>
                  <th>Coups</th>
                  <th>ACPL</th>
                  <th>Perte Win%</th>
                  <th>Fautes</th>
                </tr>
              </thead>
              <tbody>
                {d.phaseStats.map((ph) => {
                  const isWeakest = d.weakestPhase === ph.phase;
                  return (
                    <tr key={ph.phase}>
                      <td>
                        <strong>{ph.label}</strong>
                        {isWeakest && (
                          <span className={`${styles.badge} ${styles.badgeWarn}`} style={{ marginLeft: 6 }}>
                            Cible
                          </span>
                        )}
                      </td>
                      <td>{ph.moveCount}</td>
                      <td>{ph.moveCount > 0 ? ph.acpl : '—'}</td>
                      <td>{ph.moveCount > 0 ? `${ph.avgWinLoss}%` : '—'}</td>
                      <td>{ph.moveCount > 0 ? `${ph.errorRatePct}%` : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className={styles.sectionBox}>
            <strong className="small">Profil de vos erreurs (Vigilance vs Calcul)</strong>
            {d.natureBreakdown.total === 0 ? (
              <p className="small muted" style={{ margin: 0 }}>
                Aucune erreur classifiée pour l’instant. Lancez un Bilan Stockfish après une partie.
              </p>
            ) : (
              <div className={styles.metricGrid}>
                <div className={styles.metricCell}>
                  <span className={styles.metricLabel}>Vigilance (calme)</span>
                  <span className={styles.metricValue}>{d.natureBreakdown.vigilance}</span>
                </div>
                <div className={styles.metricCell}>
                  <span className={styles.metricLabel}>Chaos tactique</span>
                  <span className={styles.metricValue}>{d.natureBreakdown.calculation}</span>
                </div>
                <div className={styles.metricCell}>
                  <span className={styles.metricLabel}>Défense unique</span>
                  <span className={styles.metricValue}>{d.natureBreakdown.onlyDefense}</span>
                </div>
              </div>
            )}
          </div>

          <div className={styles.sectionBox}>
            <strong className="small">Ouvertures où vous sous-performez</strong>
            {d.weakOpenings.length === 0 ? (
              <p className="small muted" style={{ margin: 0 }}>
                Jouez ou analysez quelques parties pour voir apparaître vos ouvertures prioritaires.
              </p>
            ) : (
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Ouverture</th>
                    <th>Parties</th>
                    <th>Score</th>
                    <th>ACPL</th>
                  </tr>
                </thead>
                <tbody>
                  {d.weakOpenings.map((op) => (
                    <tr key={op.openingName}>
                      <td style={{ maxWidth: 165 }} className="truncate" title={op.openingName}>
                        {op.eco ? <span className="mono muted">{op.eco} </span> : null}
                        {op.openingName}
                      </td>
                      <td>{op.games}</td>
                      <td>{op.winRatePct !== null ? `${op.winRatePct}%` : '—'}</td>
                      <td>{op.acpl !== null ? op.acpl : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      ) : p.cards.length === 0 ? (
        <div className={styles.sectionBox}>
          <p className={styles.prose} style={{ margin: 0 }}>
            Votre deck de répétition espacée (SRS) est encore vide. Convertissez automatiquement vos gaffes en flashcards depuis le <strong>Bilan Stockfish</strong> d’une partie ou en 1 clic depuis le <strong>Mode Coach</strong> : vous rejouerez vos erreurs à J+1, J+3, J+7, puis apprendrez à les punir avec les couleurs inversées.
          </p>
          <div className={styles.actionBar}>
            <button type="button" className="primary small" onClick={p.onGoToCoach}>
              <Icon name="sparkles" size={14} /> Jouer avec le Coach
            </button>
            <button type="button" className="small" onClick={p.onGoToReview}>
              <Icon name="pgn" size={14} /> Ouvrir le Bilan de partie
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className={styles.sectionBox}>
            <div className={styles.headerRow}>
              <span className="small muted">Mode d’exercice</span>
              <div className="seg" role="group" aria-label="Mode de révision SRS">
                <button
                  type="button"
                  className={p.drillMode === 'both' ? 'on' : ''}
                  onClick={() => p.onDrillModeChange('both')}
                  title="Trouver d’abord le bon coup, puis inverser l’échiquier pour punir votre gaffe"
                >
                  Corriger → Punir
                </button>
                <button
                  type="button"
                  className={p.drillMode === 'fix' ? 'on' : ''}
                  onClick={() => p.onDrillModeChange('fix')}
                >
                  Corriger
                </button>
                <button
                  type="button"
                  className={p.drillMode === 'punish' ? 'on' : ''}
                  onClick={() => p.onDrillModeChange('punish')}
                >
                  Punir (inversé)
                </button>
              </div>
            </div>

            <div className={styles.headerRow}>
              <span className="small muted">File de cartes</span>
              <div className="seg" role="group" aria-label="Filtre d'échéance SRS">
                <button
                  type="button"
                  className={p.queueFilter === 'due' ? 'on' : ''}
                  onClick={() => p.onQueueFilterChange('due')}
                >
                  À l’échéance ({p.dueCount})
                </button>
                <button
                  type="button"
                  className={p.queueFilter === 'all' ? 'on' : ''}
                  onClick={() => p.onQueueFilterChange('all')}
                >
                  Tout le deck ({p.cards.length})
                </button>
              </div>
            </div>
          </div>

          {!card ? (
            <div className={styles.sectionBox}>
              <p className={styles.prose} style={{ margin: 0 }}>
                Toutes vos cartes arrivées à échéance sont révisées pour aujourd’hui !
              </p>
              <div className={styles.actionBar}>
                <button
                  type="button"
                  className="primary small"
                  onClick={() => p.onQueueFilterChange('all')}
                >
                  <Icon name="reset" size={14} /> Réviser librement tout le deck ({p.cards.length})
                </button>
                <button
                  type="button"
                  className="small"
                  onClick={() => p.onSubViewChange('weaknesses')}
                >
                  <Icon name="scale" size={14} /> Voir mes faiblesses
                </button>
              </div>
            </div>
          ) : (
            <div className={styles.sectionBox}>
              <div className={styles.headerRow}>
                <span className="small">
                  <strong>
                    {p.stage === 'fix'
                      ? 'Étape 1 · Corrigez votre coup'
                      : 'Étape 2 · Punissez votre propre gaffe'}
                  </strong>
                </span>
                <span className={natureBadgeClass(card.nature)}>
                  {MISTAKE_NATURE_LABELS[card.nature]}
                </span>
              </div>

              <div className={styles.pillRow}>
                <span className={styles.badge}>{GAME_PHASE_LABELS[card.phase]}</span>
                <span className={styles.badge}>
                  Coup {card.moveNumber} · −{card.winLoss}% Win
                </span>
                {card.openingName && (
                  <span className={styles.badge}>
                    {card.openingEco ? `${card.openingEco} · ` : ''}
                    {card.openingName}
                  </span>
                )}
                {card.opponentName && (
                  <span className={styles.badge}>vs {card.opponentName}</span>
                )}
              </div>

              <p className={styles.prose} style={{ margin: 0 }}>
                {p.stage === 'fix' ? (
                  <>
                    En partie, vous aviez joué <strong className="mono">{card.mistakeSan}</strong> avec les{' '}
                    <strong>{card.playerColor === 'w' ? 'Blancs' : 'Noirs'}</strong>. Jouez le meilleur coup sur l’échiquier !
                  </>
                ) : (
                  <>
                    Couleurs inversées : votre camp d’origine vient de commettre la gaffe{' '}
                    <strong className="mono">{card.mistakeSan}</strong>. Jouez la réfutation adverse !
                  </>
                )}
              </p>

              {p.feedback && (
                <div
                  className={`note small ${
                    p.feedback.tone === 'ok'
                      ? 'ok'
                      : p.feedback.tone === 'err'
                        ? 'err'
                        : ''
                  }`}
                >
                  {p.feedback.text}
                  {p.scheduledDaysResult !== null && (
                    <span className="mono" style={{ marginLeft: 6 }}>
                      (Prochaine révision : J+{p.scheduledDaysResult})
                    </span>
                  )}
                </div>
              )}

              {p.stageStatus === 'playing' && p.aiAvailable && p.onAskAiCoach && (
                <AiTutorCard
                  available={p.aiAvailable}
                  contextKey={`srs-hint-${card.id}-${p.stage}`}
                  title="Indice Prof IA (sans spoiler)"
                  buttonLabel="Indice pédagogique (IA)"
                  compact
                  onAsk={p.onAskAiCoach}
                  voiceAvailable={p.aiVoiceAvailable}
                  autoSpeak={p.aiAutoSpeak}
                  speaking={p.aiSpeaking}
                  onSpeak={p.onSpeakAi}
                  onStopSpeaking={p.onStopAiSpeaking}
                  buildRequest={() => ({
                    kind: 'hint',
                    context: {
                      fen: p.stage === 'fix' ? card.fenBefore : card.fenAfterMistake,
                      playerColor: p.stage === 'fix' ? card.playerColor : card.playerColor === 'w' ? 'b' : 'w',
                      phase: card.phase,
                      openingName: card.openingName,
                      openingEco: card.openingEco,
                      playedSan: p.stage === 'punish' ? card.mistakeSan : undefined,
                      hiddenSolutionSan: p.stage === 'fix' ? card.bestMoveSan : card.punishmentSan,
                      hintLevel: p.hintLevel >= 1 ? 2 : 1,
                    },
                  })}
                />
              )}

              <div className={styles.actionBar}>
                {p.stageStatus === 'playing' ? (
                  <>
                    <button
                      type="button"
                      className="small"
                      disabled={p.hintLevel >= 2}
                      onClick={p.onRequestHint}
                    >
                      <Icon name="sparkles" size={14} />{' '}
                      {p.hintLevel === 0 ? 'Indice (pièce)' : 'Indice (flèche)'}
                    </button>
                    <button type="button" className="small" onClick={p.onReveal}>
                      <Icon name="eye" size={14} /> Voir la solution
                    </button>
                  </>
                ) : p.waitingForPunishStep ? (
                  <button
                    type="button"
                    className="primary small"
                    onClick={p.onProceedToPunish}
                  >
                    <Icon name="flip" size={14} /> Étape 2 : Punir ma gaffe (inverser)
                  </button>
                ) : (
                  <button type="button" className="primary small" onClick={p.onNextCard}>
                    <Icon name="next" size={14} /> Carte suivante
                  </button>
                )}

                <button
                  type="button"
                  className="small"
                  onClick={() => p.onDeleteCard(card.id)}
                  title="Retirer cette carte du deck SRS"
                  style={{ marginLeft: 'auto' }}
                >
                  <Icon name="trash" size={14} /> Supprimer
                </button>
              </div>
            </div>
          )}

          {p.cards.length > 1 && (
            <div>
              <span className="small muted">Cartes du deck ({p.cards.length}) :</span>
              <div className={styles.list} style={{ marginTop: 6, maxHeight: 175 }}>
                {p.cards.slice(0, 40).map((item) => {
                  const isSel = card?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`${styles.listItem} ${isSel ? styles.listItemActive : ''}`}
                      onClick={() => p.onSelectCard(item)}
                    >
                      <span className={styles.itemMain}>
                        <span className={styles.itemTitle}>
                          Coup {item.moveNumber} · {item.mistakeSan} → {item.bestMoveSan}
                        </span>
                        <span className={styles.itemSub}>
                          {GAME_PHASE_LABELS[item.phase]} · {MISTAKE_NATURE_LABELS[item.nature]}
                        </span>
                      </span>
                      <span className={styles.badge}>{formatDueRelative(item.dueAtIso)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
