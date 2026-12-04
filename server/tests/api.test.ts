import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import { createServer } from '../src/index';
import type { ServerMessage } from '@rcg/shared';

const here = path.dirname(fileURLToPath(import.meta.url));
let server: Server;
let base: string;
let wrapper: string;

beforeAll(async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rcg-'));
  // wrapper exécutable : lance le faux moteur via node
  wrapper = path.join(dataDir, 'fake-engine.sh');
  fs.writeFileSync(wrapper, `#!/bin/sh\nexec "${process.execPath}" "${path.join(here, 'fakeUciEngine.mjs')}"\n`, { mode: 0o755 });
  server = createServer(dataDir);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => { server.close(); });

const post = (p: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(`http://${base}/api${p}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

describe('API + WS', () => {
  it('refuse une origine non locale', async () => {
    const r = await fetch(`http://${base}/api/engines`, { headers: { origin: 'http://evil.example' } });
    expect(r.status).toBe(403);
  });
  it('refuse un binaire inexistant', async () => {
    const r = await post('/engines', { name: 'x', binaryPath: '/nonexistent/bin' });
    expect(r.status).toBe(400);
  });
  it('crée une personnalité vide puis la relit', async () => {
    const created = await (await post('/engines', { name: 'Fake2', binaryPath: wrapper })).json() as { id: string };
    const put = (file: string, content: unknown) => fetch(`http://${base}/api/engines/${created.id}/personalities/${file}`, {
      method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ content, target: 'app' }),
    });
    expect((await put('vide.txt', '')).status).toBe(204);
    expect((await put('bad.txt', 42)).status).toBe(400);
    expect((await put('..%2Fevil.txt', 'x')).status).toBe(400);
    const list = await (await fetch(`http://${base}/api/engines/${created.id}/personalities`)).json() as Array<{ fileName: string }>;
    expect(list.map((f) => f.fileName)).toContain('vide.txt');
  });
  it('enregistre, inspecte et joue via WebSocket', async () => {
    const created = await (await post('/engines', { name: 'Fake', binaryPath: wrapper })).json() as { id: string };
    const insp = await (await post(`/engines/${created.id}/inspect`, {})).json() as { identity: { name: string } };
    expect(insp.identity.name).toBe('FakeEngine 1.0');

    const ws = new WebSocket(`ws://${base}/ws`);
    const msgs: ServerMessage[] = [];
    ws.on('message', (d) => msgs.push(JSON.parse(d.toString()) as ServerMessage));
    await new Promise((r) => ws.once('open', r));
    const waitFor = async (t: string) => {
      for (let i = 0; i < 100; i++) { const m = msgs.find((x) => x.type === t); if (m) return m; await new Promise((r) => setTimeout(r, 30)); }
      throw new Error('timeout ' + t);
    };
    ws.send(JSON.stringify({ type: 'engine.start', role: 'white', engineId: created.id, options: { OwnAttack: '150' } }));
    await waitFor('engine.ready');
    ws.send(JSON.stringify({ type: 'engine.go', role: 'white', fen: 'startpos', moves: [], go: { movetime: 50 } }));
    expect(await waitFor('engine.bestmove')).toMatchObject({ move: 'e2e4' });
    ws.send(JSON.stringify({ type: 'engine.start', role: 'black', engineId: created.id, options: { Bogus: '1' } }));
    expect(await waitFor('engine.error')).toMatchObject({ message: expect.stringContaining('Option inconnue') });
    ws.close();
  });
});
