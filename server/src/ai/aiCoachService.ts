import type {
  AiChatMessage,
  AiChatRequest,
  AiChatResponse,
  AiCoachRequest,
  AiCoachResponse,
  AiConfigPatch,
  AiPositionContext,
  AiReviewSummaryContext,
  AiSpeakResponse,
  AiStatusResponse,
  AiTestResponse,
} from '@rcg/shared';
import { PathGuardError } from '../security/pathGuard';
import { AiConfigStore } from './aiConfigStore';
import {
  buildChatPrompt,
  buildCoachPrompt,
  buildConnectionTestPrompt,
  buildReviewSummaryPrompt,
} from './chessPromptBuilder';
import { GoogleTtsClient, type GoogleTtsSynthesizer } from './googleTtsClient';
import { AiServiceError, VertexAiClient, type VertexTextGenerator } from './vertexClient';

const FEN_RE = /^[1-8pnbrqkPNBRQK/]+ [wb] [KQkq-]+ [a-h36-]+ \d+ \d+$/;
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 20;

function assertValidFen(raw: unknown, field: string): string {
  if (typeof raw !== 'string') throw new PathGuardError(`Champ invalide : ${field}`);
  const trimmed = raw.trim();
  if (!FEN_RE.test(trimmed)) throw new PathGuardError(`FEN invalide : ${field}`);
  return trimmed;
}

function parsePositionContext(raw: unknown): AiPositionContext {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new PathGuardError('Contexte de position invalide');
  }
  const obj = raw as Record<string, unknown>;
  const fen = assertValidFen(obj.fen, 'context.fen');
  const fenBefore = obj.fenBefore !== undefined ? assertValidFen(obj.fenBefore, 'context.fenBefore') : undefined;

  return {
    ...(obj as unknown as AiPositionContext),
    fen,
    fenBefore,
  };
}

function parseReviewSummaryContext(raw: unknown): AiReviewSummaryContext {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new PathGuardError('Contexte de bilan invalide');
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.totalPlies !== 'number' || !Number.isFinite(obj.totalPlies) || obj.totalPlies < 0 || obj.totalPlies > 1000) {
    throw new PathGuardError('totalPlies invalide');
  }
  if (!Array.isArray(obj.turningPoints)) {
    throw new PathGuardError('turningPoints invalide');
  }
  return obj as unknown as AiReviewSummaryContext;
}

function parseChatMessages(raw: unknown): AiChatMessage[] {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 12) {
    throw new PathGuardError('Historique de discussion invalide (1 à 12 messages)');
  }
  const out: AiChatMessage[] = [];
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) throw new PathGuardError('Message invalide');
    const m = item as Record<string, unknown>;
    if (m.role !== 'user' && m.role !== 'assistant') throw new PathGuardError('Rôle de message invalide');
    if (typeof m.text !== 'string') throw new PathGuardError('Texte de message invalide');
    const trimmed = m.text.trim();
    if (!trimmed || trimmed.length > 1000) {
      throw new PathGuardError('Message vide ou trop long (max 1000 caractères)');
    }
    out.push({ role: m.role, text: trimmed });
  }
  const last = out[out.length - 1];
  if (!last || last.role !== 'user') {
    throw new PathGuardError('Le dernier message doit provenir de l’utilisateur');
  }
  return out;
}

export class AiCoachService {
  private readonly rateHits = new Map<string, number[]>();
  private liveAbortController: AbortController | null = null;

  constructor(
    private readonly configStore: AiConfigStore,
    private readonly client: VertexTextGenerator = new VertexAiClient(),
    private readonly tts: GoogleTtsSynthesizer = new GoogleTtsClient(),
  ) {}

  getStatus(): AiStatusResponse {
    return this.configStore.getStatus();
  }

  updateConfig(patch: AiConfigPatch): AiStatusResponse {
    return this.configStore.update(patch);
  }

  private enforceRateLimit(clientKey: string): void {
    const now = Date.now();
    const recent = (this.rateHits.get(clientKey) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
    if (recent.length >= RATE_LIMIT_MAX) {
      throw new AiServiceError('rate-limit', 'Trop de demandes au Prof IA en une minute. Patiente un instant.', 429);
    }
    recent.push(now);
    this.rateHits.set(clientKey, recent);
  }

  async testConnection(clientKey = 'local'): Promise<AiTestResponse> {
    this.enforceRateLimit(clientKey);
    const cfg = this.configStore.resolve();
    if (!cfg.configured) {
      return {
        ok: false,
        model: cfg.model,
        code: 'unconfigured',
        error: 'Configure un Project ID GCP (ADC) ou une clé API Vertex AI.',
      };
    }
    const probeCfg = { ...cfg, enabled: true, available: true };
    try {
      const res = await this.client.generate(probeCfg, buildConnectionTestPrompt());
      this.configStore.setLastErrorCode(null);
      return { ok: true, model: res.model, latencyMs: res.latencyMs };
    } catch (err) {
      const aiErr = err instanceof AiServiceError ? err : new AiServiceError('offline', 'Connexion Vertex AI impossible.', 503);
      this.configStore.setLastErrorCode(aiErr.code);
      return { ok: false, model: cfg.model, code: aiErr.code, error: aiErr.message };
    }
  }

  async askCoach(raw: unknown, clientKey = 'local'): Promise<AiCoachResponse> {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      throw new PathGuardError('Requête Prof IA invalide');
    }
    const body = raw as Record<string, unknown>;
    const kind = body.kind;
    if (
      kind !== 'explain-move' &&
      kind !== 'live-commentary' &&
      kind !== 'review-summary' &&
      kind !== 'hint'
    ) {
      throw new PathGuardError('Type de demande Prof IA invalide');
    }

    const cfg = this.configStore.resolve();
    if (!cfg.configured) {
      throw new AiServiceError('unconfigured', 'Prof IA non configuré.', 503);
    }
    if (!cfg.enabled) {
      throw new AiServiceError('disabled', 'Prof IA désactivé dans les paramètres.', 503);
    }

    this.enforceRateLimit(clientKey);

    const promptReq =
      kind === 'review-summary'
        ? buildReviewSummaryPrompt(parseReviewSummaryContext(body.context))
        : buildCoachPrompt(kind, parsePositionContext(body.context));

    let currentLiveController: AbortController | null = null;
    if (kind === 'live-commentary') {
      this.liveAbortController?.abort();
      currentLiveController = new AbortController();
      this.liveAbortController = currentLiveController;
    }

    try {
      const res = await this.client.generate(
        cfg,
        currentLiveController ? { ...promptReq, abortSignal: currentLiveController.signal } : promptReq,
      );
      this.configStore.setLastErrorCode(null);
      return { text: res.text, model: res.model, latencyMs: res.latencyMs };
    } catch (err) {
      if (err instanceof AiServiceError) {
        this.configStore.setLastErrorCode(err.code);
      }
      throw err;
    } finally {
      if (currentLiveController && this.liveAbortController === currentLiveController) {
        this.liveAbortController = null;
      }
    }
  }

  async chat(raw: unknown, clientKey = 'local'): Promise<AiChatResponse> {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      throw new PathGuardError('Requête discussion IA invalide');
    }
    const body = raw as Record<string, unknown>;
    const context = parsePositionContext(body.context);
    const messages = parseChatMessages(body.messages);

    const cfg = this.configStore.resolve();
    if (!cfg.configured) {
      throw new AiServiceError('unconfigured', 'Prof IA non configuré.', 503);
    }
    if (!cfg.enabled) {
      throw new AiServiceError('disabled', 'Prof IA désactivé dans les paramètres.', 503);
    }

    this.enforceRateLimit(clientKey);

    try {
      const res = await this.client.generate(cfg, buildChatPrompt(context, messages));
      this.configStore.setLastErrorCode(null);
      return { reply: res.text, model: res.model, latencyMs: res.latencyMs };
    } catch (err) {
      if (err instanceof AiServiceError) {
        this.configStore.setLastErrorCode(err.code);
      }
      throw err;
    }
  }

  async speak(raw: unknown, clientKey = 'local'): Promise<AiSpeakResponse> {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      throw new PathGuardError('Requête synthèse vocale invalide');
    }
    const body = raw as Record<string, unknown>;
    if (typeof body.text !== 'string' || !body.text.trim()) {
      throw new PathGuardError('Texte manquant pour la synthèse vocale');
    }
    if (body.text.length > 4000) {
      throw new PathGuardError('Texte trop long pour la synthèse vocale');
    }

    const cfg = this.configStore.resolve();
    if (!cfg.configured) {
      throw new AiServiceError('unconfigured', 'Prof IA non configuré.', 503);
    }
    if (!cfg.enabled || !cfg.voiceEnabled) {
      throw new AiServiceError('disabled', 'La voix du Prof IA est désactivée.', 503);
    }

    this.enforceRateLimit(clientKey);
    return this.tts.synthesize(cfg, body.text);
  }
}

export type { AiCoachRequest, AiChatRequest };
