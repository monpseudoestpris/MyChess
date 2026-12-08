import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { afterEach, describe, expect, it } from 'vitest';
import { createApiRouter, localOnly } from '../src/routes/apiRouter';
import { EngineStore } from '../src/storage/engineStore';
import { BookStore } from '../src/storage/bookStore';
import { EngineInstallerService } from '../src/engines/engineInstaller';

const servers: http.Server[] = [];
const tmpDirs: string[] = [];

async function startTestServer(): Promise<{ baseUrl: string; root: string }> {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mychess-inst-api-'));
  tmpDirs.push(root);
  const store = new EngineStore(path.join(root, 'engines.json'));
  const bookStore = new BookStore(path.join(root, 'books.json'));
  const installer = new EngineInstallerService(store, path.join(root, 'engines'), bookStore);
  const app = express();
  app.use('/api', localOnly, createApiRouter(store, path.join(root, 'personalities'), undefined, undefined, undefined, bookStore, undefined, undefined, installer));
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  servers.push(server);
  const addr = server.address() as AddressInfo;
  return { baseUrl: `http://127.0.0.1:${addr.port}`, root };
}

afterEach(async () => {
  for (const s of servers.splice(0)) {
    await new Promise<void>((resolve) => s.close(() => resolve()));
  }
  for (const d of tmpDirs.splice(0)) {
    fs.rmSync(d, { recursive: true, force: true });
  }
});

describe('API /api/engines/install', () => {
  it('retourne le snapshot complet avec les 4 moteurs et le dossier par défaut', async () => {
    const { baseUrl, root } = await startTestServer();
    const res = await fetch(`${baseUrl}/api/engines/install/status`);
    expect(res.status).toBe(200);
    const data = (await res.json()) as { defaultInstallDir: string; catalog: Array<{ id: string }> };
    expect(data.defaultInstallDir).toBe(path.join(root, 'engines'));
    expect(data.catalog.map((c) => c.id)).toEqual(['stockfish', 'rodent4', 'rodent5', 'lc0']);
  });

  it('rejette un engineId inconnu ou un installDir système interdit', async () => {
    const { baseUrl } = await startTestServer();
    const badEngine = await fetch(`${baseUrl}/api/engines/install`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ engineId: 'evil-engine' }),
    });
    expect(badEngine.status).toBe(400);

    const badDir = await fetch(`${baseUrl}/api/engines/install`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ engineId: 'stockfish', installDir: '/etc/chess' }),
    });
    expect(badDir.status).toBe(400);
  });

  it('retourne cancelled:false quand aucune installation n’est en cours', async () => {
    const { baseUrl } = await startTestServer();
    const res = await fetch(`${baseUrl}/api/engines/install/lc0/cancel`, { method: 'POST' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ cancelled: false });
  });
});
