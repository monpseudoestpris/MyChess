import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { afterEach, describe, expect, it } from 'vitest';
import { AiConfigStore } from '../src/ai/aiConfigStore';
import { AiCoachService } from '../src/ai/aiCoachService';
import { AiServiceError, type VertexGenerateRequest, type VertexTextGenerator } from '../src/ai/vertexClient';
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
});
