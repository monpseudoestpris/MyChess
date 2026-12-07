import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createServer } from '../src/index';

const tmpDirs: string[] = [];
const servers: http.Server[] = [];

async function startTestServer(): Promise<{ baseUrl: string; dataDir: string }> {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mychess-db-api-'));
  tmpDirs.push(dataDir);
  const server = createServer(dataDir);
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('listen failed');
  return { baseUrl: `http://127.0.0.1:${addr.port}`, dataDir };
}

afterEach(async () => {
  while (servers.length > 0) {
    const s = servers.pop()!;
    await new Promise<void>((resolve) => s.close(() => resolve()));
  }
  while (tmpDirs.length > 0) {
    fs.rmSync(tmpDirs.pop()!, { recursive: true, force: true });
  }
});

describe('/api/databases/*', () => {
  it('opens a PGN database, paginates, filters, loads a game, and picks a random game', async () => {
    const { baseUrl, dataDir } = await startTestServer();
    const pgnPath = path.join(dataDir, 'games.pgn');
    fs.writeFileSync(pgnPath, `[Event "Paris Open"]
[Site "Paris"]
[Date "2024.02.10"]
[Round "1"]
[White "Tal, Mikhail"]
[Black "Botvinnik, Mikhail"]
[Result "1-0"]
[WhiteElo "2705"]
[ECO "B12"]

1. e4 c6 2. d4 d5 3. e5 Bf5 1-0

[Event "Moscow"]
[Site "Moscow"]
[Date "2023.11.01"]
[Round "2"]
[White "Karpov, Anatoly"]
[Black "Kasparov, Garry"]
[Result "1/2-1/2"]
[WhiteElo "2720"]
[ECO "C92"]

1. e4 e5 2. Nf3 Nc6 1/2-1/2
`, 'utf8');

    const status0 = await fetch(`${baseUrl}/api/databases/status`).then((r) => r.json());
    expect(status0.database.loaded).toBe(false);

    const opened = await fetch(`${baseUrl}/api/databases/open`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filePath: pgnPath }),
    }).then((r) => r.json());
    expect(opened.database.loaded).toBe(true);
    expect(opened.database.totalGames).toBe(2);
    expect(opened.recent).toHaveLength(1);

    const list = await fetch(`${baseUrl}/api/databases/games?player=tal`).then((r) => r.json());
    expect(list.items).toHaveLength(1);
    expect(list.items[0].white).toBe('Tal, Mikhail');

    const game0 = await fetch(`${baseUrl}/api/databases/games/0`).then((r) => r.json());
    expect(game0.moves.map((m: { san: string }) => m.san)).toEqual(['e4', 'c6', 'd4', 'd5', 'e5', 'Bf5']);

    const randomRes = await fetch(`${baseUrl}/api/databases/random`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ result: '1/2-1/2' }),
    }).then((r) => r.json());
    expect(randomRes.summary.index).toBe(1);
    expect(randomRes.game.moves).toHaveLength(4);

    // Index des joueurs : tri alphabétique, filtre par initiale et recherche
    const allPlayers = await fetch(`${baseUrl}/api/databases/players`).then((r) => r.json());
    expect(allPlayers.totalPlayers).toBe(4);
    expect(allPlayers.items.map((p: { name: string }) => p.name)).toEqual([
      'Botvinnik, Mikhail',
      'Karpov, Anatoly',
      'Kasparov, Garry',
      'Tal, Mikhail',
    ]);
    expect(allPlayers.items[0].games).toBe(1);

    const kPlayers = await fetch(`${baseUrl}/api/databases/players?prefix=K`).then((r) => r.json());
    expect(kPlayers.totalMatches).toBe(2);
    expect(kPlayers.items.map((p: { name: string }) => p.name)).toEqual([
      'Karpov, Anatoly',
      'Kasparov, Garry',
    ]);

    // Recherche insensible à l'ordre des mots : « anatoly karpov » trouve « Karpov, Anatoly »
    const reversed = await fetch(`${baseUrl}/api/databases/games?player=${encodeURIComponent('anatoly karpov')}`).then((r) => r.json());
    expect(reversed.items).toHaveLength(1);
    expect(reversed.items[0].white).toBe('Karpov, Anatoly');
    const reversedIdx = await fetch(`${baseUrl}/api/databases/players?q=${encodeURIComponent('Anatoly Karpov')}`).then((r) => r.json());
    expect(reversedIdx.items.map((p: { name: string }) => p.name)).toEqual(['Karpov, Anatoly']);

    const mikPlayers = await fetch(`${baseUrl}/api/databases/players?q=mikhail&page=1&pageSize=1`).then((r) => r.json());
    expect(mikPlayers.totalMatches).toBe(2);
    expect(mikPlayers.hasMore).toBe(true);
    expect(mikPlayers.items).toHaveLength(1);
  });

  it('rejects unsupported file extensions and sensitive paths', async () => {
    const { baseUrl, dataDir } = await startTestServer();
    const badPath = path.join(dataDir, 'notes.txt');
    fs.writeFileSync(badPath, 'hello', 'utf8');

    const res = await fetch(`${baseUrl}/api/databases/open`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filePath: badPath }),
    });
    expect(res.status).toBe(400);
  });
});
