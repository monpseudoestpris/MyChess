import { GoogleGenAI } from '@google/genai';
import type { AiErrorCode } from '@rcg/shared';
import type { ResolvedAiConfig } from './aiConfigStore';

export interface VertexGenerateTurn {
  role: 'user' | 'model';
  text: string;
}

export interface VertexGenerateRequest {
  systemInstruction: string;
  contents: VertexGenerateTurn[];
  maxOutputTokens: number;
  temperature?: number;
  timeoutMs?: number;
  thinkingLevel?: 'LOW' | 'MEDIUM';
  abortSignal?: AbortSignal;
}

export interface VertexGenerateResult {
  text: string;
  model: string;
  latencyMs: number;
}

export interface VertexTextGenerator {
  generate(cfg: ResolvedAiConfig, req: VertexGenerateRequest): Promise<VertexGenerateResult>;
}

export class AiServiceError extends Error {
  constructor(
    public readonly code: AiErrorCode,
    message: string,
    public readonly httpStatus: number,
  ) {
    super(message);
    this.name = 'AiServiceError';
  }
}

export function classifyVertexError(err: unknown): AiServiceError {
  if (err instanceof AiServiceError) return err;

  const rawMsg = err instanceof Error ? err.message : String(err ?? '');
  const lower = rawMsg.toLowerCase();
  const status =
    typeof err === 'object' && err !== null && 'status' in err && typeof (err as { status?: unknown }).status === 'number'
      ? (err as { status: number }).status
      : undefined;

  if (lower.includes('abort') || lower.includes('timeout') || lower.includes('etimedout')) {
    return new AiServiceError('timeout', 'Délai dépassé lors de la réponse de Vertex AI.', 504);
  }
  if (
    lower.includes('enotfound') ||
    lower.includes('econnrefused') ||
    lower.includes('enetunreach') ||
    lower.includes('eai_again') ||
    lower.includes('fetch failed') ||
    lower.includes('network')
  ) {
    return new AiServiceError('offline', 'Connexion Internet ou Vertex AI indisponible.', 503);
  }
  if (status === 429 || lower.includes('429') || lower.includes('quota') || lower.includes('resource_exhausted')) {
    return new AiServiceError('quota', 'Quota Vertex AI atteint. Réessaie dans quelques instants.', 429);
  }
  if (
    status === 401 ||
    status === 403 ||
    lower.includes('401') ||
    lower.includes('403') ||
    lower.includes('unauthenticated') ||
    lower.includes('permission_denied') ||
    lower.includes('could not load the default') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid_grant')
  ) {
    return new AiServiceError(
      'auth',
      'Authentification Vertex AI refusée (vérifie gcloud ADC, le Project ID ou la clé API).',
      502,
    );
  }
  if (status === 404 || lower.includes('404') || lower.includes('not_found') || lower.includes('model not found')) {
    return new AiServiceError(
      'model',
      'Modèle Vertex AI introuvable dans cette région (vérifie le nom du modèle et la région, ex. global).',
      400,
    );
  }
  const safeDetail = rawMsg
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [masqué]')
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, '[clé masquée]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 220);
  if (status === 400 || lower.includes('invalid_argument')) {
    return new AiServiceError(
      'invalid',
      `Requête refusée par Vertex AI : ${safeDetail || 'paramètre invalide'}.`,
      400,
    );
  }
  return new AiServiceError(
    'offline',
    safeDetail
      ? `Erreur Vertex AI : ${safeDetail}`
      : 'Erreur lors de la communication avec Vertex AI.',
    502,
  );
}

interface SdkPartLike {
  text?: string;
  thought?: boolean;
}

interface SdkResponseLike {
  text?: string;
  candidates?: Array<{
    finishReason?: string;
    content?: {
      parts?: SdkPartLike[];
    };
  }>;
}

function extractTextFromResponse(response: SdkResponseLike): { text: string; finishReason?: string } {
  const finishReason = response.candidates?.[0]?.finishReason;
  if (typeof response.text === 'string' && response.text.trim().length > 0) {
    return { text: response.text.trim(), finishReason };
  }
  const parts = response.candidates?.[0]?.content?.parts;
  if (Array.isArray(parts)) {
    const joined = parts
      .filter((p) => !p.thought && typeof p.text === 'string')
      .map((p) => p.text ?? '')
      .join('')
      .trim();
    if (joined.length > 0) {
      return { text: joined, finishReason };
    }
  }
  return { text: '', finishReason };
}

interface SdkClientLike {
  models: {
    generateContent(params: {
      model: string;
      contents: Array<{ role: string; parts: Array<{ text: string }> }>;
      config?: {
        systemInstruction?: string;
        maxOutputTokens?: number;
        temperature?: number;
        abortSignal?: AbortSignal;
        thinkingConfig?: {
          thinkingLevel?: string;
          includeThoughts?: boolean;
        };
      };
    }): Promise<SdkResponseLike>;
  };
}

export type SdkClientFactory = (cfg: ResolvedAiConfig) => SdkClientLike;

function defaultClientFactory(cfg: ResolvedAiConfig): SdkClientLike {
  if (cfg.effectiveAuth === 'api-key' && cfg.apiKey) {
    return new GoogleGenAI({
      vertexai: true,
      apiKey: cfg.apiKey,
    }) as unknown as SdkClientLike;
  }
  if (cfg.effectiveAuth === 'adc' && cfg.project) {
    return new GoogleGenAI({
      vertexai: true,
      project: cfg.project,
      location: cfg.location,
    }) as unknown as SdkClientLike;
  }
  throw new AiServiceError('unconfigured', 'Prof IA non configuré (aucune clé API ni projet GCP).', 503);
}

export class VertexAiClient implements VertexTextGenerator {
  private cachedClientKey: string | null = null;
  private cachedClient: SdkClientLike | null = null;

  constructor(private readonly clientFactory: SdkClientFactory = defaultClientFactory) {}

  private getClient(cfg: ResolvedAiConfig): SdkClientLike {
    const key = `${cfg.effectiveAuth}|${cfg.project ?? ''}|${cfg.location}|${cfg.apiKey ? 'k' : ''}`;
    if (this.cachedClient && this.cachedClientKey === key) {
      return this.cachedClient;
    }
    const created = this.clientFactory(cfg);
    this.cachedClient = created;
    this.cachedClientKey = key;
    return created;
  }

  async generate(cfg: ResolvedAiConfig, req: VertexGenerateRequest): Promise<VertexGenerateResult> {
    if (!cfg.configured) {
      throw new AiServiceError('unconfigured', 'Prof IA non configuré.', 503);
    }
    if (!cfg.enabled) {
      throw new AiServiceError('disabled', 'Prof IA désactivé dans les paramètres.', 503);
    }

    const timeoutMs = req.timeoutMs ?? 45_000;
    const controller = new AbortController();
    const onExternalAbort = () => controller.abort();
    if (req.abortSignal) {
      if (req.abortSignal.aborted) controller.abort();
      else req.abortSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const started = Date.now();

    try {
      const client = this.getClient(cfg);
      const supportsThinkingLevel = /^gemini-4/i.test(cfg.model);
      const response = await client.models.generateContent({
        model: cfg.model,
        contents: req.contents.map((turn) => ({
          role: turn.role,
          parts: [{ text: turn.text }],
        })),
        config: {
          systemInstruction: req.systemInstruction,
          maxOutputTokens: req.maxOutputTokens,
          temperature: req.temperature ?? 0.35,
          abortSignal: controller.signal,
          ...(supportsThinkingLevel && req.thinkingLevel
            ? {
                thinkingConfig: {
                  thinkingLevel: req.thinkingLevel,
                  includeThoughts: false,
                },
              }
            : {}),
        },
      });

      const { text, finishReason } = extractTextFromResponse(response);
      if (!text) {
        const suffix = finishReason ? ` (finishReason: ${finishReason})` : '';
        throw new AiServiceError('offline', `Réponse vide reçue depuis Vertex AI${suffix}.`, 502);
      }

      return {
        text,
        model: cfg.model,
        latencyMs: Date.now() - started,
      };
    } catch (err) {
      if (controller.signal.aborted) {
        throw new AiServiceError('timeout', 'Délai dépassé lors de la réponse de Vertex AI.', 504);
      }
      throw classifyVertexError(err);
    } finally {
      clearTimeout(timer);
      req.abortSignal?.removeEventListener('abort', onExternalAbort);
    }
  }
}
