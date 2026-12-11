import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_AI_LOCATION,
  DEFAULT_AI_MODEL,
  DEFAULT_AI_VOICE,
  type AiAuthMode,
  type AiConfigPatch,
  type AiEffectiveAuth,
  type AiErrorCode,
  type AiStatusResponse,
} from '@rcg/shared';
import { PathGuardError } from '../security/pathGuard';

export interface StoredAiConfig {
  enabled: boolean;
  authMode: AiAuthMode;
  project: string | null;
  location: string;
  model: string;
  voiceEnabled: boolean;
  voiceName: string;
  apiKey: string | null;
}

export interface ResolvedAiConfig {
  enabled: boolean;
  authMode: AiAuthMode;
  effectiveAuth: AiEffectiveAuth;
  configured: boolean;
  available: boolean;
  project: string | null;
  location: string;
  model: string;
  voiceEnabled: boolean;
  voiceName: string;
  apiKey: string | null;
  fromRuntimeVars: {
    project: boolean;
    location: boolean;
    model: boolean;
    apiKey: boolean;
  };
}

export type RuntimeVarMap = Readonly<Record<string, string | undefined>>;

const VALID_AUTH_MODES = new Set<AiAuthMode>(['auto', 'adc', 'api-key']);
const PROJECT_RE = /^[a-zA-Z0-9][a-zA-Z0-9.:_-]{1,79}$/;
const LOCATION_RE = /^[a-z][a-z0-9-]{1,31}$/;
const MODEL_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{1,95}$/;
const VOICE_RE = /^[a-z]{2}-[A-Z]{2}-[A-Za-z0-9-]{2,64}$/;

function cleanVarValue(value: string | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function defaultStoredConfig(): StoredAiConfig {
  return {
    enabled: true,
    authMode: 'auto',
    project: null,
    location: DEFAULT_AI_LOCATION,
    model: DEFAULT_AI_MODEL,
    voiceEnabled: true,
    voiceName: DEFAULT_AI_VOICE,
    apiKey: null,
  };
}

function validateNullableField(
  raw: unknown,
  label: string,
  regex: RegExp,
): string | null {
  if (raw === null) return null;
  if (typeof raw !== 'string') throw new PathGuardError(`Champ invalide : ${label}`);
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/[\r\n\0]/.test(trimmed) || !regex.test(trimmed)) {
    throw new PathGuardError(`Format invalide pour ${label}`);
  }
  return trimmed;
}

function validateApiKey(raw: unknown): string | null {
  if (raw === null) return null;
  if (typeof raw !== 'string') throw new PathGuardError('Clé API invalide');
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/[\r\n\0]/.test(trimmed) || trimmed.length > 512) {
    throw new PathGuardError('Format de clé API invalide');
  }
  return trimmed;
}

function readGcloudDefaultProject(): string | null {
  try {
    const cfgPath = path.join(os.homedir(), '.config', 'gcloud', 'configurations', 'config_default');
    if (!fs.existsSync(cfgPath)) return null;
    const content = fs.readFileSync(cfgPath, 'utf8');
    const match = /^\s*project\s*=\s*([^\s#;]+)/m.exec(content);
    const candidate = match?.[1]?.trim();
    return candidate && PROJECT_RE.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

export function detectGcloudDefaultProject(): string | null {
  return readGcloudDefaultProject();
}

export class AiConfigStore {
  private stored: StoredAiConfig;
  private lastErrorCode: AiErrorCode | null = null;

  constructor(
    private readonly filePath: string,
    private readonly runtimeVars: RuntimeVarMap = {},
    private readonly fallbackProjectProvider: () => string | null = () => null,
  ) {
    this.stored = this.loadFromDisk();
  }

  private loadFromDisk(): StoredAiConfig {
    const base = defaultStoredConfig();
    if (!fs.existsSync(this.filePath)) return base;
    try {
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8')) as Partial<StoredAiConfig>;
      return {
        enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : base.enabled,
        authMode:
          typeof parsed.authMode === 'string' && VALID_AUTH_MODES.has(parsed.authMode as AiAuthMode)
            ? (parsed.authMode as AiAuthMode)
            : base.authMode,
        project:
          typeof parsed.project === 'string' && PROJECT_RE.test(parsed.project.trim())
            ? parsed.project.trim()
            : null,
        location:
          typeof parsed.location === 'string' && LOCATION_RE.test(parsed.location.trim())
            ? parsed.location.trim()
            : base.location,
        model:
          typeof parsed.model === 'string' && MODEL_RE.test(parsed.model.trim())
            ? parsed.model.trim()
            : base.model,
        voiceEnabled: typeof parsed.voiceEnabled === 'boolean' ? parsed.voiceEnabled : base.voiceEnabled,
        voiceName:
          typeof parsed.voiceName === 'string' && VOICE_RE.test(parsed.voiceName.trim())
            ? parsed.voiceName.trim()
            : base.voiceName,
        apiKey:
          typeof parsed.apiKey === 'string' && parsed.apiKey.trim().length > 0 && !/[\r\n\0]/.test(parsed.apiKey)
            ? parsed.apiKey.trim()
            : null,
      };
    } catch {
      return base;
    }
  }

  private persist(): void {
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmp = `${this.filePath}.tmp-${process.pid}-${Date.now()}`;
    fs.writeFileSync(tmp, JSON.stringify(this.stored, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, this.filePath);
    try {
      fs.chmodSync(this.filePath, 0o600);
    } catch {
      /* Ignore sur systèmes de fichiers sans permissions POSIX */
    }
  }

  resolve(): ResolvedAiConfig {
    const envProject =
      cleanVarValue(this.runtimeVars.GOOGLE_CLOUD_PROJECT) ?? cleanVarValue(this.runtimeVars.VERTEX_PROJECT);
    const envLocation =
      cleanVarValue(this.runtimeVars.GOOGLE_CLOUD_LOCATION) ?? cleanVarValue(this.runtimeVars.VERTEX_LOCATION);
    const envModel = cleanVarValue(this.runtimeVars.VERTEX_MODEL);
    const envVoice = cleanVarValue(this.runtimeVars.VERTEX_TTS_VOICE);
    const envApiKey =
      cleanVarValue(this.runtimeVars.VERTEX_API_KEY) ?? cleanVarValue(this.runtimeVars.GOOGLE_CLOUD_API_KEY);

    const project = envProject ?? this.stored.project ?? this.fallbackProjectProvider();
    const location = envLocation ?? this.stored.location ?? DEFAULT_AI_LOCATION;
    const model = envModel ?? this.stored.model ?? DEFAULT_AI_MODEL;
    const voiceEnabled = this.stored.voiceEnabled;
    const voiceName = envVoice ?? this.stored.voiceName ?? DEFAULT_AI_VOICE;
    const apiKey = envApiKey ?? this.stored.apiKey;
    const authMode = this.stored.authMode;
    const enabled = this.stored.enabled;

    let effectiveAuth: AiEffectiveAuth = 'none';
    if (authMode === 'api-key') {
      effectiveAuth = apiKey ? 'api-key' : 'none';
    } else if (authMode === 'adc') {
      effectiveAuth = project ? 'adc' : 'none';
    } else {
      effectiveAuth = apiKey ? 'api-key' : project ? 'adc' : 'none';
    }

    const configured = effectiveAuth !== 'none';
    return {
      enabled,
      authMode,
      effectiveAuth,
      configured,
      available: configured && enabled,
      project,
      location,
      model,
      voiceEnabled,
      voiceName,
      apiKey,
      fromRuntimeVars: {
        project: envProject !== null,
        location: envLocation !== null,
        model: envModel !== null,
        apiKey: envApiKey !== null,
      },
    };
  }

  getStatus(): AiStatusResponse {
    const cfg = this.resolve();
    return {
      configured: cfg.configured,
      enabled: cfg.enabled,
      available: cfg.available,
      authMode: cfg.authMode,
      effectiveAuth: cfg.effectiveAuth,
      project: cfg.project,
      location: cfg.location,
      model: cfg.model,
      voiceEnabled: cfg.voiceEnabled,
      voiceName: cfg.voiceName,
      hasApiKey: cfg.apiKey !== null,
      fromRuntimeVars: cfg.fromRuntimeVars,
      lastErrorCode: this.lastErrorCode,
    };
  }

  setLastErrorCode(code: AiErrorCode | null): void {
    this.lastErrorCode = code;
  }

  update(patch: AiConfigPatch): AiStatusResponse {
    if (typeof patch !== 'object' || patch === null || Array.isArray(patch)) {
      throw new PathGuardError('Payload de configuration IA invalide');
    }

    const next: StoredAiConfig = { ...this.stored };

    if (patch.enabled !== undefined) {
      if (typeof patch.enabled !== 'boolean') throw new PathGuardError('Champ enabled invalide');
      next.enabled = patch.enabled;
    }

    if (patch.authMode !== undefined) {
      if (typeof patch.authMode !== 'string' || !VALID_AUTH_MODES.has(patch.authMode as AiAuthMode)) {
        throw new PathGuardError('Mode d’authentification invalide');
      }
      next.authMode = patch.authMode as AiAuthMode;
    }

    if (patch.project !== undefined) {
      next.project = validateNullableField(patch.project, 'project', PROJECT_RE);
    }

    if (patch.location !== undefined) {
      next.location = validateNullableField(patch.location, 'location', LOCATION_RE) ?? DEFAULT_AI_LOCATION;
    }

    if (patch.model !== undefined) {
      next.model = validateNullableField(patch.model, 'model', MODEL_RE) ?? DEFAULT_AI_MODEL;
    }

    if (patch.voiceEnabled !== undefined) {
      if (typeof patch.voiceEnabled !== 'boolean') throw new PathGuardError('Champ voiceEnabled invalide');
      next.voiceEnabled = patch.voiceEnabled;
    }

    if (patch.voiceName !== undefined) {
      next.voiceName = validateNullableField(patch.voiceName, 'voiceName', VOICE_RE) ?? DEFAULT_AI_VOICE;
    }

    if (patch.apiKey !== undefined) {
      next.apiKey = validateApiKey(patch.apiKey);
    }

    this.stored = next;
    this.lastErrorCode = null;
    this.persist();
    return this.getStatus();
  }
}
