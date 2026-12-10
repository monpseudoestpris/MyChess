import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import WebSocket from 'ws';
import { createServer } from '../src/index';
import {
  extractHostname,
  isAllowedRequest,
  isPrivateIpv4,
  isPrivateIpv6,
  isPrivateOrLocalHost,
} from '../src/security/networkGuard';

function rawHttpRequest(
  port: number,
  reqPath: string,
  opts: { method?: string; headers?: Record<string, string>; body?: string } = {},
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        path: reqPath,
        method: opts.method ?? 'GET',
        headers: opts.headers,
      },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => { body += chunk; });
        res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }));
      },
    );
    req.on('error', reject);
    if (opts.body) req.write(opts.body);
    req.end();
  });
}

describe('networkGuard — validation hôtes et origines', () => {
  it('extrait correctement les noms d’hôte IPv4, IPv6 et DNS', () => {
    expect(extractHostname('192.168.1.42:3101')).toBe('192.168.1.42');
    expect(extractHostname('[::1]:3101')).toBe('::1');
    expect(extractHostname('[fd12::1]:3101')).toBe('fd12::1');
    expect(extractHostname('mychess.local:3101')).toBe('mychess.local');
    expect(extractHostname('evil.com/path')).toBeNull();
    expect(extractHostname('192.168.1.1:99999')).toBeNull();
  });

  it('distingue les IP privées RFC 1918 des IP publiques et link-local cloud', () => {
    expect(isPrivateIpv4('127.0.0.1')).toBe(true);
    expect(isPrivateIpv4('10.0.0.5')).toBe(true);
    expect(isPrivateIpv4('172.16.0.1')).toBe(true);
    expect(isPrivateIpv4('172.31.255.254')).toBe(true);
    expect(isPrivateIpv4('192.168.1.42')).toBe(true);

    expect(isPrivateIpv4('172.15.0.1')).toBe(false);
    expect(isPrivateIpv4('172.32.0.1')).toBe(false);
    expect(isPrivateIpv4('169.254.169.254')).toBe(false);
    expect(isPrivateIpv4('8.8.8.8')).toBe(false);
    expect(isPrivateIpv4('010.0.0.1')).toBe(false);
  });

  it('accepte IPv6 loopback et ULA et rejette les adresses publiques', () => {
    expect(isPrivateIpv6('::1')).toBe(true);
    expect(isPrivateIpv6('fd12:3456::1')).toBe(true);
    expect(isPrivateIpv6('::ffff:192.168.1.10')).toBe(true);
    expect(isPrivateIpv6('::ffff:8.8.8.8')).toBe(false);
    expect(isPrivateIpv6('2001:4860:4860::8888')).toBe(false);
  });

  it('applique les règles Host + Same-Origin en mode LAN', () => {
    expect(isPrivateOrLocalHost('192.168.1.25:3101')).toBe(true);
    expect(isPrivateOrLocalHost('poste-salon.local:3101')).toBe(true);
    expect(isPrivateOrLocalHost('chess.home:3101', ['chess.home'])).toBe(true);
    expect(isPrivateOrLocalHost('evil.example:3101')).toBe(false);

    expect(isAllowedRequest('192.168.1.25:3101', 'http://192.168.1.25:3101', { mode: 'lan' })).toBe(true);
    expect(isAllowedRequest('192.168.1.25:3101', 'http://192.168.1.99:3101', { mode: 'lan' })).toBe(false);
    expect(isAllowedRequest('192.168.1.25:3101', 'http://evil.example', { mode: 'lan' })).toBe(false);
    expect(isAllowedRequest('192.168.1.25:3101', undefined, { mode: 'local' })).toBe(false);
  });
});

describe('Serveur LAN + PIN optionnel + service statique', () => {
  let server: http.Server;
  let port: number;
  let tmpRoot: string;

  beforeAll(async () => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'mychess-lan-'));
    const dataDir = path.join(tmpRoot, 'data');
    const staticDir = path.join(tmpRoot, 'dist');
    fs.mkdirSync(staticDir, { recursive: true });
    fs.writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html><html><body>MyChess LAN</body></html>');

    server = createServer(dataDir, {
      mode: 'lan',
      allowedHosts: ['chess.home'],
      pin: '246810',
      staticDir,
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    port = (server.address() as AddressInfo).port;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('sert index.html pour un Host LAN valide et rejette un Host externe', async () => {
    const ok = await rawHttpRequest(port, '/', { headers: { host: `192.168.1.42:${port}` } });
    expect(ok.status).toBe(200);
    expect(ok.body).toContain('MyChess LAN');

    const custom = await rawHttpRequest(port, '/apprendre', { headers: { host: `chess.home:${port}` } });
    expect(custom.status).toBe(200);
    expect(custom.body).toContain('MyChess LAN');

    const denied = await rawHttpRequest(port, '/', { headers: { host: 'evil.example' } });
    expect(denied.status).toBe(403);
  });

  it('protège /api et /ws derrière le code PIN avec cookie HttpOnly', async () => {
    const lanHost = `192.168.1.42:${port}`;
    const lanOrigin = `http://${lanHost}`;

    const statusBefore = await rawHttpRequest(port, '/api/auth/status', { headers: { host: lanHost } });
    expect(statusBefore.status).toBe(200);
    expect(JSON.parse(statusBefore.body)).toEqual({ pinRequired: true, authenticated: false });

    const blockedApi = await rawHttpRequest(port, '/api/engines', { headers: { host: lanHost } });
    expect(blockedApi.status).toBe(401);

    const blockedWs = await new Promise<number>((resolve) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, {
        headers: { host: lanHost, origin: lanOrigin },
      });
      ws.on('unexpected-response', (_req, res) => resolve(res.statusCode ?? 0));
      ws.on('open', () => { ws.close(); resolve(101); });
    });
    expect(blockedWs).toBe(401);

    const wrongPin = await rawHttpRequest(port, '/api/auth/unlock', {
      method: 'POST',
      headers: { host: lanHost, origin: lanOrigin, 'content-type': 'application/json' },
      body: JSON.stringify({ pin: '000000' }),
    });
    expect(wrongPin.status).toBe(401);

    const crossOriginUnlock = await rawHttpRequest(port, '/api/auth/unlock', {
      method: 'POST',
      headers: { host: lanHost, origin: 'http://evil.example', 'content-type': 'application/json' },
      body: JSON.stringify({ pin: '246810' }),
    });
    expect(crossOriginUnlock.status).toBe(403);

    const unlock = await rawHttpRequest(port, '/api/auth/unlock', {
      method: 'POST',
      headers: { host: lanHost, origin: lanOrigin, 'content-type': 'application/json' },
      body: JSON.stringify({ pin: '246810' }),
    });
    expect(unlock.status).toBe(200);
    const setCookie = unlock.headers['set-cookie']?.[0] ?? '';
    expect(setCookie).toContain('mychess_pin=');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Strict');
    const cookiePair = setCookie.split(';')[0] ?? '';
    expect(cookiePair).toMatch(/^mychess_pin=/);

    const allowedApi = await rawHttpRequest(port, '/api/engines', {
      headers: { host: lanHost, cookie: cookiePair },
    });
    expect(allowedApi.status).toBe(200);

    const allowedWs = await new Promise<boolean>((resolve) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, {
        headers: { host: lanHost, origin: lanOrigin, cookie: cookiePair },
      });
      ws.on('open', () => { ws.close(); resolve(true); });
      ws.on('error', () => resolve(false));
    });
    expect(allowedWs).toBe(true);
  });
});
