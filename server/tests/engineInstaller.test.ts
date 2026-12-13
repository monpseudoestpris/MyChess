import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';
import type { EngineInstallJob, SystemToolStatus } from '@rcg/shared';
import { EngineStore } from '../src/storage/engineStore';
import { BookStore } from '../src/storage/bookStore';
import { EngineInstallerService } from '../src/engines/engineInstaller';

const tmpDirs: string[] = [];

function makeTmpDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mychess-inst-test-'));
  tmpDirs.push(dir);
  return dir;
}

const FAKE_SCRIPT = '#!/bin/sh\necho "id name FakeEngine"\necho "uciok"\n';

const ALL_TOOLS: SystemToolStatus = {
  tar: true,
  unzip: true,
  sevenZip: true,
  git: true,
  gpp: true,
  make: true,
  go: true,
  meson: true,
  ninja: true,
  pkgConfig: true,
  openblas: true,
  zlib: true,
  dnnl: true,
  rocmToolkit: false,
};

function waitForTerminal(service: EngineInstallerService, engineId: 'stockfish' | 'rodent4' | 'rodent5' | 'lc0'): Promise<EngineInstallJob> {
  return new Promise((resolve) => {
    const check = (job: EngineInstallJob) => {
      if (job.engineId !== engineId) return;
      if (job.phase === 'done' || job.phase === 'error' || job.phase === 'cancelled') {
        off();
        resolve(job);
      }
    };
    const off = service.subscribe(check);
    const cur = service.getSnapshot().jobs[engineId];
    check(cur);
  });
}

afterEach(() => {
  for (const d of tmpDirs.splice(0)) {
    fs.rmSync(d, { recursive: true, force: true });
  }
});

describe('EngineInstallerService', () => {
  it('installe Stockfish, valide UCI et met à jour une entrée existante en conservant ses options', async () => {
    const root = makeTmpDir();
    const store = new EngineStore(path.join(root, 'engines.json'));
    const oldBin = path.join(root, 'old-sf');
    fs.writeFileSync(oldBin, FAKE_SCRIPT, { mode: 0o755 });
    const existing = store.add({
      name: 'Stockfish',
      binaryPath: oldBin,
      args: [],
      dialect: 'stockfish',
      options: { Threads: '8', Hash: '512' },
    });

    const installRoot = path.join(root, 'engines');
    const service = new EngineInstallerService(store, installRoot, undefined, {
      detectTools: () => ALL_TOOLS,
      fetchJson: async () => ({
        tag_name: 'sf_17',
        assets: [
          { name: 'stockfish-linux-x86-64-universal.tar.gz', browser_download_url: 'https://github.com/sf.tar.gz' },
        ],
      }) as never,
      downloadFile: async (_url, destFile) => {
        const stage = makeTmpDir();
        fs.mkdirSync(path.join(stage, 'stockfish'), { recursive: true });
        fs.writeFileSync(path.join(stage, 'stockfish', 'stockfish-linux-x86-64-universal'), FAKE_SCRIPT, { mode: 0o755 });
        execFileSync('tar', ['-czf', destFile, '-C', stage, 'stockfish']);
        return { bytesDownloaded: fs.statSync(destFile).size };
      },
      verifyUci: async () => ({ name: 'Stockfish 17' }),
    });

    service.startInstall({ engineId: 'stockfish' });
    const done = await waitForTerminal(service, 'stockfish');

    expect(done.phase).toBe('done');
    expect(done.installedEngine?.id).toBe(existing.id);
    expect(done.installedEngine?.binaryPath).toBe(path.join(installRoot, 'stockfish', 'stockfish-linux-x86-64-universal'));
    expect(done.installedEngine?.options).toEqual({ Threads: '8', Hash: '512' });
  });

  it('installe Rodent IV (assets + compilation), enregistre personalitiesDir et associe BookStore', async () => {
    const root = makeTmpDir();
    const store = new EngineStore(path.join(root, 'engines.json'));
    const bookStore = new BookStore(path.join(root, 'books.json'));
    const installRoot = path.join(root, 'engines');

    const service = new EngineInstallerService(store, installRoot, bookStore, {
      detectTools: () => ALL_TOOLS,
      downloadFile: async (_url, destFile) => {
        fs.writeFileSync(destFile, 'fake-archive');
        return { bytesDownloaded: 12 };
      },
      extractArchive: async (archivePath, destDir) => {
        fs.mkdirSync(destDir, { recursive: true });
        if (archivePath.endsWith('FinalRodent.7z')) {
          fs.mkdirSync(path.join(destDir, 'personalities'), { recursive: true });
          fs.writeFileSync(path.join(destDir, 'personalities', 'tal.txt'), 'setoption name GuideBookFile value guide.bin\n');
          fs.mkdirSync(path.join(destDir, 'books'), { recursive: true });
          fs.writeFileSync(path.join(destDir, 'books', 'guide.bin'), Buffer.alloc(16));
        } else {
          fs.mkdirSync(path.join(destDir, 'rodent-iv', 'sources'), { recursive: true });
          fs.writeFileSync(path.join(destDir, 'rodent-iv', 'sources', 'Makefile'), 'all:\n');
        }
        return { totalBytes: 64, fileCount: 2 };
      },
      runCmd: async (bin, _args, opts) => {
        if (bin === 'make' && opts?.cwd) {
          // Simule le Makefile upstream qui écrit ../mac/rodentIV hors de sources/
          const macDir = path.join(path.dirname(opts.cwd), 'mac');
          fs.mkdirSync(macDir, { recursive: true });
          fs.writeFileSync(path.join(macDir, 'rodentIV'), FAKE_SCRIPT, { mode: 0o755 });
        }
        return { code: 0 };
      },
      verifyUci: async () => ({ name: 'Rodent IV' }),
    });

    service.startInstall({ engineId: 'rodent4' });
    const done = await waitForTerminal(service, 'rodent4');

    expect(done.phase).toBe('done');
    expect(done.installedEngine?.dialect).toBe('rodent4');
    expect(done.installedEngine?.personalitiesDir).toBe(path.join(installRoot, 'rodent4', 'personalities'));
    expect(bookStore.getConfig().dir).toBe(path.join(installRoot, 'rodent4', 'books'));
  });

  it('installe Rodent V par compilation Go en repli et active allOptions', async () => {
    const root = makeTmpDir();
    const store = new EngineStore(path.join(root, 'engines.json'));
    const installRoot = path.join(root, 'engines');

    const service = new EngineInstallerService(store, installRoot, undefined, {
      detectTools: () => ALL_TOOLS,
      fetchJson: async () => { throw new Error('HTTP 404'); },
      downloadFile: async (_url, destFile) => {
        fs.writeFileSync(destFile, 'fake-tar');
        return { bytesDownloaded: 8 };
      },
      extractArchive: async (_archivePath, destDir) => {
        fs.mkdirSync(path.join(destDir, 'Rodent-V-main', 'personalities'), { recursive: true });
        fs.writeFileSync(path.join(destDir, 'Rodent-V-main', 'go.mod'), 'module rodent-v\n');
        return { totalBytes: 32, fileCount: 1 };
      },
      runCmd: async (bin, args) => {
        if (bin === 'go') {
          const outIdx = args.indexOf('-o');
          const outPath = args[outIdx + 1];
          if (outPath) fs.writeFileSync(outPath, FAKE_SCRIPT, { mode: 0o755 });
        }
        return { code: 0 };
      },
      verifyUci: async (_bin, args) => {
        expect(args).toEqual(['alloptions']);
        return { name: 'Rodent V' };
      },
    });

    service.startInstall({ engineId: 'rodent5' });
    const done = await waitForTerminal(service, 'rodent5');

    expect(done.phase).toBe('done');
    expect(done.installedEngine?.dialect).toBe('rodent5');
    expect(done.installedEngine?.allOptions).toBe(true);
  });

  it('installe Rodent V depuis une archive combinée release-1-2.zip en choisissant le binaire principal + nets/books', async () => {
    const root = makeTmpDir();
    const store = new EngineStore(path.join(root, 'engines.json'));
    const installRoot = path.join(root, 'engines');

    const service = new EngineInstallerService(store, installRoot, undefined, {
      detectTools: () => ALL_TOOLS,
      fetchJson: async () => ({
        tag_name: 'Rodent_v_1.2',
        assets: [
          { name: 'release-1-2.zip', browser_download_url: 'https://github.com/nescitus/Rodent-V/releases/download/Rodent_v_1.2/release-1-2.zip' },
        ],
      }) as never,
      downloadFile: async (_url, destFile) => {
        fs.writeFileSync(destFile, 'fake-zip');
        return { bytesDownloaded: 8 };
      },
      extractArchive: async (_archivePath, destDir) => {
        const bundle = path.join(destDir, 'release-1-2');
        fs.mkdirSync(path.join(bundle, 'personalities'), { recursive: true });
        fs.mkdirSync(path.join(bundle, 'nets'), { recursive: true });
        fs.mkdirSync(path.join(bundle, 'books'), { recursive: true });
        fs.writeFileSync(path.join(bundle, 'rodent_v_1.2_Tal_testers'), '#!/bin/sh\necho "id name WrongTalTesters"\n', { mode: 0o755 });
        fs.writeFileSync(path.join(bundle, 'rodent_v_1.2'), '#!/bin/sh\necho "id name Rodent V 1.2"\necho "uciok"\n', { mode: 0o755 });
        fs.writeFileSync(path.join(bundle, 'nets', 'rodent_4kb_768hl_8ob_v2.bin'), Buffer.alloc(16));
        fs.writeFileSync(path.join(bundle, 'books', 'empty.bin'), Buffer.alloc(16));
        fs.writeFileSync(path.join(bundle, 'personalities', 'rodent.txt'), 'setoption name hceWeight value 0\n');
        return { totalBytes: 128, fileCount: 5 };
      },
      verifyUci: async (binPath, args) => {
        expect(args).toEqual(['alloptions']);
        expect(fs.readFileSync(binPath, 'utf8')).toContain('Rodent V 1.2');
        return { name: 'Rodent V 1.2 AVX2' };
      },
    });

    service.startInstall({ engineId: 'rodent5' });
    const done = await waitForTerminal(service, 'rodent5');

    expect(done.phase).toBe('done');
    expect(done.installedEngine?.dialect).toBe('rodent5');
    expect(done.installedEngine?.allOptions).toBe(true);
    expect(fs.existsSync(path.join(installRoot, 'rodent5', 'nets', 'rodent_4kb_768hl_8ob_v2.bin'))).toBe(true);
    expect(fs.existsSync(path.join(installRoot, 'rodent5', 'books', 'empty.bin'))).toBe(true);
    expect(fs.existsSync(path.join(installRoot, 'rodent5', 'personalities', 'rodent.txt'))).toBe(true);
  });

  it('installe Lc0 avec ses poids sélectionnés (Maia + T1 + T3) et configure WeightsFile', async () => {
    const root = makeTmpDir();
    const store = new EngineStore(path.join(root, 'engines.json'));
    const installRoot = path.join(root, 'engines');
    const downloadedFiles: string[] = [];

    const service = new EngineInstallerService(store, installRoot, undefined, {
      detectTools: () => ALL_TOOLS,
      runCmd: async (bin, args, opts) => {
        if (bin === 'git') {
          const cloneDir = args[args.length - 1];
          if (cloneDir) fs.mkdirSync(cloneDir, { recursive: true });
        } else if (bin === 'meson' && opts?.cwd) {
          expect(opts.extraEnv?.CFLAGS).toBe('-O3 -march=native');
          expect(opts.extraEnv?.CXXFLAGS).toBe('-O3 -march=native');
          expect(args).toContain('-Dopencl=false');
        } else if (bin === 'ninja' && opts?.cwd) {
          fs.mkdirSync(path.join(opts.cwd, 'build', 'release'), { recursive: true });
          fs.writeFileSync(path.join(opts.cwd, 'build', 'release', 'lc0'), FAKE_SCRIPT, { mode: 0o755 });
        }
        return { code: 0 };
      },
      downloadFile: async (_url, destFile) => {
        fs.mkdirSync(path.dirname(destFile), { recursive: true });
        fs.writeFileSync(destFile, Buffer.from('weights-bytes'));
        downloadedFiles.push(path.basename(destFile));
        return { bytesDownloaded: 13 };
      },
      verifyUci: async () => ({ name: 'Lc0 v0.32.1' }),
    });

    service.startInstall({ engineId: 'lc0', lc0Weights: ['maia', 't1', 't3'] });
    const done = await waitForTerminal(service, 'lc0');

    expect(done.phase).toBe('done');
    expect(downloadedFiles).toHaveLength(11);
    expect(done.installedWeights).toHaveLength(11);
    expect(done.installedEngine?.dialect).toBe('lc0');
    expect(done.installedEngine?.options?.WeightsFile).toBe(
      path.join(installRoot, 'lc0', 'weights', 't1-256x10-distilled-swa-2432500.pb.gz'),
    );
  });
});
