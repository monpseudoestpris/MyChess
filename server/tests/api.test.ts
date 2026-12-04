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
  it('applique la personnalité sans filtrer pour Rodent, avec filtre pour un moteur générique', async () => {
    const run = async (dialect: string) => {
      const eng = await (await post('/engines', { name: `E-${dialect}`, binaryPath: wrapper, dialect })).json() as { id: string };
      await fetch(`http://${base}/api/engines/${eng.id}/personalities/hidden-${dialect}.txt`, {
        method: 'PUT', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ content: 'setoption name SecretParam value 5\nsetoption name OwnAttack value 150\n', target: 'app' }),
      });
      const ws = new WebSocket(`ws://${base}/ws`);
      const logs: string[] = [];
      let ready = false;
      ws.on('message', (d) => {
        const m = JSON.parse(d.toString()) as ServerMessage;
        if (m.type === 'engine.log') logs.push(m.line);
        if (m.type === 'engine.ready') ready = true;
      });
      await new Promise((r) => ws.once('open', r));
      ws.send(JSON.stringify({ type: 'engine.start', role: 'white', engineId: eng.id, options: {}, personality: `hidden-${dialect}.txt` }));
      for (let i = 0; i < 100 && !ready; i++) await new Promise((r) => setTimeout(r, 30));
      ws.close();
      return logs;
    };
    const rodent = await run('rodent4');
    expect(rodent).toContain('setoption name SecretParam value 5');
    const generic = await run('generic-uci');
    expect(generic).not.toContain('setoption name SecretParam value 5');
    expect(generic).toContain('# option ignorée : SecretParam');
    expect(generic).toContain('setoption name OwnAttack value 150');
  });
  it('modifie le type d\'un moteur (PATCH) et refuse un type invalide', async () => {
    const eng = await (await post('/engines', { name: 'P', binaryPath: wrapper })).json() as { id: string };
    const patch = (body: unknown) => fetch(`http://${base}/api/engines/${eng.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const ok = await patch({ dialect: 'rodent5', allOptions: true });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ dialect: 'rodent5', allOptions: true });
    expect((await patch({ dialect: 'evil' })).status).toBe(400);
  });
  it('applique une personnalité en ligne (mode aléatoire), borne les valeurs et refuse le non-numérique', async () => {
    const eng = await (await post('/engines', { name: 'Rnd', binaryPath: wrapper, dialect: 'rodent4' })).json() as { id: string };
    const session = async (extra: Record<string, unknown>) => {
      const ws = new WebSocket(`ws://${base}/ws`);
      const msgs: ServerMessage[] = [];
      ws.on('message', (d) => msgs.push(JSON.parse(d.toString()) as ServerMessage));
      await new Promise((r) => ws.once('open', r));
      ws.send(JSON.stringify({ type: 'engine.start', role: 'black', engineId: eng.id, ...extra }));
      for (let i = 0; i < 100 && !msgs.some((m) => m.type === 'engine.ready' || m.type === 'engine.error'); i++) await new Promise((r) => setTimeout(r, 30));
      ws.close();
      return msgs;
    };
    const ok = await session({ options: { Hash: '99999' }, personalityText: '; x\nsetoption name SecretParam value 7\n' });
    const logs = ok.flatMap((m) => (m.type === 'engine.log' ? [m.line] : []));
    expect(logs).toContain('setoption name SecretParam value 7');
    expect(logs).toContain('setoption name Hash value 1024');
    const bad = await session({ options: { Hash: 'abc' } });
    expect(bad.find((m) => m.type === 'engine.error')).toMatchObject({ message: expect.stringContaining('invalide') });
    const huge = await session({ options: {}, personalityText: 'x'.repeat(40 * 1024) });
    expect(huge.find((m) => m.type === 'engine.error')).toBeDefined();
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
