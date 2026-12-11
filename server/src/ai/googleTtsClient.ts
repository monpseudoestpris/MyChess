import { GoogleAuth } from 'google-auth-library';
import type { AiSpeakResponse } from '@rcg/shared';
import type { ResolvedAiConfig } from './aiConfigStore';
import { AiServiceError, classifyVertexError } from './vertexClient';

const TTS_ENDPOINT = 'https://texttospeech.googleapis.com/v1/text:synthesize';
const MAX_TTS_CHARS = 1200;
const TTS_TIMEOUT_MS = 15_000;

export interface GoogleTtsSynthesizer {
  synthesize(cfg: ResolvedAiConfig, text: string): Promise<AiSpeakResponse>;
}

/** Nettoie une réponse pédagogique avant synthèse vocale (retire puces/symboles superflus). */
export function prepareTextForSpeech(raw: string): string {
  const cleaned = raw
    .replace(/[✦•*`_#<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length <= MAX_TTS_CHARS) return cleaned;
  const slice = cleaned.slice(0, MAX_TTS_CHARS);
  const lastPeriod = Math.max(slice.lastIndexOf('.'), slice.lastIndexOf('!'), slice.lastIndexOf('?'));
  return lastPeriod > 200 ? slice.slice(0, lastPeriod + 1).trim() : `${slice.trim()}…`;
}

export type TtsFetchLike = (url: string, init: RequestInit) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
  text(): Promise<string>;
}>;

export type AdcTokenProvider = () => Promise<string>;

function createDefaultTokenProvider(): AdcTokenProvider {
  const auth = new GoogleAuth({
    scopes: ['https://www.googleapis.com/auth/cloud-platform'],
  });
  return async () => {
    const client = await auth.getClient();
    const tokenRes = await client.getAccessToken();
    const token = typeof tokenRes === 'string' ? tokenRes : tokenRes?.token;
    if (!token) {
      throw new AiServiceError(
        'auth',
        'Impossible d’obtenir un jeton ADC Google Cloud pour la synthèse vocale.',
        502,
      );
    }
    return token;
  };
}

export class GoogleTtsClient implements GoogleTtsSynthesizer {
  constructor(
    private readonly fetchImpl: TtsFetchLike = (url, init) => fetch(url, init),
    private readonly getAdcToken: AdcTokenProvider = createDefaultTokenProvider(),
  ) {}

  async synthesize(cfg: ResolvedAiConfig, rawText: string): Promise<AiSpeakResponse> {
    if (!cfg.configured) {
      throw new AiServiceError('unconfigured', 'Prof IA non configuré.', 503);
    }
    if (!cfg.enabled || !cfg.voiceEnabled) {
      throw new AiServiceError('disabled', 'La voix du Prof IA est désactivée.', 503);
    }

    const text = prepareTextForSpeech(rawText);
    if (!text) {
      throw new AiServiceError('invalid', 'Texte vide à vocaliser.', 400);
    }

    const headers: Record<string, string> = {
      'content-type': 'application/json',
    };

    if (cfg.effectiveAuth === 'api-key' && cfg.apiKey) {
      headers['x-goog-api-key'] = cfg.apiKey;
    } else if (cfg.effectiveAuth === 'adc' && cfg.project) {
      const token = await this.getAdcToken();
      headers.authorization = `Bearer ${token}`;
      headers['x-goog-user-project'] = cfg.project;
    } else {
      throw new AiServiceError('unconfigured', 'Aucune authentification Google Cloud configurée.', 503);
    }

    const isChirp = cfg.voiceName.includes('Chirp3-HD');
    const audioConfig: Record<string, unknown> = {
      audioEncoding: 'MP3',
    };
    // Les voix Studio/Neural2 acceptent speakingRate & pitch pour un timbre encore plus posé ;
    // Chirp 3 HD gère sa prosodie nativement (pitch rejeté par l'API sur Chirp3-HD).
    if (!isChirp) {
      audioConfig.speakingRate = 0.96;
      audioConfig.pitch = -1.5;
    }

    const languageCode = cfg.voiceName.slice(0, 5) || 'fr-FR';
    const body = JSON.stringify({
      input: { text },
      voice: {
        languageCode,
        name: cfg.voiceName,
      },
      audioConfig,
    });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TTS_TIMEOUT_MS);
    const started = Date.now();

    try {
      const res = await this.fetchImpl(TTS_ENDPOINT, {
        method: 'POST',
        headers,
        body,
        signal: controller.signal,
      });

      if (!res.ok) {
        const detail = await res.text().catch(() => '');
        const lower = detail.toLowerCase();
        if (res.status === 403 && lower.includes('texttospeech.googleapis.com')) {
          throw new AiServiceError(
            'auth',
            'Active l’API Cloud Text-to-Speech (texttospeech.googleapis.com) dans ta console Google Cloud.',
            502,
          );
        }
        throw classifyVertexError({ status: res.status, message: detail || `HTTP ${res.status}` });
      }

      const data = (await res.json()) as { audioContent?: unknown };
      if (typeof data.audioContent !== 'string' || data.audioContent.length === 0) {
        throw new AiServiceError('offline', 'Réponse audio vide depuis Google Text-to-Speech.', 502);
      }

      return {
        audioBase64: data.audioContent,
        mimeType: 'audio/mpeg',
        voice: cfg.voiceName,
        latencyMs: Date.now() - started,
      };
    } catch (err) {
      if (controller.signal.aborted) {
        throw new AiServiceError('timeout', 'Délai dépassé lors de la synthèse vocale Google.', 504);
      }
      throw classifyVertexError(err);
    } finally {
      clearTimeout(timer);
    }
  }
}
