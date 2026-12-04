import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { computeEloUpdate, pickOpponentElo } from '@rcg/shared';
import { createServer } from '../src/index';
import { ProfileStore } from '../src/storage/profileStore';
import { proposeOpponent } from '../src/competition/matchmaker';

const dirs: string[] = [];
const mkTmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'rcg-comp-')); dirs.push(d); return d; };
afterEach(() => { for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true }); });

describe('competition domain & Elo', () => {
  it('computeEloUpdate applique la formule FIDE et le facteur K', () => {
    const win = computeEloUpdate({ playerElo: 1200, opponentElo: 1280, outcome: 'win', gamesPlayed: 0 });
    expect(win.kFactor).toBe(40);
    expect(win.delta).toBeGreaterThan(20);
    expect(win.newElo).toBe(1200 + win.delta);

    const draw = computeEloUpdate({ playerElo: 1200, opponentElo: 1280, outcome: 'draw', gamesPlayed: 5 });
    expect(draw.delta).toBeGreaterThan(0);

    const loss = computeEloUpdate({ playerElo: 1200, opponentElo: 1280, outcome: 'loss', gamesPlayed: 5 });
    expect(loss.delta).toBeLessThan(0);
    expect(Math.abs(loss.delta)).toBeLessThan(win.delta);

    const veteran = computeEloUpdate({ playerElo: 2450, opponentElo: 2500, outcome: 'win', gamesPlayed: 40 });
    expect(veteran.kFactor).toBe(10);
  });

  it('pickOpponentElo propose toujours un adversaire un peu plus fort', () => {
    for (const playerElo of [600, 1200, 1850, 2750]) {
      for (const r of [0, 0.5, 0.999]) {
        const opp = pickOpponentElo(playerElo, 800, 2800, () => r);
        expect(opp).toBeGreaterThan(playerElo);
        expect(opp).toBeLessThanOrEqual(2800);
      }
    }
    expect(pickOpponentElo(2800, 800, 2800, () => 0.5)).toBe(2800);
  });

  it('proposeOpponent sélectionne moteur, personnalité et couleur', () => {
    expect(() => proposeOpponent([], () => [], 1200)).toThrow();
    const opp = proposeOpponent(
      [{ id: 'e1', name: 'Rodent', binaryPath: '/bin/true', args: [], dialect: 'rodent4' }],
      () => [{ fileName: 'tal.txt', origin: 'app' }],
      1350,
      () => 0.25,
    );
    expect(opp.engineId).toBe('e1');
    expect(opp.personality).toBe('tal.txt');
    expect(opp.displayName).toBe('Rodent · tal');
    expect(opp.elo).toBeGreaterThan(1350);
    expect(opp.playerColor).toBe('w');
  });
});

describe('ProfileStore & API compétition', () => {
  it('persiste le profil et recalcule le Elo via HTTP', async () => {
    const dir = mkTmp();
    const store = new ProfileStore(path.join(dir, 'profile.json'));
    expect(store.get().elo).toBe(1200);

    const srv = createServer(dir);
    await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
    const port = (srv.address() as AddressInfo).port;
    const base = `http://127.0.0.1:${port}/api`;
    try {
      const p1 = await fetch(`${base}/profile`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Alice', elo: 1400 }),
      }).then((r) => r.json() as Promise<{ name: string; elo: number }>);
      expect(p1.name).toBe('Alice');
      expect(p1.elo).toBe(1400);

      const fakeEngine = path.join(path.dirname(new URL(import.meta.url).pathname), 'fakeUciEngine.mjs');
      const wrapper = path.join(dir, 'fake-engine.sh');
      fs.writeFileSync(wrapper, `#!/bin/sh\nexec "${process.execPath}" "${fakeEngine}"\n`, { mode: 0o755 });
      const addRes = await fetch(`${base}/engines`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Fake', binaryPath: wrapper }),
      });
      expect(addRes.status).toBe(201);

      const opp = await fetch(`${base}/competition/propose`, { method: 'POST' })
        .then((r) => r.json() as Promise<{ engineId: string; displayName: string; elo: number; playerColor: 'w' | 'b' }>);
      expect(opp.elo).toBeGreaterThan(1400);

      const res = await fetch(`${base}/competition/result`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          opponentName: opp.displayName,
          opponentElo: opp.elo,
          engineId: opp.engineId,
          playerColor: opp.playerColor,
          result: opp.playerColor === 'w' ? '1-0' : '0-1',
          outcome: 'win',
        }),
      }).then((r) => r.json() as Promise<{ profile: { elo: number; wins: number; gamesPlayed: number }; update: { delta: number } }>);
      expect(res.update.delta).toBeGreaterThan(0);
      expect(res.profile.elo).toBe(1400 + res.update.delta);
      expect(res.profile.wins).toBe(1);
      expect(res.profile.gamesPlayed).toBe(1);

      // Détection Stockfish : retourne found:true si un moteur Stockfish est enregistré
      await fetch(`${base}/engines`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Stockfish 17', binaryPath: wrapper }),
      });
      const sf = await fetch(`${base}/engines/detect-stockfish`, { method: 'POST' })
        .then((r) => r.json() as Promise<{ found: boolean; engine?: { name: string } }>);
      expect(sf.found).toBe(true);
      expect(sf.engine?.name).toBe('Stockfish 17');
    } finally {
      srv.close();
    }
  });
});
