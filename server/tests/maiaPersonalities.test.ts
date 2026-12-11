import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { EngineConfig, ServerMessage } from '@rcg/shared';
import {
  MAIA_PERSONALITIES,
  findMaiaWeightFile,
  getMaiaSearchDirs,
  isLc0EngineUp,
  listAvailableMaiaPersonalities,
} from '../src/personalities/maiaPersonalities';
import { GYAL_PERSONALITIES } from '../src/personalities/gyalPersonalities';
import { EngineOrchestrator } from '../src/match/engineOrchestrator';
import { buildGoCommand } from '../src/uci/uciParser';

const tmpDirs: string[] = [];

function makeTmpDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mychess-maia-test-'));
  tmpDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const d of tmpDirs.splice(0)) {
    fs.rmSync(d, { recursive: true, force: true });
  }
});

describe('maiaPersonalities', () => {
  it('définit 11 personnalités Lc0/Maia (9 âges 1100–1900 + Leela T1 2900 MAX + Leela T3 3200 MAX)', () => {
    expect(MAIA_PERSONALITIES).toHaveLength(11);
    expect(MAIA_PERSONALITIES.map((p) => p.elo)).toEqual([1100, 1200, 1300, 1400, 1500, 1600, 1700, 1800, 1900, 2900, 3200]);
    for (const p of MAIA_PERSONALITIES) {
      expect(p.dialect).toBe('lc0');
      expect(p.collection).toBe('maia');
      expect(p.weightFileName).toMatch(/\.pb\.gz$/);
      const portraitAbs = path.resolve(__dirname, '../../web/public', p.portraitUrl.replace(/^\//, ''));
      expect(fs.existsSync(portraitAbs), p.portraitUrl).toBe(true);
      expect(fs.statSync(portraitAbs).size, p.portraitUrl).toBeGreaterThan(4096);
    }
  });

  it('n’expose aucune personnalité Maia si Lc0 n’est pas configuré ou pas exécutable', () => {
    const root = makeTmpDir();
    const nonExec = path.join(root, 'lc0');
    fs.writeFileSync(nonExec, '#!/bin/sh\n', { mode: 0o644 });
    const cfg: EngineConfig = { id: 'lc0-1', name: 'Lc0', binaryPath: nonExec, args: [], dialect: 'lc0' };

    expect(isLc0EngineUp(cfg)).toBe(false);
    expect(listAvailableMaiaPersonalities([cfg], root)).toEqual([]);
    expect(listAvailableMaiaPersonalities([], root)).toEqual([]);
  });

  it('n’expose que les personnalités Maia dont Lc0 est exécutable ET dont le fichier .pb.gz existe', () => {
    const root = makeTmpDir();
    const bin = path.join(root, 'engines', 'lc0', 'lc0');
    const weightsDir = path.join(root, 'engines', 'lc0', 'weights');
    fs.mkdirSync(weightsDir, { recursive: true });
    fs.writeFileSync(bin, '#!/bin/sh\necho uciok\n', { mode: 0o755 });
    fs.writeFileSync(path.join(weightsDir, 'maia-1100.pb.gz'), Buffer.from('net-1100'));
    fs.writeFileSync(path.join(weightsDir, 'maia-1500.pb.gz'), Buffer.from('net-1500'));
    fs.writeFileSync(path.join(weightsDir, 'maia-1900.pb.gz'), Buffer.from('net-1900'));
    // Un fichier vide ne doit pas être considéré comme valide
    fs.writeFileSync(path.join(weightsDir, 'maia-1200.pb.gz'), Buffer.alloc(0));

    const cfg: EngineConfig = { id: 'lc0-1', name: 'Lc0', binaryPath: bin, args: [], dialect: 'lc0' };
    expect(isLc0EngineUp(cfg)).toBe(true);

    const available = listAvailableMaiaPersonalities([cfg], root);
    expect(available.map((m) => m.elo)).toEqual([1100, 1500, 1900]);

    const searchDirs = getMaiaSearchDirs(cfg, root);
    expect(findMaiaWeightFile('maia-1500.pb.gz', searchDirs)).toBe(path.join(weightsDir, 'maia-1500.pb.gz'));
    expect(findMaiaWeightFile('maia-1200.pb.gz', searchDirs)).toBeUndefined();
    expect(findMaiaWeightFile('../evil.pb.gz', searchDirs)).toBeUndefined();
  });

  it('expose conditionnellement les 6 personnalités Gyal & Leela 9149 (.pb) uniquement si leur dossier weightsDirs est chargé', () => {
    expect(GYAL_PERSONALITIES).toHaveLength(6);
    for (const p of GYAL_PERSONALITIES) {
      expect(p.dialect).toBe('lc0');
      expect(p.collection).toBe('maia');
      expect(p.weightFileName).toMatch(/\.pb$/);
      const portraitAbs = path.resolve(__dirname, '../../web/public', p.portraitUrl.replace(/^\//, ''));
      expect(fs.existsSync(portraitAbs), p.portraitUrl).toBe(true);
      expect(fs.statSync(portraitAbs).size, p.portraitUrl).toBeGreaterThan(4096);
    }

    const root = makeTmpDir();
    const bin = path.join(root, 'engines', 'lc0', 'lc0');
    const gyalDir = path.join(root, 'custom-gyal');
    fs.mkdirSync(path.dirname(bin), { recursive: true });
    fs.mkdirSync(gyalDir, { recursive: true });
    fs.writeFileSync(bin, '#!/bin/sh\necho uciok\n', { mode: 0o755 });
    for (const p of GYAL_PERSONALITIES) {
      fs.writeFileSync(path.join(gyalDir, p.weightFileName!), Buffer.from(`net-${p.id}`));
    }

    const withoutDir: EngineConfig = { id: 'lc0-1', name: 'Lc0', binaryPath: bin, args: [], dialect: 'lc0' };
    expect(listAvailableMaiaPersonalities([withoutDir], root).filter((p) => p.id.startsWith('lc0-'))).toEqual([]);

    const withDir: EngineConfig = { ...withoutDir, weightsDirs: [gyalDir] };
    const gyalLoaded = listAvailableMaiaPersonalities([withDir], root).filter((p) => GYAL_PERSONALITIES.some((g) => g.id === p.id));
    expect(gyalLoaded.map((p) => p.id)).toEqual(GYAL_PERSONALITIES.map((g) => g.id));
    expect(findMaiaWeightFile('tinygyal-200000.pb', getMaiaSearchDirs(withDir, root))).toBe(path.join(gyalDir, 'tinygyal-200000.pb'));
  });

  it('applique go nodes 8 pour Mean Girl et recherche libre pour Bad Gyal (Furie)', async () => {
    const root = makeTmpDir();
    const gyalDir = path.join(root, 'gyal');
    fs.mkdirSync(gyalDir, { recursive: true });
    const meanPath = path.join(gyalDir, 'meangirl-swa-200000.pb');
    const badPath = path.join(gyalDir, 'badgyal-128x10-swa-200000.pb');
    fs.writeFileSync(meanPath, Buffer.from('fake-meangirl'));
    fs.writeFileSync(badPath, Buffer.from('fake-badgyal'));

    const fakeLc0 = path.join(root, 'fake-lc0-gyal.mjs');
    fs.writeFileSync(fakeLc0, [
      '#!/usr/bin/env node',
      'import readline from "node:readline";',
      'const rl = readline.createInterface({ input: process.stdin });',
      'rl.on("line", (line) => {',
      '  if (line === "uci") {',
      '    console.log("id name Lc0 v0.32.1");',
      '    console.log("option name WeightsFile type string default <autodiscover>");',
      '    console.log("option name UCI_ShowWDL type check default false");',
      '    console.log("uciok");',
      '  } else if (line === "isready") {',
      '    console.log("readyok");',
      '  } else if (line.startsWith("go ")) {',
      '    console.log("bestmove d2d4");',
      '  } else if (line === "quit") {',
      '    process.exit(0);',
      '  }',
      '});',
    ].join('\n'), { mode: 0o755 });

    const cfg: EngineConfig = { id: 'lc0-1', name: 'Lc0', binaryPath: fakeLc0, args: [], dialect: 'lc0', weightsDirs: [gyalDir] };
    const sent: ServerMessage[] = [];
    const orch = new EngineOrchestrator(
      (id) => (id === 'lc0-1' ? cfg : undefined),
      (m) => sent.push(m),
      (_c, file) => (file === 'lc0-meangirl.txt'
        ? [['WeightsFile', 'meangirl-swa-200000.pb'], ['UCI_ShowWDL', 'true']]
        : [['WeightsFile', 'badgyal-128x10-swa-200000.pb'], ['UCI_ShowWDL', 'true']]),
      root,
    );

    try {
      await orch.handle({ type: 'engine.start', role: 'black', engineId: 'lc0-1', personality: 'lc0-meangirl.txt', options: {} });
      await orch.handle({ type: 'engine.go', role: 'black', fen: 'startpos', moves: ['e2e4'], go: { movetime: 1500 } });
      const meanLogs = sent
        .filter((m): m is Extract<ServerMessage, { type: 'engine.log' }> => m.type === 'engine.log' && m.direction === 'out')
        .map((m) => m.line);
      expect(meanLogs).toContain(`setoption name WeightsFile value ${meanPath}`);
      expect(meanLogs).toContain('go nodes 8');

      sent.length = 0;
      await orch.handle({ type: 'engine.start', role: 'black', engineId: 'lc0-1', personality: 'lc0-badgyal-200k.txt', options: {} });
      await orch.handle({ type: 'engine.go', role: 'black', fen: 'startpos', moves: ['e2e4'], go: { movetime: 1500 } });
      const badLogs = sent
        .filter((m): m is Extract<ServerMessage, { type: 'engine.log' }> => m.type === 'engine.log' && m.direction === 'out')
        .map((m) => m.line);
      expect(badLogs).toContain(`setoption name WeightsFile value ${badPath}`);
      expect(badLogs).toContain('go movetime 1500');
    } finally {
      await orch.dispose();
    }
  });

  it('génère go nodes 1 et démarre Lc0/Maia sans rejeter UCI_LimitStrength/UCI_Elo', async () => {
    expect(buildGoCommand({ nodes: 1 })).toBe('go nodes 1');

    const root = makeTmpDir();
    const weightsDir = path.join(root, 'engines', 'lc0', 'weights');
    fs.mkdirSync(weightsDir, { recursive: true });
    const weightPath = path.join(weightsDir, 'maia-1500.pb.gz');
    fs.writeFileSync(weightPath, Buffer.from('fake-maia-1500'));

    const fakeLc0 = path.join(root, 'fake-lc0.mjs');
    fs.writeFileSync(fakeLc0, [
      '#!/usr/bin/env node',
      'import readline from "node:readline";',
      'const rl = readline.createInterface({ input: process.stdin });',
      'rl.on("line", (line) => {',
      '  if (line === "uci") {',
      '    console.log("id name Lc0 v0.32.1");',
      '    console.log("option name WeightsFile type string default <autodiscover>");',
      '    console.log("option name UCI_ShowWDL type check default false");',
      '    console.log("uciok");',
      '  } else if (line === "isready") {',
      '    console.log("readyok");',
      '  } else if (line.startsWith("go ")) {',
      '    console.log("bestmove e2e4");',
      '  } else if (line === "quit") {',
      '    process.exit(0);',
      '  }',
      '});',
    ].join('\n'), { mode: 0o755 });

    const cfg: EngineConfig = { id: 'lc0-1', name: 'Lc0', binaryPath: fakeLc0, args: [], dialect: 'lc0' };
    const sent: ServerMessage[] = [];
    const orch = new EngineOrchestrator(
      (id) => (id === 'lc0-1' ? cfg : undefined),
      (m) => sent.push(m),
      () => [['WeightsFile', 'maia-1500.pb.gz'], ['UCI_ShowWDL', 'true']],
      root,
    );

    try {
      await orch.handle({
        type: 'engine.start',
        role: 'black',
        engineId: 'lc0-1',
        personality: 'maia-1500.txt',
        options: { UCI_LimitStrength: 'true', UCI_Elo: '1500' },
        targetElo: 1500,
      });
      await orch.handle({
        type: 'engine.go',
        role: 'black',
        fen: 'startpos',
        moves: ['e2e4'],
        go: { movetime: 2000 },
      });

      const outLogs = sent
        .filter((m): m is Extract<ServerMessage, { type: 'engine.log' }> => m.type === 'engine.log' && m.direction === 'out')
        .map((m) => m.line);
      expect(outLogs).toContain(`setoption name WeightsFile value ${weightPath}`);
      expect(outLogs).toContain('go nodes 1');
      expect(sent.some((m) => m.type === 'engine.ready' && m.role === 'black')).toBe(true);
    } finally {
      await orch.dispose();
    }
  });

  it('bascule automatiquement Lc0 de opencl vers blas pour un réseau Transformer (T1/T3)', async () => {
    const root = makeTmpDir();
    const fakeLc0 = path.join(root, 'fake-lc0-t1.mjs');
    fs.writeFileSync(fakeLc0, [
      '#!/usr/bin/env node',
      'import readline from "node:readline";',
      'const rl = readline.createInterface({ input: process.stdin });',
      'rl.on("line", (line) => {',
      '  if (line === "uci") {',
      '    console.log("id name Lc0 v0.32.1");',
      '    console.log("option name Backend type combo default opencl var opencl var blas var eigen");',
      '    console.log("option name WeightsFile type string default <autodiscover>");',
      '    console.log("uciok");',
      '  } else if (line === "isready") {',
      '    console.log("readyok");',
      '  } else if (line === "quit") {',
      '    process.exit(0);',
      '  }',
      '});',
    ].join('\n'), { mode: 0o755 });

    const cfg: EngineConfig = {
      id: 'lc0-1',
      name: 'Lc0',
      binaryPath: fakeLc0,
      args: [],
      dialect: 'lc0',
      options: {
        Backend: 'opencl',
        WeightsFile: '/home/chabert/.local/share/lc0/t1-256x10-distilled-swa-2432500.pb.gz',
      },
    };
    const sent: ServerMessage[] = [];
    const orch = new EngineOrchestrator((id) => (id === 'lc0-1' ? cfg : undefined), (m) => sent.push(m), () => [], root);

    try {
      await orch.handle({ type: 'engine.start', role: 'analyzer', engineId: 'lc0-1', options: {} });
      const outLogs = sent
        .filter((m): m is Extract<ServerMessage, { type: 'engine.log' }> => m.type === 'engine.log' && m.direction === 'out')
        .map((m) => m.line);
      expect(outLogs).toContain('setoption name Backend value blas');
    } finally {
      await orch.dispose();
    }
  });
});
