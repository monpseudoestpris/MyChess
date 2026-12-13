import { useEffect, useRef, useState } from 'react';
import { getCoachPersonaProfile, type AiChatMessage, type AiPositionContext } from '@rcg/shared';
import type { AiSpeakingState } from '../../state/useAiCoach';
import { CoachPersonaPicker } from '../learn/CoachPersonaPicker';
import { AiPlainText } from './AiTutorCard';
import styles from './AiChatDrawer.module.css';

interface Props {
  open: boolean;
  available: boolean;
  voiceAvailable?: boolean;
  autoSpeak?: boolean;
  speaking?: AiSpeakingState;
  onSpeak?: (text: string, sourceId: string) => void | Promise<void>;
  onStopSpeaking?: () => void;
  coachPersonaId?: string | null;
  onCoachPersonaChange?: (id: string | null) => void;
  model: string;
  context: AiPositionContext;
  onSend: (context: AiPositionContext, messages: AiChatMessage[], signal?: AbortSignal) => Promise<string>;
  onClose: () => void;
}

const QUICK_PROMPTS = [
  'Quel est le plan principal ici ?',
  'Quelles sont les menaces à surveiller ?',
  'Explique le dernier coup joué',
  'Quelles pièces sont mal placées ?',
];

export function AiChatDrawer({
  open,
  available,
  voiceAvailable = false,
  autoSpeak = false,
  speaking,
  onSpeak,
  onStopSpeaking,
  coachPersonaId = null,
  onCoachPersonaChange,
  model,
  context,
  onSend,
  onClose,
}: Props) {
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const activePersona = getCoachPersonaProfile(coachPersonaId);

  const listRef = useRef<HTMLDivElement | null>(null);
  const pinnedBottomRef = useRef(true);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setError(null);
  }, [context.fen]);

  useEffect(() => () => {
    abortRef.current?.abort();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    const el = listRef.current;
    if (!el || !pinnedBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, busy]);

  if (!open || !available) return null;

  const handleScroll = () => {
    const el = listRef.current;
    if (!el) return;
    pinnedBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 32;
  };

  const submitQuestion = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || busy) return;

    const nextMessages: AiChatMessage[] = [...messages.slice(-10), { role: 'user', text: trimmed }];
    setMessages(nextMessages);
    setInput('');
    setBusy(true);
    setError(null);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const reply = await onSend(context, nextMessages, controller.signal);
      const replyIndex = nextMessages.length;
      setMessages((prev) => [...prev, { role: 'assistant', text: reply }]);
      if (voiceAvailable && autoSpeak && onSpeak) {
        void onSpeak(reply, `chat-${replyIndex}`);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Erreur lors de la réponse du Prof IA.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.backdrop} onClick={onClose}>
      <aside
        className={styles.drawer}
        role="dialog"
        aria-label="Discussion avec le Prof d'échecs IA"
        onClick={(e) => e.stopPropagation()}
      >
        <header className={styles.head}>
          <div className={styles.titleWrap}>
            <h3 className={styles.title}>{activePersona ? activePersona.name : "✦ Prof d'échecs IA"}</h3>
            <span className={styles.subtitle}>
              {context.openingName
                ? `${context.openingName} · ${model}`
                : `Position actuelle · ${model}`}
            </span>
          </div>
          <div className="row" style={{ gap: 6 }}>
            {onCoachPersonaChange && (
              <CoachPersonaPicker
                variant="compact"
                value={coachPersonaId}
                onChange={onCoachPersonaChange}
              />
            )}
            {messages.length > 0 && (
              <button
                type="button"
                className="small"
                onClick={() => {
                  abortRef.current?.abort();
                  setMessages([]);
                  setError(null);
                  setBusy(false);
                }}
              >
                Effacer
              </button>
            )}
            <button type="button" className="small" onClick={onClose} aria-label="Fermer">
              ✕
            </button>
          </div>
        </header>

        <div className={styles.quickRow}>
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              className={styles.quickBtn}
              disabled={busy}
              onClick={() => void submitQuestion(q)}
            >
              {q}
            </button>
          ))}
        </div>

        <div ref={listRef} className={styles.messages} onScroll={handleScroll}>
          {messages.length === 0 ? (
            <div className={styles.empty}>
              Pose une question sur la position actuelle sur l'échiquier.
              <br />
              Le Prof IA s'appuie sur la FEN, les derniers coups et les analyses locales disponibles.
            </div>
          ) : (
            messages.map((m, idx) => {
              const sid = `chat-${idx}`;
              const isPlaying =
                speaking?.sourceId === sid && (speaking.status === 'loading' || speaking.status === 'playing');
              return (
                <div
                  key={`${m.role}-${idx}`}
                  className={`${styles.bubble} ${m.role === 'user' ? styles.userBubble : styles.aiBubble}`}
                >
                  {m.role === 'assistant' ? (
                    <>
                      <AiPlainText text={m.text} />
                      {voiceAvailable && onSpeak && (
                        <div style={{ marginTop: 6, display: 'flex', justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className="small"
                            onClick={() => {
                              if (isPlaying) onStopSpeaking?.();
                              else void onSpeak(m.text, sid);
                            }}
                          >
                            {isPlaying ? '⏹ Stop' : '🔊 Écouter'}
                          </button>
                        </div>
                      )}
                    </>
                  ) : (
                    m.text
                  )}
                </div>
              );
            })
          )}
          {busy && (
            <div className={`${styles.bubble} ${styles.aiBubble}`}>
              <span className="muted small">Le Prof IA réfléchit…</span>
            </div>
          )}
          {error && <p className={styles.error} role="alert">{error}</p>}
        </div>

        <form
          className={styles.form}
          onSubmit={(e) => {
            e.preventDefault();
            void submitQuestion(input);
          }}
        >
          <input
            className={styles.input}
            type="text"
            value={input}
            maxLength={1000}
            disabled={busy}
            placeholder="Pose ta question au Prof IA…"
            onChange={(e) => setInput(e.target.value)}
          />
          <button type="submit" className="primary" disabled={busy || !input.trim()}>
            Envoyer
          </button>
        </form>
      </aside>
    </div>
  );
}
