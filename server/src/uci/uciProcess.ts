import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { EventEmitter } from 'node:events';
import path from 'node:path';
import type { GoParams, UciIdentity, UciInfoLine, UciOption } from '@rcg/shared';
import { assertExecutable } from '../security/pathGuard';
import { buildGoCommand, buildPositionCommand, parseUciLine, sanitizeUciCommand } from './uciParser';

export interface UciProcessOptions {
  binaryPath: string;
  args?: string[];
  cwd?: string;
  handshakeTimeoutMs?: number;
  /** Autorise un binaire non exécutable (ex. script Node de test lancé via interpréteur) */
  skipExecCheck?: boolean;
}

export interface UciProcessEvents {
  info: [UciInfoLine];
  bestmove: [string, string | undefined];
  log: ['in' | 'out', string];
  error: [Error];
  exit: [];
}

const MAX_LINE_BYTES = 64 * 1024;

export class UciEngineProcess extends EventEmitter<UciProcessEvents> {
  readonly identity: UciIdentity = {};
  readonly options: UciOption[] = [];
  private child: ChildProcessWithoutNullStreams | null = null;
  private buffer = '';
  private waiters: Array<{ token: 'uciok' | 'readyok'; resolve: () => void }> = [];
  private exited = false;

  constructor(private readonly opts: UciProcessOptions) { super(); }

  async start(): Promise<void> {
    const bin = this.opts.skipExecCheck ? this.opts.binaryPath : assertExecutable(this.opts.binaryPath);
    const cwd = this.opts.cwd ?? path.dirname(bin);
    this.child = spawn(bin, this.opts.args ?? [], { cwd, shell: false, stdio: ['pipe', 'pipe', 'pipe'] });
    this.child.stdout.setEncoding('utf8');
    this.child.stdout.on('data', (chunk: string) => this.onData(chunk));
    this.child.stderr.on('data', () => { /* ignoré : bruit moteur */ });
    this.child.on('error', (err) => this.emit('error', err));
    this.child.on('exit', () => { this.exited = true; this.emit('exit'); });
    this.child.stdin.on('error', () => { /* EPIPE après exit */ });
    const timeout = this.opts.handshakeTimeoutMs ?? 10_000;
    const uciok = this.waitFor('uciok', timeout);
    this.send('uci');
    await uciok;
    await this.isReady(timeout);
  }

  private onData(chunk: string): void {
    this.buffer += chunk;
    if (this.buffer.length > MAX_LINE_BYTES * 4 && !this.buffer.includes('\n')) {
      this.buffer = '';
      this.emit('error', new Error('Ligne UCI trop longue'));
      return;
    }
    let idx: number;
    while ((idx = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, idx).replace(/\r$/, '');
      this.buffer = this.buffer.slice(idx + 1);
      if (line.length) this.handleLine(line);
    }
  }

  private handleLine(line: string): void {
    this.emit('log', 'in', line);
    const parsed = parseUciLine(line);
    switch (parsed.kind) {
      case 'id': Object.assign(this.identity, parsed.identity); break;
      case 'option': this.options.push(parsed.option); break;
      case 'uciok':
      case 'readyok': this.resolveWaiters(parsed.kind); break;
      case 'info': this.emit('info', parsed.info); break;
      case 'bestmove': this.emit('bestmove', parsed.move, parsed.ponder); break;
      default:
    }
  }

  private resolveWaiters(token: 'uciok' | 'readyok'): void {
    const rest: typeof this.waiters = [];
    for (const w of this.waiters) (w.token === token ? w.resolve() : rest.push(w));
    this.waiters = rest;
  }

  private waitFor(token: 'uciok' | 'readyok', timeoutMs: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Timeout UCI en attente de ${token}`)), timeoutMs);
      this.waiters.push({ token, resolve: () => { clearTimeout(timer); resolve(); } });
      this.once('exit', () => { clearTimeout(timer); reject(new Error('Le moteur s\'est arrêté')); });
    });
  }

  send(cmd: string): void {
    const safe = sanitizeUciCommand(cmd);
    if (!this.child || this.exited) throw new Error('Moteur non démarré');
    this.emit('log', 'out', safe);
    this.child.stdin.write(`${safe}\n`);
  }

  async isReady(timeoutMs = 10_000): Promise<void> {
    const p = this.waitFor('readyok', timeoutMs);
    this.send('isready');
    await p;
  }

  setOption(name: string, value?: string): void {
    if (/[\r\n]/.test(name) || /\bvalue\b/.test(name)) throw new Error('Nom d\'option invalide');
    this.send(value === undefined ? `setoption name ${name}` : `setoption name ${name} value ${value}`);
  }

  newGame(): void { this.send('ucinewgame'); }

  go(fen: string, moves: string[], go: GoParams): void {
    this.send(buildPositionCommand(fen, moves));
    this.send(buildGoCommand(go));
  }

  stopSearch(): void { this.send('stop'); }

  async quit(graceMs = 1500): Promise<void> {
    if (!this.child || this.exited) return;
    const child = this.child;
    const done = new Promise<void>((resolve) => child.once('exit', () => resolve()));
    try { this.send('quit'); } catch { /* déjà fermé */ }
    const t1 = setTimeout(() => child.kill('SIGTERM'), graceMs);
    const t2 = setTimeout(() => child.kill('SIGKILL'), graceMs * 2);
    await done;
    clearTimeout(t1); clearTimeout(t2);
  }
}
