import {
  isValidCoachPersonaId,
  type AiChatMessage,
  type AiChatRequest,
  type AiChatResponse,
  type AiCoachRequest,
  type AiCoachResponse,
  type AiConfigPatch,
  type AiGmStyleMove,
  type AiPositionContext,
  type AiReviewSummaryContext,
  type AiSpeakResponse,
  type AiStatusResponse,
  type AiTestResponse,
  type OpeningBranchAiResponse,
  type OpeningStudyAiResponse,
} from '@rcg/shared';
import { PathGuardError } from '../security/pathGuard';
import { AiConfigStore } from './aiConfigStore';
import {
  buildChatPrompt,
  buildCoachPrompt,
  buildConnectionTestPrompt,
  buildReviewSummaryPrompt,
} from './chessPromptBuilder';
import {
  buildOpeningBranchPrompt,
  buildOpeningStudyPrompt,
  parseOpeningBranchAiOutput,
  parseOpeningBranchAiRequest,
  parseOpeningStudyAiOutput,
  parseOpeningStudyAiRequest,
} from './openingStudyPromptBuilder';
import { GoogleTtsClient, type GoogleTtsSynthesizer } from './googleTtsClient';
import {
  AiRequestAbortedError,
  AiServiceError,
  VertexAiClient,
  type VertexTextGenerator,
} from './vertexClient';

const FEN_RE = /^[1-8pnbrqkPNBRQK/]+ [wb] [KQkq-]+ [a-h36-]+ \d+ \d+$/;
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 20;

function assertValidFen(raw: unknown, field: string): string {
  if (typeof raw !== 'string') throw new PathGuardError(`Champ invalide : ${field}`);
  const trimmed = raw.trim();
  if (!FEN_RE.test(trimmed)) throw new PathGuardError(`FEN invalide : ${field}`);
  return trimmed;
}

function parseCoachPersonaId(raw: unknown): string | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null || raw === '') return null;
  if (!isValidCoachPersonaId(raw)) {
    throw new PathGuardError('Personnalité de coach inconnue');
  }
  return raw;
}

function parseGmStyleMove(raw: unknown): AiGmStyleMove | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    throw new PathGuardError('Champ gmStyleMove invalide');
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.san !== 'string' || !obj.san.trim()) {
    throw new PathGuardError('Coup de style GM invalide');
  }
  const pvSan = Array.isArray(obj.pvSan)
    ? obj.pvSan.filter((s): s is string => typeof s === 'string').slice(0, 8)
    : undefined;
  return {
    san: obj.san.trim().slice(0, 20),
    ...(pvSan && pvSan.length > 0 ? { pvSan } : {}),
    ...(typeof obj.matchesPlayed === 'boolean' ? { matchesPlayed: obj.matchesPlayed } : {}),
    ...(typeof obj.differsFromStockfish === 'boolean' ? { differsFromStockfish: obj.differsFromStockfish } : {}),
  };
}

function parsePositionContext(raw: unknown): AiPositionContext {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new PathGuardError('Contexte de position invalide');
  }
  const obj = raw as Record<string, unknown>;
  const fen = assertValidFen(obj.fen, 'context.fen');
  const fenBefore = obj.fenBefore !== undefined ? assertValidFen(obj.fenBefore, 'context.fenBefore') : undefined;
  const coachPersonaId = parseCoachPersonaId(obj.coachPersonaId);
  const gmStyleMove = parseGmStyleMove(obj.gmStyleMove);
  const gameMovesSan = Array.isArray(obj.gameMovesSan)
    ? obj.gameMovesSan
        .filter((m): m is string => typeof m === 'string')
        .map((m) => m.trim().slice(0, 20))
        .filter((m) => m.length > 0)
        .slice(0, 300)
    : undefined;

  return {
    ...(obj as unknown as AiPositionContext),
    fen,
    fenBefore,
    coachPersonaId,
    gmStyleMove,
    ...(gameMovesSan && gameMovesSan.length > 0 ? { gameMovesSan } : { gameMovesSan: undefined }),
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
  const coachPersonaId = parseCoachPersonaId(obj.coachPersonaId);
  return {
    ...(obj as unknown as AiReviewSummaryContext),
    coachPersonaId,
  };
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

function mergeAbortSignals(signals: Array<AbortSignal | undefined>): {
  signal: AbortSignal | undefined;
  cleanup: () => void;
} {
  const active = signals.filter((s): s is AbortSignal => s !== undefined);
  if (active.length === 0) return { signal: undefined, cleanup: () => {} };
  if (active.length === 1) return { signal: active[0], cleanup: () => {} };

  const composite = new AbortController();
  const listeners: Array<{ src: AbortSignal; fn: () => void }> = [];
  for (const src of active) {
    if (src.aborted) {
      composite.abort();
      break;
    }
    const fn = () => composite.abort();
    src.addEventListener('abort', fn, { once: true });
    listeners.push({ src, fn });
  }
  return {
    signal: composite.signal,
    cleanup: () => {
      for (const { src, fn } of listeners) {
        src.removeEventListener('abort', fn);
      }
    },
  };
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

  async testConnection(clientKey = 'local', abortSignal?: AbortSignal): Promise<AiTestResponse> {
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
      const res = await this.client.generate(probeCfg, {
        ...buildConnectionTestPrompt(),
        ...(abortSignal ? { abortSignal } : {}),
      });
      this.configStore.setLastErrorCode(null);
      return { ok: true, model: res.model, latencyMs: res.latencyMs };
    } catch (err) {
      if (err instanceof AiRequestAbortedError) throw err;
      const aiErr = err instanceof AiServiceError ? err : new AiServiceError('offline', 'Connexion Vertex AI impossible.', 503);
      this.configStore.setLastErrorCode(aiErr.code);
      return { ok: false, model: cfg.model, code: aiErr.code, error: aiErr.message };
    }
  }

  async askCoach(raw: unknown, clientKey = 'local', abortSignal?: AbortSignal): Promise<AiCoachResponse> {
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

    const mergedSignal = mergeAbortSignals([currentLiveController?.signal, abortSignal]);

    try {
      const res = await this.client.generate(cfg, {
        ...promptReq,
        ...(mergedSignal.signal ? { abortSignal: mergedSignal.signal } : {}),
      });
      this.configStore.setLastErrorCode(null);
      return { text: res.text, model: res.model, latencyMs: res.latencyMs };
    } catch (err) {
      if (err instanceof AiRequestAbortedError) {
        throw err;
      }
      if (err instanceof AiServiceError) {
        this.configStore.setLastErrorCode(err.code);
      }
      throw err;
    } finally {
      mergedSignal.cleanup();
      if (currentLiveController && this.liveAbortController === currentLiveController) {
        this.liveAbortController = null;
      }
    }
  }

  async chat(raw: unknown, clientKey = 'local', abortSignal?: AbortSignal): Promise<AiChatResponse> {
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
      const res = await this.client.generate(cfg, {
        ...buildChatPrompt(context, messages),
        ...(abortSignal ? { abortSignal } : {}),
      });
      this.configStore.setLastErrorCode(null);
      return { reply: res.text, model: res.model, latencyMs: res.latencyMs };
    } catch (err) {
      if (err instanceof AiRequestAbortedError) {
        throw err;
      }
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

  async generateOpeningStudy(
    raw: unknown,
    clientKey = 'local',
    abortSignal?: AbortSignal,
  ): Promise<OpeningStudyAiResponse> {
    const req = parseOpeningStudyAiRequest(raw);
    const cfg = this.configStore.resolve();
    if (!cfg.configured) {
      throw new AiServiceError('unconfigured', 'Prof IA non configuré.', 503);
    }
    if (!cfg.enabled) {
      throw new AiServiceError('disabled', 'Prof IA désactivé dans les paramètres.', 503);
    }
    this.enforceRateLimit(clientKey);

    try {
      const res = await this.client.generate(cfg, {
        ...buildOpeningStudyPrompt(req),
        ...(abortSignal ? { abortSignal } : {}),
      });
      const parsed = parseOpeningStudyAiOutput(res.text, req, { model: res.model, latencyMs: res.latencyMs });
      this.configStore.setLastErrorCode(null);
      return parsed;
    } catch (err) {
      if (err instanceof AiRequestAbortedError) throw err;
      if (err instanceof AiServiceError) {
        this.configStore.setLastErrorCode(err.code);
      }
      throw err;
    }
  }

  async generateOpeningBranch(
    raw: unknown,
    clientKey = 'local',
    abortSignal?: AbortSignal,
  ): Promise<OpeningBranchAiResponse> {
    const req = parseOpeningBranchAiRequest(raw);
    const cfg = this.configStore.resolve();
    if (!cfg.configured) {
      throw new AiServiceError('unconfigured', 'Prof IA non configuré.', 503);
    }
    if (!cfg.enabled) {
      throw new AiServiceError('disabled', 'Prof IA désactivé dans les paramètres.', 503);
    }
    this.enforceRateLimit(clientKey);

    try {
      const res = await this.client.generate(cfg, {
        ...buildOpeningBranchPrompt(req),
        ...(abortSignal ? { abortSignal } : {}),
      });
      const parsed = parseOpeningBranchAiOutput(res.text, req, { model: res.model, latencyMs: res.latencyMs });
      this.configStore.setLastErrorCode(null);
      return parsed;
    } catch (err) {
      if (err instanceof AiRequestAbortedError) throw err;
      if (err instanceof AiServiceError) {
        this.configStore.setLastErrorCode(err.code);
      }
      throw err;
    }
  }
}

export type { AiCoachRequest, AiChatRequest };
