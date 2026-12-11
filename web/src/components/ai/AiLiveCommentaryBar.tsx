import { useEffect, useState } from 'react';
import type { AiSpeakingState, LiveCommentaryState } from '../../state/useAiCoach';
import styles from './AiLiveCommentaryBar.module.css';

interface Props {
  available: boolean;
  voiceAvailable: boolean;
  liveEnabled: boolean;
  onToggleLive: (enabled: boolean) => void;
  autoSpeakEnabled: boolean;
  onToggleAutoSpeak: (enabled: boolean) => void;
  commentary: LiveCommentaryState;
  speaking: AiSpeakingState;
  onSpeak: (text: string, sourceId: string) => void | Promise<void>;
  onStopSpeaking: () => void;
  onOpenChat: () => void;
  showLiveToggle?: boolean;
}

export function AiLiveCommentaryBar({
  available,
  voiceAvailable,
  liveEnabled,
  onToggleLive,
  autoSpeakEnabled,
  onToggleAutoSpeak,
  commentary,
  speaking,
  onSpeak,
  onStopSpeaking,
  onOpenChat,
  showLiveToggle = true,
}: Props) {
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);

  const currentKey = `${commentary.moveSan ?? ''}|${commentary.text ?? ''}|${commentary.error ?? ''}`;

  // Réaffiche la carte flottante automatiquement dès qu'un nouveau commentaire arrive.
  useEffect(() => {
    if (commentary.status === 'ready' || commentary.status === 'error') {
      setDismissedKey((prev) => (prev === currentKey ? prev : null));
    }
  }, [commentary.status, currentKey]);

  if (!available) return null;

  const isTalking = speaking.status === 'loading' || speaking.status === 'playing';
  const hasFloatingContent =
    showLiveToggle &&
    liveEnabled &&
    (commentary.status === 'loading' ||
      Boolean(commentary.text) ||
      Boolean(commentary.error) ||
      (speaking.sourceId === 'live' && speaking.status === 'error'));
  const showFloating = hasFloatingContent && dismissedKey !== currentKey;

  return (
    <>
      <div className={styles.bar} aria-label="Contrôles Prof d'échecs IA">
        <span className={styles.brand}>✦ Prof IA</span>
        {showLiveToggle && (
          <button
            type="button"
            className={`small ${liveEnabled ? 'primary' : ''}`}
            aria-pressed={liveEnabled}
            onClick={() => onToggleLive(!liveEnabled)}
            title="Activer ou couper les commentaires automatiques du Prof IA après chaque coup"
          >
            {liveEnabled ? 'Direct ON' : 'Direct OFF'}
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
            <span className={styles.floatingTitle}>✦ Prof IA</span>
            {commentary.moveSan && <span className={styles.moveTag}>{commentary.moveSan}</span>}
            {commentary.status === 'loading' && (
              <span className={styles.muted}>Analyse…</span>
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
              onClick={() => setDismissedKey(currentKey)}
              aria-label="Masquer le message"
              title="Masquer (réapparaîtra au prochain coup)"
            >
              ✕
            </button>
          </div>

          <div className={styles.floatingBody}>
            {commentary.text ? (
              <span className={styles.text}>{commentary.text}</span>
            ) : commentary.status === 'loading' ? (
              <span className={styles.muted}>Le Prof IA prépare son commentaire…</span>
            ) : null}
            {commentary.status === 'error' && commentary.error && (
              <div className={styles.error} role="alert">{commentary.error}</div>
            )}
            {speaking.sourceId === 'live' && speaking.status === 'error' && speaking.error && (
              <div className={styles.error} role="alert">{speaking.error}</div>
            )}
          </div>
        </aside>
      )}
    </>
  );
}
