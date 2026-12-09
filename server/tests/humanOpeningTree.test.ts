import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import type { HumanOpeningTreeResponse } from '@rcg/shared';
import { createServer } from '../src/index';

let server: Server;
let base: string;
let tmpDir: string;
let pgnPath: string;

beforeAll(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rcg-optree-'));
  pgnPath = path.join(tmpDir, 'club_sample.pgn');

  const games: string[] = [];
  // 8 parties 1400-1900 où 1.e4 e5 2.Nf3 Nc6 gagne pour Noirs/équilibre, et 4 parties où 2...f6?? (Damiano) perd à 100 %
  for (let i = 0; i < 8; i++) {
    games.push([
      '[Event "Club"]',
      '[White "Alice"]',
      '[Black "Bob"]',
      '[WhiteElo "1620"]',
      '[BlackElo "1680"]',
      '[ECO "C44"]',
      '[Result "0-1"]',
      '',
      '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. d3 Bc5 0-1',
    ].join('\n'));
  }
  for (let i = 0; i < 4; i++) {
    games.push([
      '[Event "Club"]',
      '[White "Alice"]',
      '[Black "Patzer"]',
      '[WhiteElo "1550"]',
      '[BlackElo "1520"]',
      '[ECO "C40"]',
      '[Result "1-0"]',
      '',
      '1. e4 e5 2. Nf3 f6 3. Nxe5 fxe5 4. Qh5+ Ke7 1-0',
    ].join('\n'));
  }
  // 3 parties de Grands Maîtres (> 2500) qui doivent être exclues par maxElo=1900
  for (let i = 0; i < 3; i++) {
    games.push([
      '[Event "Elite"]',
      '[White "GM1"]',
      '[Black "GM2"]',
      '[WhiteElo "2720"]',
      '[BlackElo "2740"]',
      '[ECO "B90"]',
      '[Result "1/2-1/2"]',
      '',
      '1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 1/2-1/2',
    ].join('\n'));
  }

  fs.writeFileSync(pgnPath, games.join('\n\n') + '\n');

  server = createServer(tmpDir);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

afterAll(() => {
  server.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('HumanOpeningTree & filtre maxElo (/api/databases/opening-tree)', () => {
  it('filtre par tranche Elo 1400-1900, calcule les fréquences humaines et détecte le nœud critique Damiano (2...Nc6 vs 2...f6)', async () => {
    const openRes = await fetch(`${base}/databases/open`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ filePath: pgnPath }),
    });
    expect(openRes.status).toBe(200);

    const treeRes = await fetch(`${base}/databases/opening-tree`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ minElo: 1400, maxElo: 1900, maxPlies: 12 }),
    });
    expect(treeRes.status).toBe(200);
    const tree = (await treeRes.json()) as HumanOpeningTreeResponse;

    // Seules les 12 parties [1400, 1900] sont retenues (les 3 parties 2700+ sont exclues)
    expect(tree.sampledGames).toBe(12);

    const startNode = tree.positions['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -'];
    expect(startNode?.totalGames).toBe(12);
    expect(startNode?.moves[0]?.uci).toBe('e2e4');
    expect(startNode?.moves[0]?.sharePct).toBe(100);

    // Nœud critique après 1.e4 e5 2.Nf3 : 2...Nc6 (100% score Noir) vs 2...f6 (0% score Noir => chute 100%)
    expect(tree.criticalNodes.length).toBeGreaterThanOrEqual(1);
    const damiano = tree.criticalNodes.find((n) => n.ply === 3);
    expect(damiano).toBeDefined();
    expect(damiano?.bestPopularMove.uci).toBe('b8c6');
    expect(damiano?.trapSecondMove.uci).toBe('f7f6');
    expect(damiano?.scoreDropPct).toBeGreaterThanOrEqual(80);
  });
});
