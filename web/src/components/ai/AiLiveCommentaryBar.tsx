import { getCoachPersonaProfile } from '@rcg/shared';
import type { AiSpeakingState, LiveCommentaryState } from '../../state/useAiCoach';
import { CoachPersonaPicker } from '../learn/CoachPersonaPicker';
import { AiPlainText } from './AiTutorCard';
import styles from './AiLiveCommentaryBar.module.css';

interface Props {
  available: boolean;
  voiceAvailable: boolean;
  autoSpeakEnabled: boolean;
  onToggleAutoSpeak: (enabled: boolean) => void;
  coachPersonaId: string | null;
  onCoachPersonaChange: (id: string | null) => void;
  commentary: LiveCommentaryState;
  speaking: AiSpeakingState;
  onSpeak: (text: string, sourceId: string) => void | Promise<void>;
  onStopSpeaking: () => void;
  onOpenChat: () => void;
  showCommentButton?: boolean;
  canRequestCommentary?: boolean;
  pausedForCommentary?: boolean;
  onRequestCommentary?: () => void;
  onCancelCommentary?: () => void;
  onCloseCommentary?: () => void;
  onResumeGame?: () => void;
}

export function AiLiveCommentaryBar({
  available,
  voiceAvailable,
  autoSpeakEnabled,
  onToggleAutoSpeak,
  coachPersonaId,
  onCoachPersonaChange,
  commentary,
  speaking,
  onSpeak,
  onStopSpeaking,
  onOpenChat,
  showCommentButton = true,
  canRequestCommentary = false,
  pausedForCommentary = false,
  onRequestCommentary,
  onCancelCommentary,
  onCloseCommentary,
  onResumeGame,
}: Props) {
  const activePersona = getCoachPersonaProfile(coachPersonaId);

  if (!available) return null;

  const isLoading = commentary.status === 'loading';
  const isTalking = speaking.status === 'loading' || speaking.status === 'playing';
  const showFloating =
    showCommentButton &&
    (isLoading ||
      Boolean(commentary.text) ||
      Boolean(commentary.error) ||
      (speaking.sourceId === 'live' && speaking.status === 'error'));

  return (
    <>
      <div className={styles.bar} aria-label="Contrôles Prof d'échecs IA">
        <span className={styles.brand}>{activePersona ? activePersona.shortName : '✦ Prof IA'}</span>
        <CoachPersonaPicker
          variant="compact"
          value={coachPersonaId}
          onChange={onCoachPersonaChange}
        />
        {showCommentButton && onRequestCommentary && (
          <button
            type="button"
            className="small primary"
            disabled={!canRequestCommentary || isLoading}
            onClick={onRequestCommentary}
            title="Met la partie en pause et demande une analyse du Prof IA depuis le début de la partie"
          >
            {isLoading ? 'Analyse…' : 'Commenter'}
          </button>
        )}
        {voiceAvailable && (
          <button
            type="button"
            className={`small ${autoSpeakEnabled ? 'primary' : ''}`}
            aria-pressed={autoSpeakEnabled}
            onClick={() => onToggleAutoSpeak(!autoSpeakEnabled)}
            title="Activer ou couper la voix parlée automatique du Prof IA"
          >
            {autoSpeakEnabled ? '🔊 Voix ON' : '🔇 Voix OFF'}
          </button>
        )}
        {isTalking && (
          <button
            type="button"
            className="small"
            onClick={onStopSpeaking}
            title="Interrompre la voix du Prof IA"
          >
            ⏹ Stop
          </button>
        )}
        <button
          type="button"
          className="small"
          onClick={onOpenChat}
          title="Ouvrir une discussion contextuelle avec le Prof IA sur la position actuelle"
        >
          Discuter
        </button>
      </div>

      {showFloating && (
        <aside
          className={styles.floatingToast}
          role="status"
          aria-live="polite"
          aria-label="Commentaire du Prof d'échecs IA"
        >
          <div className={styles.floatingHead}>
            {activePersona && (
              <img
                src={activePersona.portraitUrl}
                alt={activePersona.name}
                width={22}
                height={22}
                style={{ borderRadius: '50%', objectFit: 'cover', objectPosition: 'center top', flexShrink: 0 }}
              />
            )}
            <span className={styles.floatingTitle}>{activePersona ? activePersona.name : '✦ Prof IA'}</span>
            {commentary.moveSan && <span className={styles.moveTag}>{commentary.moveSan}</span>}
            {isLoading && (
              <span className={styles.muted}>Analyse…</span>
            )}
            {commentary.status === 'ready' && commentary.latencyMs != null && (
              <span className={styles.muted} title={commentary.model ?? undefined}>
                {(commentary.latencyMs / 1000).toFixed(1)} s
              </span>
            )}
            {voiceAvailable && commentary.text && (
              <button
                type="button"
                className="small"
                onClick={() => {
                  if (isTalking) onStopSpeaking();
                  else void onSpeak(commentary.text!, 'live');
                }}
                title={isTalking ? 'Arrêter la voix' : 'Écouter ce commentaire'}
              >
                {isTalking ? '⏹' : '🔊'}
              </button>
            )}
            <button
              type="button"
              className="small"
              onClick={() => {
                if (isLoading && onCancelCommentary) onCancelCommentary();
                else onCloseCommentary?.();
              }}
              aria-label="Fermer le commentaire"
              title={pausedForCommentary ? 'Fermer et reprendre la partie' : 'Fermer'}
            >
              ✕
            </button>
          </div>

          <div className={styles.floatingBody}>
            {commentary.text ? (
              <AiPlainText text={commentary.text} />
            ) : isLoading ? (
              <span className={styles.muted}>
                {pausedForCommentary
                  ? 'Partie en pause — Le Prof IA analyse la partie depuis le début…'
                  : 'Le Prof IA analyse la partie depuis le début…'}
              </span>
            ) : null}
            {commentary.status === 'error' && commentary.error && (
              <div className={styles.error} role="alert">{commentary.error}</div>
            )}
            {speaking.sourceId === 'live' && speaking.status === 'error' && speaking.error && (
              <div className={styles.error} role="alert">{speaking.error}</div>
            )}
          </div>

          {(isLoading || pausedForCommentary) && (
            <div className={styles.floatingFooter}>
              {isLoading && onCancelCommentary && (
                <button type="button" className="small" onClick={onCancelCommentary}>
                  Annuler
                </button>
              )}
              {!isLoading && pausedForCommentary && onResumeGame && (
                <button type="button" className="small primary" onClick={onResumeGame}>
                  ▶ Reprendre la partie
                </button>
              )}
            </div>
          )}
        </aside>
      )}
    </>
  );
}
