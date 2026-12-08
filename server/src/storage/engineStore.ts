import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { EngineConfig, EngineDialect } from '@rcg/shared';
import { assertExecutable } from '../security/pathGuard';

export function detectDialect(idName: string | undefined, hint?: string): EngineDialect {
  const s = `${idName ?? ''} ${hint ?? ''}`.toLowerCase();
  if (/rodent\s*(v|5)\b|rodent[_-]?v\b|rodent[_-]?5/.test(s)) return 'rodent5';
  if (/rodent\s*(iv|4)\b|rodent[_-]?iv\b|rodent[_-]?4/.test(s)) return 'rodent4';
  if (/\bstockfish\b|stockfish[_-]/.test(s)) return 'stockfish';
  if (/\blc0\b|leela\s*chess/.test(s)) return 'lc0';
  return 'generic-uci';
}

export class EngineStore {
  private engines: EngineConfig[] = [];
  constructor(private readonly file: string) {
    if (fs.existsSync(file)) {
      try { this.engines = JSON.parse(fs.readFileSync(file, 'utf8')) as EngineConfig[]; } catch { this.engines = []; }
    }
  }

  list(): EngineConfig[] { return this.engines; }
  get(id: string): EngineConfig | undefined { return this.engines.find((e) => e.id === id); }

  add(input: Omit<EngineConfig, 'id'>): EngineConfig {
    assertExecutable(input.binaryPath);
    if (input.args.some((a) => /[\r\n\0]/.test(a))) throw new Error('Argument invalide');
    const cfg: EngineConfig = { ...input, id: randomUUID() };
    this.engines.push(cfg);
    this.persist();
    return cfg;
  }

  update(id: string, patch: Partial<Omit<EngineConfig, 'id'>>): EngineConfig {
    const cur = this.get(id);
    if (!cur) throw new Error('Moteur inconnu');
    if (patch.binaryPath) assertExecutable(patch.binaryPath);
    Object.assign(cur, patch);
    this.persist();
    return cur;
  }

  remove(id: string): void {
    this.engines = this.engines.filter((e) => e.id !== id);
    this.persist();
  }

  /** Dossier personalities/ par défaut : à côté du binaire ou du dossier parent. */
  personalitiesDirFor(cfg: EngineConfig): string | undefined {
    if (cfg.personalitiesDir) return cfg.personalitiesDir;
    const dir = path.dirname(cfg.binaryPath);
    for (const c of [path.join(dir, 'personalities'), path.join(dir, '..', 'personalities')]) {
      if (fs.existsSync(c)) return path.resolve(c);
    }
    return undefined;
  }

  private persist(): void {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(this.engines, null, 2));
  }
}
