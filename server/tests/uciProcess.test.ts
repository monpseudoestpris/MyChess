import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildGoCommand, buildPositionCommand, parseUciLine, sanitizeUciCommand } from '../src/uci/uciParser';
import { UciEngineProcess } from '../src/uci/uciProcess';
import { PathGuardError, resolveInRoots } from '../src/security/pathGuard';

const here = path.dirname(fileURLToPath(import.meta.url));
const fake = path.join(here, 'fakeUciEngine.mjs');

describe('uciParser', () => {
  it('parse option spin/combo/string', () => {
    expect(parseUciLine('option name Hash type spin default 16 min 1 max 1024')).toEqual({
      kind: 'option', option: { name: 'Hash', type: 'spin', default: '16', min: 1, max: 1024 },
    });
    const combo = parseUciLine('option name Style type combo default Normal var Solid var Normal');
    expect(combo).toMatchObject({ kind: 'option', option: { vars: ['Solid', 'Normal'] } });
    expect(parseUciLine('option name Nalimov Path type string default <empty>')).toMatchObject({
      option: { name: 'Nalimov Path', default: '<empty>' },
    });
  });
  it('parse info multipv/score/wdl/pv', () => {
    const l = parseUciLine('info depth 12 seldepth 18 multipv 2 score mate -3 wdl 520 450 30 nodes 5000 nps 250000 time 20 pv e2e4 e7e5');
    expect(l).toEqual({ kind: 'info', info: { depth: 12, seldepth: 18, multipv: 2, score: { kind: 'mate', value: -3 }, wdl: [520, 450, 30], nodes: 5000, nps: 250000, timeMs: 20, pv: ['e2e4', 'e7e5'] } });
  });
  it('parse bestmove', () => {
    expect(parseUciLine('bestmove e2e4 ponder e7e5')).toEqual({ kind: 'bestmove', move: 'e2e4', ponder: 'e7e5' });
  });
  it('rejette injection de commande', () => {
    expect(() => sanitizeUciCommand('isready\nquit')).toThrow();
    expect(() => buildPositionCommand('startpos', ['e2e4\nquit'])).toThrow();
    expect(() => buildPositionCommand('bad fen; rm', [])).toThrow();
  });
  it('construit position/go', () => {
    expect(buildPositionCommand('startpos', ['e2e4'])).toBe('position startpos moves e2e4');
    expect(buildGoCommand({ wtime: 1000, btime: 900, winc: 5, binc: 5 })).toBe('go wtime 1000 btime 900 winc 5 binc 5');
    expect(() => buildGoCommand({ movetime: -1 })).toThrow();
  });
});

describe('UciEngineProcess', () => {
  it('handshake, options, go, stop, quit', async () => {
    const eng = new UciEngineProcess({ binaryPath: process.execPath, args: [fake], skipExecCheck: true });
    await eng.start();
    expect(eng.identity.name).toBe('FakeEngine 1.0');
    expect(eng.options.map((o) => o.name)).toContain('OwnAttack');
    const best = new Promise<string>((res) => eng.once('bestmove', (m) => res(m)));
    eng.go('startpos', [], { movetime: 50 });
    expect(await best).toBe('e2e4');
    const stopped = new Promise<string>((res) => eng.once('bestmove', (m) => res(m)));
    eng.go('startpos', [], { infinite: true });
    eng.stopSearch();
    expect(await stopped).toBe('e2e4');
    await eng.quit();
  });
  it('timeout si le moteur ne répond pas', async () => {
    const eng = new UciEngineProcess({ binaryPath: process.execPath, args: ['-e', 'setInterval(()=>{},1000)'], skipExecCheck: true, handshakeTimeoutMs: 200 });
    await expect(eng.start()).rejects.toThrow(/Timeout/);
    await eng.quit(100);
  });
});

describe('pathGuard', () => {
  it('confine aux racines', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pg-'));
    expect(resolveInRoots([root], 'tal.txt')).toBe(path.join(fs.realpathSync(root), 'tal.txt'));
    expect(() => resolveInRoots([root], '../x.txt')).toThrow(PathGuardError);
    expect(() => resolveInRoots([root], 'a.exe')).toThrow(PathGuardError);
    fs.writeFileSync(path.join(root, 'secret'), 'x');
    fs.symlinkSync('/etc/hostname', path.join(root, 'link.txt'));
    expect(() => resolveInRoots([root], 'link.txt')).toThrow(PathGuardError);
  });
});
