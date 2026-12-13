import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MAX_REVIEW_PLIES, type EngineConfig, type ServerMessage } from '@rcg/shared';
import { GameReviewer } from '../src/analysis/gameReviewer';

const here = path.dirname(fileURLToPath(import.meta.url));
const fakeEnginePath = path.join(here, 'fakeUciEngine.mjs');

const FAKE_CONFIG: EngineConfig = {
  id: 'fake-sf',
  name: 'FakeStockfish',
  binaryPath: process.execPath,
  args: [fakeEnginePath],
  dialect: 'stockfish',
};

function waitForDone(messages: ServerMessage[], reviewId: string): Promise<Extract<ServerMessage, { type: 'review.done' | 'review.error' }>> {
  return new Promise((resolve) => {
    const check = () => {
      const found = messages.find(
        (m): m is Extract<ServerMessage, { type: 'review.done' | 'review.error' }> =>
          (m.type === 'review.done' || m.type === 'review.error') && m.reviewId === reviewId,
      );
      if (found) resolve(found);
      else setTimeout(check, 10);
    };
    check();
  });
}

describe('GameReviewer', () => {
  it('analyse chaque demi-coup séquentiellement et émet review.started, review.ply et review.done', async () => {
    const messages: ServerMessage[] = [];
    const reviewer = new GameReviewer(
      (id) => (id === FAKE_CONFIG.id ? FAKE_CONFIG : undefined),
      (m) => messages.push(m),
      { skipExecCheck: true },
    );

    await reviewer.start({
      reviewId: 'rev-1',
      engineId: FAKE_CONFIG.id,
      startFen: 'startpos',
      moves: ['e2e4', 'e7e5', 'g1f3', 'b8c6'],
      preset: 'fast',
    });

    const done = await waitForDone(messages, 'rev-1');
    expect(done).toEqual({
      type: 'review.done',
      reviewId: 'rev-1',
      cancelled: false,
      completed: 5,
      total: 5,
    });

    const started = messages.find((m) => m.type === 'review.started');
    expect(started).toEqual({
      type: 'review.started',
      reviewId: 'rev-1',
      engineName: 'FakeEngine 1.0',
      totalPlies: 5,
      preset: 'fast',
    });

    const plies = messages.filter((m): m is Extract<ServerMessage, { type: 'review.ply' }> => m.type === 'review.ply');
    expect(plies).toHaveLength(5);
    expect(plies.map((p) => p.plyEval.turn)).toEqual(['w', 'b', 'w', 'b', 'w']);
    expect(plies[0]?.plyEval.bestMove).toBe('e2e4');
    expect(plies[0]?.plyEval.score).toEqual({ kind: 'cp', value: 20 });
    expect(plies[0]?.plyEval.wdl).toEqual([530, 420, 50]);
    expect(plies[0]?.plyEval.lines[0]?.wdl).toEqual([530, 420, 50]);

    await reviewer.dispose();
  });

  it('annule une analyse en cours immédiatement via stop()', async () => {
    const messages: ServerMessage[] = [];
    const reviewer = new GameReviewer(
      (id) => (id === FAKE_CONFIG.id ? FAKE_CONFIG : undefined),
      (m) => messages.push(m),
      { skipExecCheck: true },
    );

    const manyMoves = Array.from({ length: 24 }, (_, i) => (i % 2 === 0 ? 'g1f3' : 'g8f6'));
    await reviewer.start({
      reviewId: 'rev-cancel',
      engineId: FAKE_CONFIG.id,
      startFen: 'startpos',
      moves: manyMoves,
      preset: 'fast',
    });

    await new Promise<void>((resolve) => {
      const poll = () => {
        if (messages.some((m) => m.type === 'review.ply')) resolve();
        else setTimeout(poll, 10);
      };
      poll();
    });

    await reviewer.stop('rev-cancel');
    const done = await waitForDone(messages, 'rev-cancel');
    expect(done.type).toBe('review.done');
    if (done.type === 'review.done') {
      expect(done.cancelled).toBe(true);
      expect(done.completed).toBeLessThan(25);
    }

    await reviewer.dispose();
  });

  it('rejette moteur inconnu, coup illégal, FEN invalide ou dépassement de taille', async () => {
    const messages: ServerMessage[] = [];
    const reviewer = new GameReviewer(
      (id) => (id === FAKE_CONFIG.id ? FAKE_CONFIG : undefined),
      (m) => messages.push(m),
      { skipExecCheck: true },
    );

    await reviewer.start({
      reviewId: 'bad-engine',
      engineId: 'missing',
      startFen: 'startpos',
      moves: [],
      preset: 'balanced',
    });
    await reviewer.start({
      reviewId: 'bad-move',
      engineId: FAKE_CONFIG.id,
      startFen: 'startpos',
      moves: ['e2e4\nquit'],
      preset: 'balanced',
    });
    await reviewer.start({
      reviewId: 'bad-fen',
      engineId: FAKE_CONFIG.id,
      startFen: 'invalid fen',
      moves: [],
      preset: 'balanced',
    });
    await reviewer.start({
      reviewId: 'too-many',
      engineId: FAKE_CONFIG.id,
      startFen: 'startpos',
      moves: Array.from({ length: MAX_REVIEW_PLIES + 1 }, () => 'e2e4'),
      preset: 'balanced',
    });

    const errors = messages.filter((m): m is Extract<ServerMessage, { type: 'review.error' }> => m.type === 'review.error');
    expect(errors.map((e) => e.reviewId)).toEqual(['bad-engine', 'bad-move', 'bad-fen', 'too-many']);
    await reviewer.dispose();
  });

  it('accepte timePerPlyMs et multipv personnalisés et rejette les valeurs hors bornes', async () => {
    const messages: ServerMessage[] = [];
    const reviewer = new GameReviewer(
      (id) => (id === FAKE_CONFIG.id ? FAKE_CONFIG : undefined),
      (m) => messages.push(m),
      { skipExecCheck: true },
    );

    await reviewer.start({
      reviewId: 'custom-time',
      engineId: FAKE_CONFIG.id,
      startFen: 'startpos',
      moves: ['e2e4', 'e7e5'],
      preset: 'balanced',
      timePerPlyMs: 250,
      multipv: 3,
    });
    const done = await waitForDone(messages, 'custom-time');
    expect(done).toEqual({
      type: 'review.done',
      reviewId: 'custom-time',
      cancelled: false,
      completed: 3,
      total: 3,
    });
    const started = messages.find((m) => m.type === 'review.started' && m.reviewId === 'custom-time');
    expect(started).toEqual({
      type: 'review.started',
      reviewId: 'custom-time',
      engineName: 'FakeEngine 1.0',
      totalPlies: 3,
      preset: 'balanced',
      timePerPlyMs: 250,
      multipv: 3,
    });

    await reviewer.start({
      reviewId: 'time-too-low',
      engineId: FAKE_CONFIG.id,
      startFen: 'startpos',
      moves: [],
      preset: 'balanced',
      timePerPlyMs: 20,
    });
    await reviewer.start({
      reviewId: 'multipv-too-high',
      engineId: FAKE_CONFIG.id,
      startFen: 'startpos',
      moves: [],
      preset: 'balanced',
      multipv: 9,
    });

    const errors = messages.filter((m): m is Extract<ServerMessage, { type: 'review.error' }> => m.type === 'review.error');
    expect(errors.map((e) => e.reviewId)).toEqual(['time-too-low', 'multipv-too-high']);
    await reviewer.dispose();
  });

  it('applique une personnalité Rodent en analyse (alloptions + coupe UseBook/OwnBook + UCI_LimitStrength=false) et rejette les chemins illégaux', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mychess-gr-pers-'));
    const logPath = path.join(tmpDir, 'uci-log.json');
    const spyEngine = path.join(tmpDir, 'spy-rodent5.mjs');
    fs.writeFileSync(
      spyEngine,
      `import fs from 'node:fs';
import readline from 'node:readline';
const opts = [];
const rl = readline.createInterface({ input: process.stdin });
rl.on('line', (line) => {
  const [cmd, ...rest] = line.trim().split(/\\s+/);
  if (cmd === 'uci') {
    process.stdout.write('id name SpyRodent5\\noption name OwnBook type check default true\\noption name UCI_LimitStrength type check default true\\noption name MultiPV type spin default 1 min 1 max 8\\nuciok\\n');
  } else if (cmd === 'isready') {
    process.stdout.write('readyok\\n');
  } else if (cmd === 'setoption') {
    opts.push(rest.join(' '));
  } else if (cmd === 'go') {
    fs.writeFileSync(${JSON.stringify(logPath)}, JSON.stringify({ argv: process.argv.slice(2), opts }));
    process.stdout.write('info depth 4 multipv 1 score cp 45 pv g1f3\\nbestmove g1f3\\n');
  } else if (cmd === 'quit') {
    process.exit(0);
  }
});`,
      'utf8',
    );

    const rodentCfg: EngineConfig = {
      id: 'fake-r5',
      name: 'Rodent V Spy',
      binaryPath: process.execPath,
      args: [spyEngine],
      dialect: 'rodent5',
    };
    const messages: ServerMessage[] = [];
    const reviewer = new GameReviewer(
      (id) => (id === rodentCfg.id ? rodentCfg : undefined),
      (m) => messages.push(m),
      {
        skipExecCheck: true,
        loadPersonality: (_cfg, file) => (file === 'tal_hybrid.txt' ? [
          ['OwnBook', 'true'],
          ['UCI_LimitStrength', 'true'],
          ['OppSafety', '225'],
        ] : []),
      },
    );

    try {
      await reviewer.start({
        reviewId: 'bad-pers',
        engineId: rodentCfg.id,
        startFen: 'startpos',
        moves: [],
        preset: 'fast',
        personality: '../secret.txt',
        slot: 'style',
      });
      expect(messages.some((m) => m.type === 'review.error' && m.reviewId === 'bad-pers')).toBe(true);

      await reviewer.start({
        reviewId: 'style-ok',
        engineId: rodentCfg.id,
        startFen: 'startpos',
        moves: [],
        preset: 'fast',
        multipv: 2,
        personality: 'tal_hybrid.txt',
        slot: 'style',
      });
      const done = await waitForDone(messages, 'style-ok');
      expect(done.type).toBe('review.done');

      const recorded = JSON.parse(fs.readFileSync(logPath, 'utf8')) as { argv: string[]; opts: string[] };
      expect(recorded.argv).toContain('alloptions');
      expect(recorded.opts).toContain('name OppSafety value 225');
      // Les derniers setoption forcent UCI_LimitStrength=false et OwnBook=false après la personnalité.
      const lastLimit = [...recorded.opts].reverse().find((o) => o.startsWith('name UCI_LimitStrength '));
      const lastBook = [...recorded.opts].reverse().find((o) => o.startsWith('name OwnBook '));
      expect(lastLimit).toBe('name UCI_LimitStrength value false');
      expect(lastBook).toBe('name OwnBook value false');
    } finally {
      await reviewer.dispose();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
