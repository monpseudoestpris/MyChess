import { useEffect, useRef, useState } from 'react';
import type { AiCoachRequest, AiCoachResponse } from '@rcg/shared';
import type { AiSpeakingState } from '../../state/useAiCoach';
import styles from './AiTutorCard.module.css';

interface Props {
  /** Si false (hors ligne / non configuré / Compétition), le composant ne rend rien. */
  available: boolean;
  /** Clé qui réinitialise la réponse quand la position/le coup change. */
  contextKey: string;
  title?: string;
  buttonLabel?: string;
  compact?: boolean;
  buildRequest: () => AiCoachRequest;
  onAsk: (req: AiCoachRequest, signal?: AbortSignal) => Promise<AiCoachResponse>;
  /** Si true, lance automatiquement la requête en arrière-plan dès que contextKey change. */
  autoTrigger?: boolean;
  voiceAvailable?: boolean;
  autoSpeak?: boolean;
  speaking?: AiSpeakingState;
  onSpeak?: (text: string, sourceId: string) => void | Promise<void>;
  onStopSpeaking?: () => void;
}

/** Découpe une réponse texte pure (sans HTML) en paragraphes et listes simples. */
export function AiPlainText({ text }: { text: string }) {
  const lines = text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const blocks: Array<{ kind: 'p'; text: string } | { kind: 'ul'; items: string[] }> = [];
  for (const line of lines) {
    const bulletMatch = /^[-*•]\s+(.+)$/.exec(line);
    if (bulletMatch && bulletMatch[1]) {
      const prev = blocks[blocks.length - 1];
      if (prev && prev.kind === 'ul') {
        prev.items.push(bulletMatch[1]);
      } else {
        blocks.push({ kind: 'ul', items: [bulletMatch[1]] });
      }
    } else {
      blocks.push({ kind: 'p', text: line });
    }
  }

  return (
    <div className={styles.body}>
      {blocks.map((b, idx) =>
        b.kind === 'ul' ? (
          <ul key={`ul-${idx}`} className={styles.bulletList}>
            {b.items.map((item, j) => (
              <li key={`li-${idx}-${j}`}>{item}</li>
            ))}
          </ul>
        ) : (
          <p key={`p-${idx}`} className={styles.paragraph}>
            {b.text}
          </p>
        ),
      )}
    </div>
  );
}

export function AiTutorCard({
  available,
  contextKey,
  title = 'Prof IA',
  buttonLabel = 'Expliquer avec le Prof IA',
  compact = false,
  buildRequest,
  onAsk,
  autoTrigger = false,
  voiceAvailable = false,
  autoSpeak = false,
  speaking,
  onSpeak,
  onStopSpeaking,
}: Props) {
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [text, setText] = useState<string | null>(null);
  const [meta, setMeta] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const seqRef = useRef(0);
  const buildReqRef = useRef(buildRequest);
  const onAskRef = useRef(onAsk);
  const onSpeakRef = useRef(onSpeak);
  buildReqRef.current = buildRequest;
  onAskRef.current = onAsk;
  onSpeakRef.current = onSpeak;

  useEffect(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    const seq = ++seqRef.current;
    setText(null);
    setMeta(null);
    setError(null);

    if (!available || !autoTrigger) {
      setState('idle');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setState('loading');

    onAskRef
      .current(buildReqRef.current(), controller.signal)
      .then((res) => {
        if (seq !== seqRef.current) return;
        setText(res.text);
        setMeta(`${res.model} · ${(res.latencyMs / 1000).toFixed(1)} s`);
        setState('ready');
        if (voiceAvailable && autoSpeak && onSpeakRef.current) {
          void onSpeakRef.current(res.text, contextKey);
        }
      })
      .catch((err: unknown) => {
        if (seq !== seqRef.current) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Prof IA indisponible.');
        setState('error');
      });
  }, [contextKey, available, autoTrigger, voiceAvailable, autoSpeak]);

  useEffect(() => () => {
    abortRef.current?.abort();
  }, []);

  if (!available) return null;

  const trigger = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++seqRef.current;

    setState('loading');
    setError(null);

    try {
      const res = await onAsk(buildRequest(), controller.signal);
      if (seq !== seqRef.current) return;
      setText(res.text);
      setMeta(`${res.model} · ${(res.latencyMs / 1000).toFixed(1)} s`);
      setState('ready');
      if (voiceAvailable && autoSpeak && onSpeak) {
        void onSpeak(res.text, contextKey);
      }
    } catch (err) {
      if (seq !== seqRef.current) return;
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Prof IA indisponible.');
      setState('error');
    }
  };

  const isThisSpeaking =
    speaking?.sourceId === contextKey && (speaking.status === 'loading' || speaking.status === 'playing');

  return (
    <div className={`${styles.card} ${compact ? styles.compact : ''}`}>
      <div className={styles.header}>
        <span className={styles.titleRow}>✦ {title}</span>
        <div className={styles.actions}>
          {meta && state === 'ready' && <span className={styles.meta}>{meta}</span>}
          {voiceAvailable && state === 'ready' && text && onSpeak && (
            <button
              type="button"
              className="small"
              onClick={() => {
                if (isThisSpeaking) onStopSpeaking?.();
                else void onSpeak(text, contextKey);
              }}
              title={isThisSpeaking ? 'Arrêter la voix' : 'Écouter le Prof IA'}
            >
              {speaking?.sourceId === contextKey && speaking.status === 'loading'
                ? '🔊 …'
                : isThisSpeaking
                  ? '⏹ Stop'
                  : '🔊 Écouter'}
            </button>
          )}
          <button
            type="button"
            className="small"
            onClick={() => void trigger()}
            disabled={state === 'loading'}
          >
            {state === 'loading'
              ? 'Réflexion…'
              : state === 'ready'
                ? 'Régénérer'
                : state === 'error'
                  ? 'Réessayer'
                  : buttonLabel}
          </button>
        </div>
      </div>

      {state === 'loading' && (
        <span className={styles.loading}>Le Prof IA analyse les faits Stockfish de la position…</span>
      )}

      {state === 'error' && error && (
        <p className={styles.error} role="alert">{error}</p>
      )}

      {state === 'ready' && text && <AiPlainText text={text} />}
      {speaking?.sourceId === contextKey && speaking.status === 'error' && speaking.error && (
        <p className={styles.error} role="alert">{speaking.error}</p>
      )}
    </div>
  );
}
