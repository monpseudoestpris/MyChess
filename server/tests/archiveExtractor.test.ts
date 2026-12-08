import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';
import {
  auditExtractedTree,
  detectSystemTools,
  extractArchiveSafely,
  validateInstallDir,
} from '../src/engines/archiveExtractor';

const tmpDirs: string[] = [];

function makeTmpDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mychess-arch-test-'));
  tmpDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const d of tmpDirs.splice(0)) {
    fs.rmSync(d, { recursive: true, force: true });
  }
});

describe('archiveExtractor', () => {
  it('valide les dossiers d’installation et refuse les répertoires système', () => {
    expect(validateInstallDir('/tmp/mychess-engines')).toBe('/tmp/mychess-engines');
    expect(() => validateInstallDir('relative/path')).toThrow();
    expect(() => validateInstallDir('/')).toThrow();
    expect(() => validateInstallDir('/etc/mychess')).toThrow();
    expect(() => validateInstallDir('/usr/local/bin')).toThrow();
  });

  it('extrait une archive tar.gz légitime en staging et promeut le résultat', async () => {
    const root = makeTmpDir();
    const src = path.join(root, 'src');
    fs.mkdirSync(path.join(src, 'stockfish'), { recursive: true });
    fs.writeFileSync(path.join(src, 'stockfish', 'stockfish-bin'), '#!/bin/sh\necho ok\n', { mode: 0o755 });
    const archive = path.join(root, 'sf.tar.gz');
    execFileSync('tar', ['-czf', archive, '-C', src, 'stockfish']);

    const dest = path.join(root, 'out');
    const stats = await extractArchiveSafely(archive, dest);
    expect(stats.fileCount).toBe(1);
    expect(fs.existsSync(path.join(dest, 'stockfish', 'stockfish-bin'))).toBe(true);
  });

  it('rejette un symlink sortant lors de l’audit d’arborescence', () => {
    const root = makeTmpDir();
    const outside = makeTmpDir();
    const secretFile = path.join(outside, 'target.txt');
    fs.writeFileSync(secretFile, 'outside');
    fs.symlinkSync(secretFile, path.join(root, 'escape-link'));

    expect(() => auditExtractedTree(root)).toThrow(/Lien symbolique sortant/i);
  });

  it('rejette une arborescence dépassant la taille maximale', () => {
    const root = makeTmpDir();
    fs.writeFileSync(path.join(root, 'big.bin'), Buffer.alloc(4096, 1));
    expect(() => auditExtractedTree(root, 1024)).toThrow(/trop volumineuse/i);
  });

  it('détecte les outils système de la machine', () => {
    const tools = detectSystemTools();
    expect(typeof tools.tar).toBe('boolean');
    expect(typeof tools.git).toBe('boolean');
    expect(tools.tar).toBe(true);
  });
});
