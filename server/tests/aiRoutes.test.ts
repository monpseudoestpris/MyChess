import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { afterEach, describe, expect, it } from 'vitest';
import { AiConfigStore } from '../src/ai/aiConfigStore';
import { AiCoachService } from '../src/ai/aiCoachService';
import {
  AiRequestAbortedError,
  AiServiceError,
  type VertexGenerateRequest,
  type VertexTextGenerator,
} from '../src/ai/vertexClient';
import { createAiRouter } from '../src/routes/aiRoutes';
import { PathGuardError } from '../src/security/pathGuard';

const tempDirs: string[] = [];
const servers: http.Server[] = [];

function makeTempFile(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mychess-ai-routes-'));
  tempDirs.push(dir);
  return path.join(dir, 'ai.json');
}

async function startTestApp(service: AiCoachService): Promise<{ baseUrl: string }> {
  const app = express();
  app.use(express.json({ limit: '300kb' }));
  app.use('/api/ai', createAiRouter(service));
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const message = err instanceof Error ? err.message : 'Erreur';
    const expected = err instanceof PathGuardError;
    res.status(expected ? 400 : 500).json({ error: message });
  });

  const server = http.createServer(app);
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  return { baseUrl: `http://127.0.0.1:${port}` };
}

afterEach(async () => {
  while (servers.length > 0) {
    const s = servers.pop();
    if (s) await new Promise<void>((resolve) => s.close(() => resolve()));
  }
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  }
});

const START_FEN = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

describe('AI Routes (/api/ai/*)', () => {
  it('returns disabled/unconfigured cleanly and rejects coach calls with 503', async () => {
    const store = new AiConfigStore(makeTempFile(), {});
    const fakeClient: VertexTextGenerator = {
      async generate() {
        throw new Error('Should not be called when unconfigured');
      },
    };
    const { baseUrl } = await startTestApp(new AiCoachService(store, fakeClient));

    const statusRes = await fetch(`${baseUrl}/api/ai/status`);
    expect(statusRes.status).toBe(200);
    const status = (await statusRes.json()) as { configured: boolean; available: boolean };
    expect(status.configured).toBe(false);
    expect(status.available).toBe(false);

    const coachRes = await fetch(`${baseUrl}/api/ai/coach`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'explain-move', context: { fen: START_FEN, playedSan: 'e4' } }),
    });
    expect(coachRes.status).toBe(503);
    const errBody = (await coachRes.json()) as { code: string };
    expect(errBody.code).toBe('unconfigured');
  });

  it('updates config, tests connection, and runs explain-move, hint, review-summary and chat', async () => {
    const store = new AiConfigStore(makeTempFile(), {});
    const seenPrompts: VertexGenerateRequest[] = [];
    const fakeClient: VertexTextGenerator = {
      async generate(cfg, req) {
        seenPrompts.push(req);
        return { text: `Réponse pédagogique (${cfg.model})`, model: cfg.model, latencyMs: 12 };
      },
    };
    const { baseUrl } = await startTestApp(new AiCoachService(store, fakeClient));

    // Configure via PATCH
    const patchRes = await fetch(`${baseUrl}/api/ai/config`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project: 'demo-chess-project', location: 'global', model: 'gemini-4-neon' }),
    });
    expect(patchRes.status).toBe(200);
    const patched = (await patchRes.json()) as { available: boolean; effectiveAuth: string; model: string };
    expect(patched.available).toBe(true);
    expect(patched.effectiveAuth).toBe('adc');
    expect(patched.model).toBe('gemini-4-neon');

    // Test connection
    const testRes = await fetch(`${baseUrl}/api/ai/test`, { method: 'POST' });
    expect(testRes.status).toBe(200);
    const testJson = (await testRes.json()) as { ok: boolean; model: string };
    expect(testJson.ok).toBe(true);
    expect(testJson.model).toBe('gemini-4-neon');

    // Hint anti-spoiler
    const hintRes = await fetch(`${baseUrl}/api/ai/coach`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'hint',
        context: {
          fen: START_FEN,
          hiddenSolutionSan: 'Nf6',
          puzzleThemes: ['fork'],
          hintLevel: 1,
        },
      }),
    });
    expect(hintRes.status).toBe(200);
    expect(seenPrompts[seenPrompts.length - 1]?.systemInstruction).toContain('ANTI-SPOILER');

    // Review summary
    const revRes = await fetch(`${baseUrl}/api/ai/coach`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'review-summary',
        context: {
          totalPlies: 42,
          whiteAccuracy: 84.2,
          blackAccuracy: 79.1,
          turningPoints: [{ moveLabel: '14.', playedSan: 'Bxf7+', classification: 'blunder', bestSan: 'O-O' }],
        },
      }),
    });
    expect(revRes.status).toBe(200);

    // Chat
    const chatRes = await fetch(`${baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        context: { fen: START_FEN },
        messages: [{ role: 'user', text: 'Quel est le plan des Noirs ici ?' }],
      }),
    });
    expect(chatRes.status).toBe(200);
    const chatJson = (await chatRes.json()) as { reply: string };
    expect(chatJson.reply).toContain('Réponse pédagogique');
  });

  it('rejects invalid FEN and records lastErrorCode on offline failure', async () => {
    const store = new AiConfigStore(makeTempFile(), { GOOGLE_CLOUD_PROJECT: 'demo-proj' });
    const offlineClient: VertexTextGenerator = {
      async generate() {
        throw new AiServiceError('offline', 'Pas de réseau', 503);
      },
    };
    const { baseUrl } = await startTestApp(new AiCoachService(store, offlineClient));

    const badFen = await fetch(`${baseUrl}/api/ai/coach`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'explain-move', context: { fen: 'not-a-fen' } }),
    });
    expect(badFen.status).toBe(400);

    const offlineRes = await fetch(`${baseUrl}/api/ai/coach`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'explain-move', context: { fen: START_FEN } }),
    });
    expect(offlineRes.status).toBe(503);

    const status = (await (await fetch(`${baseUrl}/api/ai/status`)).json()) as { lastErrorCode: string | null };
    expect(status.lastErrorCode).toBe('offline');
  });

  it('analyzes full game history and current position on demand using configured model with 90s timeout', async () => {
    const store = new AiConfigStore(makeTempFile(), {
      GOOGLE_CLOUD_PROJECT: 'demo-proj',
      VERTEX_MODEL: 'gemini-4-neon',
    });
    const seenCalls: Array<{
      model: string;
      promptText: string;
      thinkingLevel?: string;
      timeoutMs?: number;
      maxOutputTokens: number;
    }> = [];
    const client: VertexTextGenerator = {
      async generate(cfg, req) {
        const model = req.modelOverride ?? cfg.model;
        seenCalls.push({
          model,
          promptText: req.contents[0]?.text ?? '',
          thinkingLevel: req.thinkingLevel,
          timeoutMs: req.timeoutMs,
          maxOutputTokens: req.maxOutputTokens,
        });
        return { text: 'Analyse complète depuis le coup 1.', model, latencyMs: 18 };
      },
    };
    const { baseUrl } = await startTestApp(new AiCoachService(store, client));

    const res = await fetch(`${baseUrl}/api/ai/coach`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'live-commentary',
        context: {
          fen: START_FEN,
          playedSan: 'Nc6',
          bestSan: 'Bb5',
          evalAfterText: '+0.25',
          gameMovesSan: ['e4', 'e5', 'Nf3', 'Nc6'],
        },
      }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { model: string; text: string };
    expect(body.model).toBe('gemini-4-neon');
    expect(seenCalls).toHaveLength(1);
    expect(seenCalls[0]?.model).toBe('gemini-4-neon');
    expect(seenCalls[0]?.thinkingLevel).toBe('LOW');
    expect(seenCalls[0]?.timeoutMs).toBe(90_000);
    expect(seenCalls[0]?.maxOutputTokens).toBe(2048);
    expect(seenCalls[0]?.promptText).toContain('FEN actuelle');
    expect(seenCalls[0]?.promptText).toContain('Historique complet de la partie : 1. e4 e5 2. Nf3 Nc6');
  });

  it('does not record lastErrorCode timeout when a live-commentary request is superseded/aborted', async () => {
    const store = new AiConfigStore(makeTempFile(), { GOOGLE_CLOUD_PROJECT: 'demo-proj' });
    let resolveFirstStarted: (() => void) | null = null;
    const firstStarted = new Promise<void>((r) => {
      resolveFirstStarted = r;
    });
    const client: VertexTextGenerator = {
      async generate(cfg, req) {
        if (req.contents[0]?.text.includes('Dernier coup joué : e4')) {
          resolveFirstStarted?.();
          return new Promise((_resolve, reject) => {
            req.abortSignal?.addEventListener('abort', () => reject(new AiRequestAbortedError()), { once: true });
          });
        }
        return { text: 'Réponse sicilienne.', model: req.modelOverride ?? cfg.model, latencyMs: 10 };
      },
    };
    const { baseUrl } = await startTestApp(new AiCoachService(store, client));

    const firstReq = fetch(`${baseUrl}/api/ai/coach`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'live-commentary', context: { fen: START_FEN, playedSan: 'e4' } }),
    });
    await firstStarted;

    const secondRes = await fetch(`${baseUrl}/api/ai/coach`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'live-commentary', context: { fen: START_FEN, playedSan: 'c5' } }),
    });
    expect(secondRes.status).toBe(200);

    const firstRes = await firstReq;
    expect(firstRes.status).toBe(499);

    const status = (await (await fetch(`${baseUrl}/api/ai/status`)).json()) as { lastErrorCode: string | null };
    expect(status.lastErrorCode).toBeNull();
  });
});
