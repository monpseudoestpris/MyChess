import { useState } from 'react';
import { getCoachPersonaProfile, type AiCoachRequest, type AiCoachResponse, type EngineConfig, type PieceColor } from '@rcg/shared';
import type { GameState, GameStatus } from '../../domain/chessGame';
import type { OpeningEntry } from '../../domain/openings';
import type { CoachMoveFeedback, CoachVerdict } from '../../domain/learn/coachAnalysis';
import type { CascadingHintLevel, CascadingHintOutput } from '../../domain/intuitionAssist';
import type { CoachStrength } from '../../state/useCoachMode';
import type { AiSpeakingState } from '../../state/useAiCoach';
import type { PvPreviewRequest, PvPreviewState } from '../../state/usePvPreview';
import { AiTutorCard } from '../ai/AiTutorCard';
import { PvLinePlayer } from '../game/PvLinePlayer';
import { Icon } from '../ui/Icon';
import { CoachPersonaPicker } from './CoachPersonaPicker';
import styles from './LearnHub.module.css';

interface Props {
  engines: readonly EngineConfig[];
  game: GameState;
  status: GameStatus;
  currentOpening: OpeningEntry | null;
  playerColor: PieceColor;
  coachStrength: CoachStrength;
  coachPersonaId: string | null;
  isHybridEngineActive: boolean;
  opponentEngineId: string | null;
  hasAnalystEngine: boolean;
  pauseOnMistake: boolean;
  feedbacks: readonly CoachMoveFeedback[];
  activeFeedback: CoachMoveFeedback | null;
  evaluating: boolean;
  coachThinking: boolean;
  waitingToContinue: boolean;
  error: string | null;
  activePreview: PvPreviewState | null;
  onOpenPreview: (req: PvPreviewRequest) => void;
  onGotoPreviewStep: (step: number) => void;
  onTogglePreviewAutoPlay: () => void;
  onClosePreview: () => void;
  onStartNew: (color?: PieceColor, strength?: CoachStrength) => void;
  onStrengthChange: (s: CoachStrength) => void;
  onCoachPersonaChange: (id: string | null) => void;
  onEngineChange: (id: string) => void;
  onPauseOnMistakeChange: (v: boolean) => void;
  onContinue: () => void;
  onUndo: () => void;
  onSelectFeedbackPly: (ply: number) => void;
  onDismissError: () => void;
  onOpenEngines: () => void;
  canRequestHint?: boolean;
  hintLevel?: CascadingHintLevel;
  hintOutput?: CascadingHintOutput;
  hintLoading?: boolean;
  onSetHintLevel?: (level: CascadingHintLevel) => void;
  onClearHint?: () => void;
  canSaveFeedbackToSrs?: boolean;
  feedbackSavedToSrs?: boolean;
  onSaveFeedbackToSrs?: () => void;
  aiAvailable?: boolean;
  aiVoiceAvailable?: boolean;
  aiAutoSpeak?: boolean;
  aiSpeaking?: AiSpeakingState;
  onSpeakAi?: (text: string, sourceId: string) => void | Promise<void>;
  onStopAiSpeaking?: () => void;
  onAskAiCoach?: (req: AiCoachRequest, signal?: AbortSignal) => Promise<AiCoachResponse>;
}

const STRENGTH_OPTIONS: ReadonlyArray<{ id: CoachStrength; label: string }> = [
  { id: 1000, label: '1000' },
  { id: 1300, label: '1300' },
  { id: 1600, label: '1600' },
  { id: 1900, label: '1900' },
  { id: 2200, label: '2200' },
  { id: 'max', label: 'Max' },
];

function badgeClassForVerdict(v: CoachVerdict): string {
  if (v === 'best' || v === 'excellent' || v === 'good') return `${styles.badge} ${styles.badgeOk}`;
  if (v === 'inaccuracy') return `${styles.badge} ${styles.badgeWarn}`;
  return `${styles.badge} ${styles.badgeErr}`;
}

export function CoachModePanel(p: Props) {
  const fb = p.activeFeedback;
  const [autoAiExplain, setAutoAiExplain] = useState(false);
  const activePersona = getCoachPersonaProfile(p.coachPersonaId);

  return (
    <section className={`panel ${styles.card}`}>
      <div className={styles.headerRow}>
        <h2 style={{ marginBottom: 0 }}>Mode Coach</h2>
        <button type="button" className="primary small" onClick={() => p.onStartNew()}>
          <Icon name="reset" size={14} />Nouvelle partie
        </button>
      </div>

      <div className={styles.sectionBox}>
        <CoachPersonaPicker
          variant="full"
          value={p.coachPersonaId}
          onChange={p.onCoachPersonaChange}
          hybridActive={p.isHybridEngineActive}
        />
      </div>

      {!p.hasAnalystEngine && (
        <div className={styles.sectionBox}>
          <p className="note err small">
            Aucun moteur UCI configuré. Installez ou ajoutez Stockfish pour activer l’analyse coup par coup du Coach.
          </p>
          <button type="button" className="small" onClick={p.onOpenEngines}>
            <Icon name="engine" size={14} />Configurer un moteur
          </button>
        </div>
      )}

      {p.error && (
        <div className="note err small row between">
          <span>{p.error}</span>
          <button type="button" className="link small" onClick={p.onDismissError}>Fermer</button>
        </div>
      )}

      <div className={styles.sectionBox}>
        <div className={styles.headerRow}>
          <span className="small muted">Votre camp</span>
          <div className="seg" role="group" aria-label="Couleur du joueur">
            <button
              type="button"
              className={p.playerColor === 'w' ? 'on' : ''}
              onClick={() => p.onStartNew('w')}
            >
              Blancs
            </button>
            <button
              type="button"
              className={p.playerColor === 'b' ? 'on' : ''}
              onClick={() => p.onStartNew('b')}
            >
              Noirs
            </button>
          </div>
        </div>

        <div className={styles.headerRow}>
          <span className="small muted">Niveau du Coach</span>
          <div className="seg" role="group" aria-label="Niveau Elo du Coach">
            {STRENGTH_OPTIONS.map((opt) => (
              <button
                key={String(opt.id)}
                type="button"
                className={p.coachStrength === opt.id ? 'on' : ''}
                onClick={() => p.onStrengthChange(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {!p.isHybridEngineActive && p.engines.length > 1 && (
          <div className={styles.headerRow}>
            <span className="small muted">Moteur adversaire</span>
            <select
              value={p.opponentEngineId ?? ''}
              onChange={(e) => p.onEngineChange(e.target.value)}
              style={{ maxWidth: 190 }}
              aria-label="Moteur du Coach"
            >
              {p.engines.map((e) => (
                <option key={e.id} value={e.id}>{e.name}</option>
              ))}
            </select>
          </div>
        )}

        <label className="row small" style={{ gap: 8, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={p.pauseOnMistake}
            onChange={(e) => p.onPauseOnMistakeChange(e.target.checked)}
          />
          <span>Mettre en pause sur imprécision / erreur pour reprendre ou voir les risques</span>
        </label>
      </div>

      {p.currentOpening && (
        <div className={styles.headerRow}>
          <span className="small muted truncate">
            Ouverture : <strong style={{ color: 'var(--text)' }}>{p.currentOpening.name}</strong>
          </span>
          <span className={styles.badge}>{p.currentOpening.eco}</span>
        </div>
      )}

      {p.status.result !== '*' && (
        <p className="note ok small">
          Partie terminée : <strong className="mono">{p.status.result}</strong>
          {p.status.reason ? ` (${p.status.reason})` : ''}.
        </p>
      )}

      {p.evaluating && (
        <div className={styles.sectionBox}>
          <p className="small muted">Le Coach analyse votre coup (3 lignes + risques)…</p>
        </div>
      )}

      {p.coachThinking && !p.evaluating && (
        <div className={styles.sectionBox}>
          <p className="small muted">Le Coach prépare sa réponse…</p>
        </div>
      )}

      {p.status.result === '*' &&
        !p.waitingToContinue &&
        !p.evaluating &&
        !p.coachThinking &&
        p.hasAnalystEngine &&
        p.onSetHintLevel && (
          <div className={styles.sectionBox}>
            <div className={styles.headerRow}>
              <strong className="small">Aide avant de jouer (sans spoiler)</strong>
              {(p.hintLevel ?? 0) > 0 && p.onClearHint && (
                <button type="button" className="link small" onClick={p.onClearHint}>
                  Masquer
                </button>
              )}
            </div>
            <div className="seg" role="group" aria-label="Indices gradués du Coach" style={{ width: '100%' }}>
              <button
                type="button"
                className={p.hintLevel === 1 ? 'on' : ''}
                disabled={!p.canRequestHint}
                onClick={() => p.onSetHintLevel!(p.hintLevel === 1 ? 0 : 1)}
                style={{ flex: 1 }}
              >
                1 · Menace
              </button>
              <button
                type="button"
                className={p.hintLevel === 2 ? 'on' : ''}
                disabled={!p.canRequestHint}
                onClick={() => p.onSetHintLevel!(p.hintLevel === 2 ? 0 : 2)}
                style={{ flex: 1 }}
              >
                2 · Pièce
              </button>
              <button
                type="button"
                className={p.hintLevel === 3 ? 'on' : ''}
                disabled={!p.canRequestHint}
                onClick={() => p.onSetHintLevel!(p.hintLevel === 3 ? 0 : 3)}
                style={{ flex: 1 }}
              >
                3 · Coup
              </button>
            </div>
            {(p.hintLevel ?? 0) > 0 && p.hintOutput && (
              <p className="small muted" style={{ margin: 0 }}>
                <strong style={{ color: 'var(--text)' }}>{p.hintOutput.title}</strong> —{' '}
                {p.hintLoading ? 'Analyse moteur…' : p.hintOutput.detail}
              </p>
            )}
          </div>
        )}

      {p.waitingToContinue && (
        <div className={styles.actionBar}>
          <button type="button" className="primary small" onClick={p.onUndo}>
            <Icon name="undo" size={14} />Reprendre mon coup
          </button>
          <button type="button" className="small" onClick={p.onContinue}>
            <Icon name="play" size={14} />Continuer (le Coach joue)
          </button>
        </div>
      )}

      {!p.waitingToContinue && p.game.moves.length > 0 && !p.evaluating && !p.coachThinking && (
        <div className={styles.actionBar}>
          <button type="button" className="small" onClick={p.onUndo}>
            <Icon name="undo" size={14} />Reprendre mon dernier coup
          </button>
        </div>
      )}

      {fb ? (
        <div className={styles.sectionBox}>
          <div className={styles.headerRow}>
            <strong className="mono">
              {fb.moveNumber}{fb.side === 'w' ? '.' : '…'} {fb.playedSan}{fb.nag}
            </strong>
            <div className="row" style={{ gap: 6 }}>
              {p.canSaveFeedbackToSrs && p.onSaveFeedbackToSrs && (
                <button
                  type="button"
                  className="btn-compact"
                  disabled={p.feedbackSavedToSrs}
                  onClick={p.onSaveFeedbackToSrs}
                  title="Ajouter cette erreur à vos Flashcards de répétition espacée (SRS)"
                >
                  <Icon name={p.feedbackSavedToSrs ? 'check' : 'plus'} size={12} />
                  {p.feedbackSavedToSrs ? 'En SRS' : 'Flashcard SRS'}
                </button>
              )}
              <span className={badgeClassForVerdict(fb.verdict)}>{fb.verdictLabel}</span>
            </div>
          </div>

          {fb.coachPersonaName && (
            <div className="row" style={{ gap: 6 }}>
              {fb.coachPortraitUrl && (
                <img
                  src={fb.coachPortraitUrl}
                  alt=""
                  width={18}
                  height={18}
                  style={{ borderRadius: '50%', objectFit: 'cover', objectPosition: 'center top' }}
                />
              )}
              <span className="small muted">Avis de {fb.coachPersonaName}</span>
            </div>
          )}

          <p className={styles.prose}>{fb.summary}</p>

          {p.aiAvailable && p.onAskAiCoach && (
            <>
              <label className="check small" style={{ margin: '2px 0' }}>
                <input
                  type="checkbox"
                  checked={autoAiExplain}
                  onChange={(e) => setAutoAiExplain(e.target.checked)}
                />
                <span>Expliquer automatiquement en arrière-plan (Prof IA)</span>
              </label>
              <AiTutorCard
                available={p.aiAvailable}
                contextKey={`coach-${fb.ply}-${fb.fenAfter}-${p.coachPersonaId ?? 'neutral'}`}
                title={activePersona ? `L’analyse de ${activePersona.name} (IA)` : 'Explication du Prof IA'}
                buttonLabel={activePersona ? `Demander à ${activePersona.shortName} (IA)` : 'Expliquer ce coup (IA)'}
                compact
                autoTrigger={autoAiExplain}
                onAsk={p.onAskAiCoach}
                voiceAvailable={p.aiVoiceAvailable}
                autoSpeak={p.aiAutoSpeak}
                speaking={p.aiSpeaking}
                onSpeak={p.onSpeakAi}
                onStopSpeaking={p.onStopAiSpeaking}
                buildRequest={() => ({
                  kind: 'explain-move',
                  context: {
                    fen: fb.fenAfter,
                    fenBefore: fb.fenBefore,
                    playerColor: p.playerColor,
                    moveNumber: fb.moveNumber,
                    playedSan: fb.playedSan,
                    bestSan: fb.alternatives[0]?.san,
                    classification: fb.verdictLabel,
                    evalAfterText: fb.evalAfterText,
                    cpLoss: fb.cpLoss,
                    winLoss: fb.winLoss,
                    openingName: fb.openingName ?? p.currentOpening?.name,
                    openingEco: fb.openingEco ?? p.currentOpening?.eco,
                    coachPersonaId: p.coachPersonaId,
                    ...(fb.gmStyleChoice
                      ? {
                          gmStyleMove: {
                            san: fb.gmStyleChoice.san,
                            pvSan: fb.gmStyleChoice.pvSan.slice(0, 6),
                            matchesPlayed: fb.gmStyleChoice.matchesPlayed,
                            differsFromStockfish: fb.gmStyleChoice.differsFromObjective,
                          },
                        }
                      : {}),
                    alternatives: fb.alternatives.slice(0, 3).map((a) => ({
                      san: a.san,
                      evalText: a.scoreText,
                      pvSan: a.pvSan.slice(0, 6),
                    })),
                    dangers: fb.risks.slice(0, 4).map((r) => `${r.title} : ${r.detail}`),
                  },
                })}
              />
            </>
          )}

          <div className={styles.metricGrid}>
            <div className={styles.metricCell}>
              <span className={styles.metricLabel}>Éval après</span>
              <span className={styles.metricValue}>{fb.evalAfterText}</span>
            </div>
            <div className={styles.metricCell}>
              <span className={styles.metricLabel}>Perte (cp)</span>
              <span className={styles.metricValue}>{fb.cpLoss > 0 ? `−${fb.cpLoss}` : '0'}</span>
            </div>
            <div className={styles.metricCell}>
              <span className={styles.metricLabel}>Perte Win%</span>
              <span className={styles.metricValue}>{fb.winLoss > 0 ? `−${fb.winLoss}%` : '0%'}</span>
            </div>
          </div>

          {fb.gmStyleChoice && (fb.gmStyleChoice.differsFromObjective || fb.gmStyleChoice.matchesPlayed) && (
            <>
              <div className={styles.divider} />
              <div className={styles.headerRow}>
                <strong className="small row" style={{ gap: 6, color: 'var(--accent-hi)' }}>
                  <Icon name="eye" size={14} />
                  <span>L’œil de {fb.gmStyleChoice.personaName}</span>
                </strong>
                <span className={`${styles.badge} mono`}>{fb.gmStyleChoice.san}</span>
              </div>
              <p className="small muted" style={{ margin: 0 }}>{fb.gmStyleChoice.commentary}</p>
              {fb.gmStyleChoice.pvUci.length > 0 && (
                <PvLinePlayer
                  lineId={`coach-gm-style-${fb.ply}-${fb.gmStyleChoice.personaId}`}
                  title={`Style ${fb.gmStyleChoice.personaName} : ${fb.gmStyleChoice.san}`}
                  kind="alt"
                  basePly={fb.ply - 1}
                  baseFen={fb.fenBefore}
                  pvUci={fb.gmStyleChoice.pvUci}
                  activePreview={p.activePreview}
                  onOpenPreview={p.onOpenPreview}
                  onGotoStep={p.onGotoPreviewStep}
                  onToggleAutoPlay={p.onTogglePreviewAutoPlay}
                  onClosePreview={p.onClosePreview}
                />
              )}
            </>
          )}

          {fb.risks.length > 0 && (
            <>
              <div className={styles.divider} />
              <strong className="small" style={{ color: 'var(--err)' }}>
                Risques & Punitions de votre coup
              </strong>
              {fb.risks.map((risk) => (
                <div key={risk.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div className={styles.headerRow}>
                    <span className="small" style={{ fontWeight: 600 }}>{risk.title}</span>
                    <span className={`${styles.badge} ${risk.severity === 'medium' ? styles.badgeWarn : styles.badgeErr}`}>
                      {risk.severity === 'critical' ? 'Critique' : risk.severity === 'high' ? 'Élevé' : 'Risque'}
                    </span>
                  </div>
                  <p className="small muted">{risk.detail}</p>
                  {risk.pvUci && risk.pvUci.length > 0 && (
                    <PvLinePlayer
                      lineId={`coach-risk-${fb.ply}-${risk.id}`}
                      title={`Punition : ${risk.title}`}
                      kind="danger"
                      basePly={fb.ply}
                      baseFen={fb.fenAfter}
                      pvUci={risk.pvUci}
                      activePreview={p.activePreview}
                      onOpenPreview={p.onOpenPreview}
                      onGotoStep={p.onGotoPreviewStep}
                      onToggleAutoPlay={p.onTogglePreviewAutoPlay}
                      onClosePreview={p.onClosePreview}
                    />
                  )}
                </div>
              ))}
            </>
          )}

          {fb.alternatives.length > 0 && (
            <>
              <div className={styles.divider} />
              <strong className="small" style={{ color: 'var(--ok)' }}>
                Meilleurs choix possibles (cliquez pour voir ce que ça fait)
              </strong>
              {fb.alternatives.map((alt) => (
                <div key={`${fb.ply}-alt-${alt.rank}`} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div className={styles.headerRow}>
                    <span className="small">
                      <strong className="mono">#{alt.rank} {alt.san}</strong>
                      {alt.isPlayed && <span className="muted"> (votre coup)</span>}
                    </span>
                    <span className={styles.badge}>{alt.scoreText}</span>
                  </div>
                  <PvLinePlayer
                    lineId={`coach-alt-${fb.ply}-${alt.rank}`}
                    title={`Choix #${alt.rank} : ${alt.san}`}
                    kind={alt.rank === 1 ? 'best' : 'alt'}
                    basePly={fb.ply - 1}
                    baseFen={fb.fenBefore}
                    pvUci={alt.pvUci}
                    scoreLabel={alt.scoreText}
                    activePreview={p.activePreview}
                    onOpenPreview={p.onOpenPreview}
                    onGotoStep={p.onGotoPreviewStep}
                    onToggleAutoPlay={p.onTogglePreviewAutoPlay}
                    onClosePreview={p.onClosePreview}
                  />
                </div>
              ))}
            </>
          )}
        </div>
      ) : (
        <div className={styles.sectionBox}>
          <p className={styles.prose}>
            Jouez votre premier coup sur l’échiquier : dès l’ouverture, le Coach évalue chaque coup, vous montre jusqu’à 3 meilleures options animées sur le plateau et vous signale les risques concrets de vos coups moyens ou mauvais.
          </p>
        </div>
      )}

      {p.feedbacks.length > 1 && (
        <div>
          <span className="small muted">Historique de vos coups évalués :</span>
          <div className={styles.pillRow} style={{ marginTop: 6 }}>
            {p.feedbacks.map((item) => {
              const isSel = fb?.ply === item.ply;
              return (
                <button
                  key={item.ply}
                  type="button"
                  className={`small ${isSel ? 'on' : ''}`}
                  onClick={() => p.onSelectFeedbackPly(item.ply)}
                >
                  <span className="mono">
                    {item.moveNumber}{item.side === 'w' ? '.' : '…'}{item.playedSan}{item.nag}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
