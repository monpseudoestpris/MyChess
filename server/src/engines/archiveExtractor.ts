import fs from 'node:fs';
import path from 'node:path';
import { env as runtimeEnv } from 'node:process';
import { randomUUID } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import type { SystemToolStatus } from '@rcg/shared';
import { PathGuardError } from '../security/pathGuard';

export const MAX_EXTRACTED_BYTES = 600 * 1024 * 1024;
export const DEFAULT_COMMAND_TIMEOUT_MS = 300_000;

const FORBIDDEN_INSTALL_ROOTS = new Set([
  '/',
  '/bin',
  '/boot',
  '/dev',
  '/etc',
  '/lib',
  '/lib64',
  '/proc',
  '/root',
  '/run',
  '/sbin',
  '/sys',
  '/usr',
  '/var',
]);

export interface RunCommandOptions {
  cwd?: string;
  extraEnv?: Record<string, string>;
  timeoutMs?: number;
  signal?: AbortSignal;
  onLog?: (line: string) => void;
}

/** Valide et normalise le dossier racine d'installation des moteurs (absolu, hors dossiers système critiques). */
export function validateInstallDir(rawDir: string): string {
  const trimmed = rawDir.trim();
  if (!trimmed || trimmed.includes('\0') || !path.isAbsolute(trimmed)) {
    throw new PathGuardError("Dossier d'installation invalide : chemin absolu requis");
  }
  const resolved = path.resolve(trimmed);
  if (FORBIDDEN_INSTALL_ROOTS.has(resolved)) {
    throw new PathGuardError(`Dossier d'installation interdit : ${resolved}`);
  }
  for (const root of FORBIDDEN_INSTALL_ROOTS) {
    if (root !== '/' && resolved.startsWith(`${root}${path.sep}`)) {
      throw new PathGuardError(`Dossier d'installation dans un répertoire système interdit : ${resolved}`);
    }
  }
  return resolved;
}

/** Exécute un binaire sans shell (`shell: false`), avec timeout, annulation propre et streaming des logs. */
export function runCommand(bin: string, args: readonly string[], opts: RunCommandOptions = {}): Promise<{ code: number }> {
  const timeoutMs = opts.timeoutMs ?? DEFAULT_COMMAND_TIMEOUT_MS;
  const { cwd, extraEnv, signal, onLog } = opts;
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason instanceof Error ? signal.reason : new Error('Opération annulée'));
      return;
    }

    const child = spawn(bin, [...args], {
      cwd,
      ...(extraEnv ? { env: { ...runtimeEnv, ...extraEnv } } : {}),
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let settled = false;
    let killTimer: NodeJS.Timeout | undefined;
    const tail: string[] = [];

    const terminate = (reason: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      signal?.removeEventListener('abort', onAbort);
      try { child.kill('SIGTERM'); } catch { /* noop */ }
      killTimer = setTimeout(() => {
        try { child.kill('SIGKILL'); } catch { /* noop */ }
      }, 2000);
      killTimer.unref();
      reject(reason);
    };

    const onAbort = () => {
      terminate(signal?.reason instanceof Error ? signal.reason : new Error('Opération annulée'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    const timeout = setTimeout(() => {
      terminate(new Error(`Commande expirée (${Math.round(timeoutMs / 1000)} s) : ${bin}`));
    }, timeoutMs);

    const pipeLines = (stream: NodeJS.ReadableStream | null) => {
      if (!stream) return;
      let buf = '';
      stream.on('data', (chunk: Buffer) => {
        buf += chunk.toString('utf8');
        const lines = buf.split(/\r?\n/);
        buf = lines.pop() ?? '';
        for (const raw of lines) {
          const line = raw.trim();
          if (!line) continue;
          tail.push(line);
          if (tail.length > 20) tail.shift();
          onLog?.(line);
        }
      });
      stream.on('end', () => {
        const line = buf.trim();
        if (line) {
          tail.push(line);
          if (tail.length > 20) tail.shift();
          onLog?.(line);
        }
      });
    };

    pipeLines(child.stdout);
    pipeLines(child.stderr);

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (killTimer) clearTimeout(killTimer);
      signal?.removeEventListener('abort', onAbort);
      reject(err);
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (killTimer) clearTimeout(killTimer);
      signal?.removeEventListener('abort', onAbort);
      if (code === 0) {
        resolve({ code: 0 });
      } else {
        const lastErr = tail.slice(-3).join(' | ');
        reject(new Error(`Échec de ${path.basename(bin)} (code ${code ?? 'null'})${lastErr ? ` : ${lastErr}` : ''}`));
      }
    });
  });
}

/** Vérifie récursivement qu'une arborescence extraite ne contient ni symlink sortant ni dépassement de taille. */
export function auditExtractedTree(rootDir: string, maxBytes: number = MAX_EXTRACTED_BYTES): { totalBytes: number; fileCount: number } {
  const realRoot = fs.realpathSync(rootDir);
  const realRootPrefix = realRoot.endsWith(path.sep) ? realRoot : `${realRoot}${path.sep}`;
  let totalBytes = 0;
  let fileCount = 0;

  const walk = (dir: string): void => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      const lst = fs.lstatSync(full);
      if (lst.isSymbolicLink()) {
        let target: string;
        try {
          target = fs.realpathSync(full);
        } catch {
          throw new PathGuardError(`Lien symbolique cassé ou interdit dans l'archive : ${entry.name}`);
        }
        if (target !== realRoot && !target.startsWith(realRootPrefix)) {
          throw new PathGuardError(`Lien symbolique sortant détecté dans l'archive : ${entry.name}`);
        }
        continue;
      }
      if (lst.isDirectory()) {
        walk(full);
      } else if (lst.isFile()) {
        fileCount += 1;
        totalBytes += lst.size;
        if (totalBytes > maxBytes) {
          throw new PathGuardError(`Archive extraite trop volumineuse (> ${maxBytes} octets)`);
        }
      }
    }
  };

  walk(realRoot);
  return { totalBytes, fileCount };
}

export function findCommandOnPath(names: readonly string[]): string | undefined {
  const pathVar = runtimeEnv.PATH ?? '';
  const dirs = pathVar.split(path.delimiter).filter(Boolean);
  for (const name of names) {
    for (const dir of dirs) {
      const candidate = path.join(dir, name);
      try {
        const st = fs.statSync(candidate);
        if (st.isFile()) {
          fs.accessSync(candidate, fs.constants.X_OK);
          return candidate;
        }
      } catch { /* continue */ }
    }
  }
  return undefined;
}

/** Extrait une archive (.tar.gz, .tgz, .tar, .zip, .7z) dans un dossier de staging isolé puis audite l'arborescence. */
export async function extractArchiveSafely(
  archivePath: string,
  destDir: string,
  opts: { signal?: AbortSignal; maxBytes?: number; onLog?: (line: string) => void } = {},
): Promise<{ totalBytes: number; fileCount: number }> {
  const lower = archivePath.toLowerCase();
  const parent = path.dirname(destDir);
  fs.mkdirSync(parent, { recursive: true });
  const stagingDir = path.join(parent, `.staging-${randomUUID()}`);
  fs.mkdirSync(stagingDir, { recursive: true });

  try {
    if (lower.endsWith('.tar.gz') || lower.endsWith('.tgz')) {
      await runCommand('tar', ['-xzf', archivePath, '-C', stagingDir], { signal: opts.signal, onLog: opts.onLog, timeoutMs: 120_000 });
    } else if (lower.endsWith('.tar')) {
      await runCommand('tar', ['-xf', archivePath, '-C', stagingDir], { signal: opts.signal, onLog: opts.onLog, timeoutMs: 120_000 });
    } else if (lower.endsWith('.zip')) {
      await runCommand('unzip', ['-q', '-o', archivePath, '-d', stagingDir], { signal: opts.signal, onLog: opts.onLog, timeoutMs: 120_000 });
    } else if (lower.endsWith('.7z')) {
      const sevenZip = findCommandOnPath(['7z', '7za', '7zz']);
      if (!sevenZip) {
        throw new Error('Outil 7z/7za introuvable (installez p7zip-full)');
      }
      await runCommand(sevenZip, ['x', '-y', `-o${stagingDir}`, archivePath], { signal: opts.signal, onLog: opts.onLog, timeoutMs: 180_000 });
    } else {
      throw new Error(`Format d'archive non pris en charge : ${path.basename(archivePath)}`);
    }

    const stats = auditExtractedTree(stagingDir, opts.maxBytes ?? MAX_EXTRACTED_BYTES);
    fs.rmSync(destDir, { recursive: true, force: true });
    fs.renameSync(stagingDir, destDir);
    return stats;
  } catch (err) {
    try { fs.rmSync(stagingDir, { recursive: true, force: true }); } catch { /* noop */ }
    throw err;
  }
}

function pkgConfigExists(pkg: string): boolean {
  try {
    execFileSync('pkg-config', ['--exists', pkg], { stdio: 'ignore', timeout: 3000 });
    return true;
  } catch {
    return false;
  }
}

function hasDnnlHeaders(): boolean {
  if (pkgConfigExists('dnnl') || pkgConfigExists('onednn')) return true;
  const candidates = [
    '/usr/include/dnnl.h',
    '/usr/include/oneapi/dnnl/dnnl.h',
    '/usr/local/include/dnnl.h',
    '/usr/local/include/oneapi/dnnl/dnnl.h',
  ];
  return candidates.some((p) => fs.existsSync(p));
}

function detectSystemLc0(): string | undefined {
  const candidates = ['/usr/local/bin/lc0', '/usr/bin/lc0', '/opt/homebrew/bin/lc0'];
  for (const p of candidates) {
    try {
      const st = fs.statSync(p);
      if (st.isFile()) {
        fs.accessSync(p, fs.constants.X_OK);
        return p;
      }
    } catch { /* continue */ }
  }
  return findCommandOnPath(['lc0']);
}

function detectRocmToolkit(): boolean {
  if (findCommandOnPath(['amd-smi', 'hipcc', 'rocminfo', 'rocm-smi'])) return true;
  const candidates = [
    '/opt/rocm/core-10.2',
    '/opt/rocm/bin/hipcc',
    '/opt/rocm/bin/rocminfo',
    '/etc/OpenCL/vendors/amdocl64.icd',
  ];
  return candidates.some((p) => fs.existsSync(p));
}

/** Détecte les outils et bibliothèques système disponibles pour extraire/compiler les moteurs. */
export function detectSystemTools(): SystemToolStatus {
  const systemLc0Path = detectSystemLc0();
  return {
    tar: Boolean(findCommandOnPath(['tar'])),
    unzip: Boolean(findCommandOnPath(['unzip'])),
    sevenZip: Boolean(findCommandOnPath(['7z', '7za', '7zz'])),
    git: Boolean(findCommandOnPath(['git'])),
    gpp: Boolean(findCommandOnPath(['g++', 'clang++'])),
    make: Boolean(findCommandOnPath(['make'])),
    go: Boolean(findCommandOnPath(['go'])),
    meson: Boolean(findCommandOnPath(['meson'])),
    ninja: Boolean(findCommandOnPath(['ninja'])),
    pkgConfig: Boolean(findCommandOnPath(['pkg-config'])),
    openblas: pkgConfigExists('openblas'),
    zlib: pkgConfigExists('zlib'),
    dnnl: hasDnnlHeaders(),
    rocmToolkit: detectRocmToolkit(),
    ...(systemLc0Path ? { systemLc0Path } : {}),
  };
}
