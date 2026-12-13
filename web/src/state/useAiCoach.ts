import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_AI_LOCATION,
  DEFAULT_AI_MODEL,
  DEFAULT_AI_VOICE,
  getCoachPersonaProfile,
  isValidCoachPersonaId,
  type AiChatMessage,
  type AiCoachRequest,
  type AiCoachResponse,
  type AiConfigPatch,
  type AiPositionContext,
  type AiStatusResponse,
  type AiTestResponse,
  type CoachPersonaProfile,
} from '@rcg/shared';
import { api } from '../services/apiClient';

const AUTO_SPEAK_PREF_KEY = 'mychess.aiAutoSpeak.v1';
const COACH_PERSONA_PREF_KEY = 'mychess.coachPersona.v1';

export const DEFAULT_AI_STATUS: AiStatusResponse = {
  configured: false,
  enabled: true,
  available: false,
  authMode: 'auto',
  effectiveAuth: 'none',
  project: null,
  location: DEFAULT_AI_LOCATION,
  model: DEFAULT_AI_MODEL,
  voiceEnabled: true,
  voiceName: DEFAULT_AI_VOICE,
  hasApiKey: false,
  fromRuntimeVars: {
    project: false,
    location: false,
    model: false,
    apiKey: false,
  },
  lastErrorCode: null,
};

export function loadAutoSpeakPref(): boolean {
  try {
    return window.localStorage.getItem(AUTO_SPEAK_PREF_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveAutoSpeakPref(enabled: boolean): void {
  try {
    window.localStorage.setItem(AUTO_SPEAK_PREF_KEY, enabled ? '1' : '0');
  } catch {
    /* sandbox / CSP */
  }
}

export function loadCoachPersonaPref(): string | null {
  try {
    const raw = window.localStorage.getItem(COACH_PERSONA_PREF_KEY);
    return isValidCoachPersonaId(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function saveCoachPersonaPref(personaId: string | null): void {
  try {
    if (personaId && isValidCoachPersonaId(personaId)) {
      window.localStorage.setItem(COACH_PERSONA_PREF_KEY, personaId);
    } else {
      window.localStorage.removeItem(COACH_PERSONA_PREF_KEY);
    }
  } catch {
    /* sandbox / CSP */
  }
}

export interface LiveCommentaryState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  text: string | null;
  moveSan: string | null;
  error: string | null;
  model?: string | null;
  latencyMs?: number | null;
}

export interface AiSpeakingState {
  status: 'idle' | 'loading' | 'playing' | 'error';
  sourceId: string | null;
  error: string | null;
}

export interface UseAiCoachApi {
  status: AiStatusResponse;
  statusLoaded: boolean;
  /** Vrai si Vertex est configuré et activé. */
  isAvailable: boolean;
  /** Vrai si la synthèse vocale Google TTS est disponible et activée. */
  voiceAvailable: boolean;
  autoSpeakEnabled: boolean;
  setAutoSpeakEnabled: (enabled: boolean) => void;
  coachPersonaId: string | null;
  coachPersona: CoachPersonaProfile | null;
  setCoachPersonaId: (personaId: string | null) => void;
  liveCommentary: LiveCommentaryState;
  clearLiveCommentary: () => void;
  requestLiveCommentary: (context: AiPositionContext) => void;
  speaking: AiSpeakingState;
  speakText: (text: string, sourceId: string) => Promise<void>;
  stopSpeaking: () => void;
  refreshStatus: () => Promise<AiStatusResponse>;
  saveConfig: (patch: AiConfigPatch) => Promise<AiStatusResponse>;
  testConnection: () => Promise<AiTestResponse>;
  askCoach: (request: AiCoachRequest, signal?: AbortSignal) => Promise<AiCoachResponse>;
  sendChat: (context: AiPositionContext, messages: AiChatMessage[], signal?: AbortSignal) => Promise<string>;
}

export function useAiCoach(): UseAiCoachApi {
  const [status, setStatus] = useState<AiStatusResponse>(DEFAULT_AI_STATUS);
  const [statusLoaded, setStatusLoaded] = useState(false);
  const [autoSpeakEnabled, setAutoSpeakEnabledState] = useState<boolean>(loadAutoSpeakPref);
  const [coachPersonaId, setCoachPersonaIdState] = useState<string | null>(loadCoachPersonaPref);
  const coachPersonaIdRef = useRef<string | null>(coachPersonaId);
  coachPersonaIdRef.current = coachPersonaId;
  const coachPersona = getCoachPersonaProfile(coachPersonaId);
  const [liveCommentary, setLiveCommentary] = useState<LiveCommentaryState>({
    status: 'idle',
    text: null,
    moveSan: null,
    error: null,
    model: null,
    latencyMs: null,
  });
  const [speaking, setSpeaking] = useState<AiSpeakingState>({
    status: 'idle',
    sourceId: null,
    error: null,
  });

  const liveAbortRef = useRef<AbortController | null>(null);
  const liveSeqRef = useRef(0);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const ttsSeqRef = useRef(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const autoSpeakEnabledRef = useRef(autoSpeakEnabled);
  autoSpeakEnabledRef.current = autoSpeakEnabled;
  const voiceEnabledRef = useRef(status.voiceEnabled);
  voiceEnabledRef.current = status.voiceEnabled;
  const speakTextRef = useRef<(text: string, sourceId: string) => Promise<void>>(async () => {});

  const stopSpeaking = useCallback(() => {
    ttsAbortRef.current?.abort();
    ttsAbortRef.current = null;
    ttsSeqRef.current += 1;
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        audioRef.current.src = '';
      } catch {
        /* ignore */
      }
      audioRef.current = null;
    }
    setSpeaking({ status: 'idle', sourceId: null, error: null });
  }, []);

  const refreshStatus = useCallback(async (): Promise<AiStatusResponse> => {
    try {
      const next = await api.getAiStatus();
      setStatus(next);
      setStatusLoaded(true);
      return next;
    } catch {
      setStatus(DEFAULT_AI_STATUS);
      setStatusLoaded(true);
      return DEFAULT_AI_STATUS;
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  useEffect(() => () => {
    liveAbortRef.current?.abort();
    ttsAbortRef.current?.abort();
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        audioRef.current.src = '';
      } catch {
        /* ignore */
      }
      audioRef.current = null;
    }
  }, []);

  const speakText = useCallback(
    async (text: string, sourceId: string): Promise<void> => {
      if (!status.available || !status.voiceEnabled) return;
      const trimmed = text.trim();
      if (!trimmed) return;

      stopSpeaking();
      const controller = new AbortController();
      ttsAbortRef.current = controller;
      const seq = ++ttsSeqRef.current;

      setSpeaking({ status: 'loading', sourceId, error: null });

      try {
        const res = await api.speakAiText({ text: trimmed }, controller.signal);
        if (seq !== ttsSeqRef.current) return;

        const audio = new Audio(`data:${res.mimeType};base64,${res.audioBase64}`);
        audioRef.current = audio;

        audio.onended = () => {
          if (seq !== ttsSeqRef.current) return;
          audioRef.current = null;
          setSpeaking({ status: 'idle', sourceId: null, error: null });
        };
        audio.onerror = () => {
          if (seq !== ttsSeqRef.current) return;
          audioRef.current = null;
          setSpeaking({ status: 'error', sourceId, error: 'Lecture audio impossible dans le navigateur.' });
        };

        setSpeaking({ status: 'playing', sourceId, error: null });
        await audio.play();
      } catch (err) {
        if (seq !== ttsSeqRef.current) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        const message = err instanceof Error ? err.message : 'Synthèse vocale indisponible.';
        setSpeaking({ status: 'error', sourceId, error: message });
      }
    },
    [status.available, status.voiceEnabled, stopSpeaking],
  );
  speakTextRef.current = speakText;

  const setAutoSpeakEnabled = useCallback(
    (enabled: boolean) => {
      setAutoSpeakEnabledState(enabled);
      saveAutoSpeakPref(enabled);
      if (!enabled) {
        stopSpeaking();
      }
    },
    [stopSpeaking],
  );

  const clearLiveCommentary = useCallback(() => {
    liveAbortRef.current?.abort();
    liveAbortRef.current = null;
    liveSeqRef.current += 1;
    stopSpeaking();
    setLiveCommentary({ status: 'idle', text: null, moveSan: null, error: null, model: null, latencyMs: null });
  }, [stopSpeaking]);

  const setCoachPersonaId = useCallback(
    (nextId: string | null) => {
      const normalized = isValidCoachPersonaId(nextId) ? nextId : null;
      setCoachPersonaIdState(normalized);
      coachPersonaIdRef.current = normalized;
      saveCoachPersonaPref(normalized);
      clearLiveCommentary();
    },
    [clearLiveCommentary],
  );

  const saveConfig = useCallback(async (patch: AiConfigPatch): Promise<AiStatusResponse> => {
    const next = await api.updateAiConfig(patch);
    setStatus(next);
    return next;
  }, []);

  const testConnection = useCallback(async (): Promise<AiTestResponse> => {
    const res = await api.testAiConnection();
    await refreshStatus();
    return res;
  }, [refreshStatus]);

  const askCoach = useCallback(
    async (request: AiCoachRequest, signal?: AbortSignal): Promise<AiCoachResponse> => {
      const activePersonaId = request.context.coachPersonaId !== undefined
        ? request.context.coachPersonaId
        : coachPersonaIdRef.current;
      const enrichedRequest: AiCoachRequest = request.kind === 'review-summary'
        ? { kind: 'review-summary', context: { ...request.context, coachPersonaId: activePersonaId } }
        : { kind: request.kind, context: { ...request.context, coachPersonaId: activePersonaId } };
      try {
        return await api.askAiCoach(enrichedRequest, signal);
      } catch (err) {
        if (!(err instanceof DOMException && err.name === 'AbortError')) {
          void refreshStatus();
        }
        throw err;
      }
    },
    [refreshStatus],
  );

  const sendChat = useCallback(
    async (context: AiPositionContext, messages: AiChatMessage[], signal?: AbortSignal): Promise<string> => {
      const activePersonaId = context.coachPersonaId !== undefined
        ? context.coachPersonaId
        : coachPersonaIdRef.current;
      try {
        const res = await api.chatAiCoach(
          { context: { ...context, coachPersonaId: activePersonaId }, messages },
          signal,
        );
        return res.reply;
      } catch (err) {
        if (!(err instanceof DOMException && err.name === 'AbortError')) {
          void refreshStatus();
        }
        throw err;
      }
    },
    [refreshStatus],
  );

  const requestLiveCommentary = useCallback(
    (context: AiPositionContext) => {
      if (!status.available) return;
      liveAbortRef.current?.abort();
      const seq = ++liveSeqRef.current;
      const activePersonaId = context.coachPersonaId !== undefined
        ? context.coachPersonaId
        : coachPersonaIdRef.current;
      const enrichedContext: AiPositionContext = { ...context, coachPersonaId: activePersonaId };

      setLiveCommentary({
        status: 'loading',
        text: null,
        moveSan: enrichedContext.playedSan ?? null,
        error: null,
        model: null,
        latencyMs: null,
      });

      const controller = new AbortController();
      liveAbortRef.current = controller;

      api
        .askAiCoach({ kind: 'live-commentary', context: enrichedContext }, controller.signal)
        .then((res) => {
          if (seq !== liveSeqRef.current) return;
          setLiveCommentary({
            status: 'ready',
            text: res.text,
            moveSan: enrichedContext.playedSan ?? null,
            error: null,
            model: res.model,
            latencyMs: res.latencyMs,
          });
          if (voiceEnabledRef.current && autoSpeakEnabledRef.current) {
            void speakTextRef.current(res.text, 'live');
          }
        })
        .catch((err: unknown) => {
          if (seq !== liveSeqRef.current) return;
          if (err instanceof DOMException && err.name === 'AbortError') return;
          const message = err instanceof Error ? err.message : 'Prof IA indisponible.';
          setLiveCommentary({
            status: 'error',
            text: null,
            moveSan: enrichedContext.playedSan ?? null,
            error: message,
            model: null,
            latencyMs: null,
          });
          void refreshStatus();
        });
    },
    [status.available, refreshStatus],
  );

  return {
    status,
    statusLoaded,
    isAvailable: status.available,
    voiceAvailable: status.available && status.voiceEnabled,
    autoSpeakEnabled,
    setAutoSpeakEnabled,
    coachPersonaId,
    coachPersona,
    setCoachPersonaId,
    liveCommentary,
    clearLiveCommentary,
    requestLiveCommentary,
    speaking,
    speakText,
    stopSpeaking,
    refreshStatus,
    saveConfig,
    testConnection,
    askCoach,
    sendChat,
  };
}
