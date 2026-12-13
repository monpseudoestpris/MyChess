import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_AI_LOCATION, DEFAULT_AI_MODEL } from '@rcg/shared';
import { AiConfigStore } from '../src/ai/aiConfigStore';
import {
  AiRequestAbortedError,
  AiServiceError,
  VertexAiClient,
  buildThinkingConfig,
  classifyVertexError,
} from '../src/ai/vertexClient';

const tempDirs: string[] = [];

function makeTempFile(name = 'ai.json'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mychess-ai-'));
  tempDirs.push(dir);
  return path.join(dir, name);
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('AiConfigStore', () => {
  it('starts unconfigured when no env vars and no config file exist', () => {
    const store = new AiConfigStore(makeTempFile(), {});
    const status = store.getStatus();
    expect(status.configured).toBe(false);
    expect(status.available).toBe(false);
    expect(status.effectiveAuth).toBe('none');
    expect(status.model).toBe(DEFAULT_AI_MODEL);
    expect(status.location).toBe(DEFAULT_AI_LOCATION);
    expect(status.hasApiKey).toBe(false);
  });

  it('persists ADC config with 0600 permissions and hides apiKey from status', () => {
    const filePath = makeTempFile();
    const store = new AiConfigStore(filePath, {});
    const updated = store.update({
      project: 'my-chess-gcp-123',
      location: 'europe-west1',
      model: 'gemini-4-neon',
      apiKey: 'secret-token-value',
    });

    expect(updated.configured).toBe(true);
    expect(updated.available).toBe(true);
    expect(updated.effectiveAuth).toBe('api-key');
    expect(updated.hasApiKey).toBe(true);
    expect(JSON.stringify(updated)).not.toContain('secret-token-value');

    const stat = fs.statSync(filePath);
    expect(stat.mode & 0o777).toBe(0o600);

    // Reload from disk
    const reloaded = new AiConfigStore(filePath, {});
    expect(reloaded.getStatus().project).toBe('my-chess-gcp-123');
    expect(reloaded.getStatus().model).toBe('gemini-4-neon');
    expect(reloaded.getStatus().hasApiKey).toBe(true);

    // Clearing apiKey falls back to ADC
    const afterClear = reloaded.update({ apiKey: null });
    expect(afterClear.hasApiKey).toBe(false);
    expect(afterClear.effectiveAuth).toBe('adc');
    expect(afterClear.available).toBe(true);
  });

  it('gives priority to runtime env vars over stored file values', () => {
    const filePath = makeTempFile();
    const store = new AiConfigStore(filePath, {
      GOOGLE_CLOUD_PROJECT: 'env-project-id',
      GOOGLE_CLOUD_LOCATION: 'europe-west4',
      VERTEX_MODEL: 'gemini-4-carbon',
    });
    store.update({ project: 'file-project', model: 'gemini-4-hydrogen' });
    const status = store.getStatus();
    expect(status.project).toBe('env-project-id');
    expect(status.location).toBe('europe-west4');
    expect(status.model).toBe('gemini-4-carbon');
    expect(status.fromRuntimeVars.project).toBe(true);
    expect(status.fromRuntimeVars.model).toBe(true);
  });

  it('falls back to detected gcloud default project when no env or file project is set', () => {
    const store = new AiConfigStore(makeTempFile(), {}, () => 'gcloud-detected-proj');
    const status = store.getStatus();
    expect(status.configured).toBe(true);
    expect(status.available).toBe(true);
    expect(status.effectiveAuth).toBe('adc');
    expect(status.project).toBe('gcloud-detected-proj');
  });

  it('rejects malformed model or project identifiers', () => {
    const store = new AiConfigStore(makeTempFile(), {});
    expect(() => store.update({ model: '../etc/passwd' })).toThrow();
    expect(() => store.update({ project: 'bad project with spaces' })).toThrow();
    expect(() => store.update({ location: 'INVALID_REGION!' })).toThrow();
    expect(() => store.update({ apiKey: 'line1\nline2' })).toThrow();
  });
});

describe('VertexAiClient', () => {
  it('fails cleanly without network when unconfigured or disabled', async () => {
    const store = new AiConfigStore(makeTempFile(), {});
    const client = new VertexAiClient();

    await expect(
      client.generate(store.resolve(), {
        systemInstruction: 'sys',
        contents: [{ role: 'user', text: 'hi' }],
        maxOutputTokens: 32,
      }),
    ).rejects.toMatchObject({ code: 'unconfigured', httpStatus: 503 });

    store.update({ project: 'my-proj', enabled: false });
    await expect(
      client.generate(store.resolve(), {
        systemInstruction: 'sys',
        contents: [{ role: 'user', text: 'hi' }],
        maxOutputTokens: 32,
      }),
    ).rejects.toMatchObject({ code: 'disabled', httpStatus: 503 });
  });

  it('returns generated text via injected SDK factory', async () => {
    const store = new AiConfigStore(makeTempFile(), { GOOGLE_CLOUD_PROJECT: 'chess-proj' });
    let capturedModel = '';
    const client = new VertexAiClient(() => ({
      models: {
        async generateContent(params) {
          capturedModel = params.model;
          return { text: '  Cavalier en f3 contrôle le centre.  ' };
        },
      },
    }));

    const res = await client.generate(store.resolve(), {
      systemInstruction: 'Prof',
      contents: [{ role: 'user', text: 'Explique Cf3' }],
      maxOutputTokens: 120,
    });

    expect(capturedModel).toBe(DEFAULT_AI_MODEL);
    expect(res.text).toBe('Cavalier en f3 contrôle le centre.');
    expect(res.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it('falls back to non-thought candidate parts and passes thinkingLevel on Gemini 4 models', async () => {
    const store = new AiConfigStore(makeTempFile(), {
      GOOGLE_CLOUD_PROJECT: 'chess-proj',
      VERTEX_MODEL: 'gemini-4-hydrogen',
    });
    let capturedThinking: unknown;
    const client = new VertexAiClient(() => ({
      models: {
        async generateContent(params) {
          capturedThinking = params.config?.thinkingConfig;
          return {
            text: '',
            candidates: [
              {
                finishReason: 'STOP',
                content: {
                  parts: [
                    { text: 'réflexion interne', thought: true },
                    { text: 'OK' },
                  ],
                },
              },
            ],
          };
        },
      },
    }));

    const res = await client.generate(store.resolve(), {
      systemInstruction: 'Ping',
      contents: [{ role: 'user', text: 'Ping' }],
      maxOutputTokens: 512,
      thinkingLevel: 'LOW',
    });

    expect(res.text).toBe('OK');
    expect(capturedThinking).toEqual({ thinkingLevel: 'LOW', includeThoughts: false });
  });

  it('classifies network, auth, quota, model and timeout errors properly', () => {
    expect(classifyVertexError(new Error('getaddrinfo ENOTFOUND aiplatform.googleapis.com')).code).toBe('offline');
    expect(classifyVertexError(new Error('403 PERMISSION_DENIED')).code).toBe('auth');
    expect(classifyVertexError(new Error('429 RESOURCE_EXHAUSTED')).code).toBe('quota');
    expect(classifyVertexError(new Error('404 Model not found')).code).toBe('model');
    expect(classifyVertexError(new Error('Request aborted due to timeout')).code).toBe('timeout');
    expect(classifyVertexError(new AiServiceError('quota', 'q', 429)).code).toBe('quota');
  });

  it('builds thinkingConfig per Gemini generation and passes it on Gemini 3.8, 3.5-lite, 4 and 2.5', async () => {
    expect(buildThinkingConfig('gemini-3.8-flash', 'MINIMAL')).toEqual({ thinkingLevel: 'LOW', includeThoughts: false });
    expect(buildThinkingConfig('gemini-3.5-flash-lite', 'MINIMAL')).toEqual({
      thinkingLevel: 'MINIMAL',
      includeThoughts: false,
    });
    expect(buildThinkingConfig('gemini-4-hydrogen', 'LOW')).toEqual({ thinkingLevel: 'LOW', includeThoughts: false });
    expect(buildThinkingConfig('gemini-2.5-flash', 'MINIMAL')).toEqual({
      thinkingBudget: 0,
      includeThoughts: false,
    });
    expect(buildThinkingConfig('gemini-2.5-flash', 'MEDIUM')).toEqual({
      thinkingBudget: 512,
      includeThoughts: false,
    });

    const captured: Array<{ model: string; thinkingConfig: unknown }> = [];
    const client = new VertexAiClient(() => ({
      models: {
        async generateContent(params) {
          captured.push({ model: params.model, thinkingConfig: params.config?.thinkingConfig });
          return { text: 'Coup solide.' };
        },
      },
    }));

    const store = new AiConfigStore(makeTempFile(), {
      GOOGLE_CLOUD_PROJECT: 'chess-proj',
      VERTEX_MODEL: 'gemini-3.8-flash',
    });
    await client.generate(store.resolve(), {
      systemInstruction: 'Coach',
      contents: [{ role: 'user', text: 'e4' }],
      maxOutputTokens: 256,
      thinkingLevel: 'MINIMAL',
    });
    await client.generate(store.resolve(), {
      systemInstruction: 'Coach',
      contents: [{ role: 'user', text: 'e4' }],
      maxOutputTokens: 256,
      thinkingLevel: 'MINIMAL',
      modelOverride: 'gemini-3.5-flash-lite',
    });

    expect(captured).toEqual([
      { model: 'gemini-3.8-flash', thinkingConfig: { thinkingLevel: 'LOW', includeThoughts: false } },
      { model: 'gemini-3.5-flash-lite', thinkingConfig: { thinkingLevel: 'MINIMAL', includeThoughts: false } },
    ]);
  });

  it('distinguishes external abortSignal from internal timeoutMs expiration', async () => {
    const store = new AiConfigStore(makeTempFile(), { GOOGLE_CLOUD_PROJECT: 'chess-proj' });
    const client = new VertexAiClient(() => ({
      models: {
        async generateContent(params) {
          return new Promise((_resolve, reject) => {
            const sig = params.config?.abortSignal;
            if (sig?.aborted) {
              reject(new Error('Aborted'));
              return;
            }
            sig?.addEventListener('abort', () => reject(new Error('Aborted')), { once: true });
          });
        },
      },
    }));

    const extController = new AbortController();
    const abortPromise = client.generate(store.resolve(), {
      systemInstruction: 'Coach',
      contents: [{ role: 'user', text: 'e4' }],
      maxOutputTokens: 128,
      timeoutMs: 5_000,
      abortSignal: extController.signal,
    });
    extController.abort();
    await expect(abortPromise).rejects.toBeInstanceOf(AiRequestAbortedError);

    await expect(
      client.generate(store.resolve(), {
        systemInstruction: 'Coach',
        contents: [{ role: 'user', text: 'e4' }],
        maxOutputTokens: 128,
        timeoutMs: 25,
      }),
    ).rejects.toMatchObject({ code: 'timeout', httpStatus: 504 });
  });
});
