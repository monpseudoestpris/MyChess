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

  it('proposeOpponent privilégie les personnalités officielles et fixe leur Elo exact', () => {
    const fakeMeta = {
      id: 'r4-07-bernard-meunier',
      fileName: 'r4-07-bernard-meunier.txt',
      dialect: 'rodent4' as const,
      name: 'Bernard Meunier',
      epithet: 'Le Bâtisseur de Pions',
      originLabel: 'Dijon, 61 ans',
      elo: 1230,
      league: 'club' as const,
      temperament: 'Méthodique et têtu',
      temperamentTag: 'positionnel' as const,
      portraitUrl: '/portraits/rodent4/r4-07-bernard-meunier.webp',
      quote: '« Chaque pion avancé ne recule jamais. »',
      bio: 'Bio.',
      weakness: 'Faiblesse.',
      favoriteOpenings: ['Colle', 'Slave'] as [string, string],
      metrics: { attack: 35, solidity: 80, complexity: 44, audacity: 28 },
    };
    const opp = proposeOpponent(
      [{ id: 'e1', name: 'Rodent', binaryPath: '/bin/true', args: [], dialect: 'rodent4' }],
      () => [{ fileName: fakeMeta.fileName, origin: 'app', official: true, meta: fakeMeta }],
      1200,
      () => 0.1,
    );
    expect(opp.elo).toBe(1230);
    expect(opp.displayName).toBe('Bernard Meunier');
    expect(opp.personalityMeta?.id).toBe(fakeMeta.id);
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

      const duelRes = await fetch(`${base}/profile/duel`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ personalityId: 'r4-01-marcel-lombard', outcome: 'win' }),
      });
      expect(duelRes.status).toBe(200);
      const duelProf = await duelRes.json() as { duels?: Record<string, { wins: number }> };
      expect(duelProf.duels?.['r4-01-marcel-lombard']?.wins).toBe(1);

      const enriched = await fetch(`${base}/competition/result`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          opponentName: 'Beth Harmon (12 ans)',
          opponentElo: 1480,
          engineId: opp.engineId,
          personality: 'r4-31-beth-harmon-12-ans.txt',
          playerColor: 'w',
          result: '1-0',
          outcome: 'win',
          mode: 'standard',
          movesCount: 24,
          openingName: 'Gambit de la Dame',
          pgn: '1. d4 d5 2. c4 e6 1-0',
        }),
      });
      expect(enriched.status).toBe(200);
      const enrichedJson = await enriched.json() as {
        record: { mode?: string; movesCount?: number; openingName?: string; pgn?: string };
      };
      expect(enrichedJson.record.mode).toBe('standard');
      expect(enrichedJson.record.movesCount).toBe(24);
      expect(enrichedJson.record.openingName).toBe('Gambit de la Dame');
      expect(enrichedJson.record.pgn).toContain('1. d4 d5');

      const badMode = await fetch(`${base}/competition/result`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          opponentName: 'X', opponentElo: 1200, engineId: opp.engineId,
          playerColor: 'w', result: '1-0', outcome: 'win', mode: 'invalide',
        }),
      });
      expect(badMode.status).toBe(400);

      const tooBigPgn = await fetch(`${base}/competition/result`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          opponentName: 'X', opponentElo: 1200, engineId: opp.engineId,
          playerColor: 'w', result: '1-0', outcome: 'win', pgn: 'x'.repeat(17_000),
        }),
      });
      expect(tooBigPgn.status).toBe(400);
    } finally {
      srv.close();
    }
  });

  it('conserve jusqu’à 200 parties dans l’historique du profil', () => {
    const dir = mkTmp();
    const store = new ProfileStore(path.join(dir, 'hist.json'));
    for (let i = 0; i < 205; i++) {
      store.recordMatch({
        opponentName: `Bot-${i}`,
        opponentElo: 1300,
        engineId: 'e1',
        playerColor: i % 2 === 0 ? 'w' : 'b',
        result: '1/2-1/2',
        outcome: 'draw',
        mode: 'standard',
      });
    }
    expect(store.get().history).toHaveLength(200);
    expect(store.get().history[0]?.opponentName).toBe('Bot-204');
    expect(store.get().gamesPlayed).toBe(205);
  });
});
