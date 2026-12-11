import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { EngineStore } from '../src/storage/engineStore';
import { parseLc0Backends, probeAndDetectLc0 } from '../src/engines/lc0Probe';

const tmpDirs: string[] = [];

function makeTmpDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mychess-lc0-probe-'));
  tmpDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const d of tmpDirs.splice(0)) {
    fs.rmSync(d, { recursive: true, force: true });
  }
});

describe('lc0Probe (Lc0 + Maia + ROCm)', () => {
  it('distingue un build Lc0 CPU (blas/eigen, sans ROCm) d’un build avec ROCm', () => {
    const cpu = parseLc0Backends([
      { name: 'Backend', type: 'combo', default: 'blas', vars: ['blas', 'eigen', 'trivial'] },
    ]);
    expect(cpu.rocmSupported).toBe(false);
    expect(cpu.backends).toEqual(['blas', 'eigen', 'trivial']);
    expect(cpu.recommendedBackend).toBe('blas');

    const gpu = parseLc0Backends([
      { name: 'Backend', type: 'combo', default: 'rocm', vars: ['rocm', 'blas', 'eigen'] },
    ]);
    expect(gpu.rocmSupported).toBe(true);
    expect(gpu.recommendedBackend).toBe('rocm');

    const openclRocm = parseLc0Backends(
      [{ name: 'Backend', type: 'combo', default: 'opencl', vars: ['opencl', 'blas', 'eigen'] }],
      true,
    );
    expect(openclRocm.rocmSupported).toBe(true);
    expect(openclRocm.recommendedBackend).toBe('opencl');
  });

  it('détecte Lc0 + modèles Maia, enregistre automatiquement dans EngineStore avec le bon Backend', async () => {
    const root = makeTmpDir();
    const store = new EngineStore(path.join(root, 'engines.json'));
    const bin = path.join(root, 'engines', 'lc0', 'lc0');
    const weightsDir = path.join(root, 'engines', 'lc0', 'weights');
    fs.mkdirSync(weightsDir, { recursive: true });
    fs.writeFileSync(bin, '#!/bin/sh\necho uciok\n', { mode: 0o755 });
    fs.writeFileSync(path.join(weightsDir, 'maia-1100.pb.gz'), Buffer.from('m1100'));
    fs.writeFileSync(path.join(weightsDir, 'maia-1500.pb.gz'), Buffer.from('m1500'));
    fs.writeFileSync(path.join(weightsDir, 't1-256x10-distilled-swa-2432500.pb.gz'), Buffer.from('t1'));

    const res = await probeAndDetectLc0(store, root, {
      autoRegister: true,
      deps: {
        extraBinaryCandidates: [bin],
        detectRocmToolkit: () => true,
        inspectBinary: async () => ({
          identityName: 'Lc0 v0.32.1',
          options: [
            { name: 'Backend', type: 'combo', default: 'rocm', vars: ['rocm', 'blas'] },
            { name: 'WeightsFile', type: 'string', default: '<autodiscover>' },
          ],
        }),
      },
    });

    expect(res.lc0Installed).toBe(true);
    expect(res.lc0Configured).toBe(true);
    expect(res.rocmSupported).toBe(true);
    expect(res.rocmToolkitAvailable).toBe(true);
    expect(res.recommendedBackend).toBe('rocm');
    expect(res.maiaElos).toEqual([1100, 1500]);
    expect(res.missingMaiaElos).toHaveLength(7);
    expect(res.otherWeights).toEqual(['t1-256x10-distilled-swa-2432500.pb.gz']);
    expect(res.engine?.dialect).toBe('lc0');
    expect(res.engine?.options?.Backend).toBe('rocm');
    expect(res.engine?.options?.WeightsFile).toBe(path.join(weightsDir, 't1-256x10-distilled-swa-2432500.pb.gz'));
  });

  it('ne crée pas de doublon Lc0 lors de deux appels concurrents à detect-lc0 (React StrictMode)', async () => {
    const root = makeTmpDir();
    const store = new EngineStore(path.join(root, 'engines.json'));
    const bin = path.join(root, 'engines', 'lc0', 'lc0');
    fs.mkdirSync(path.dirname(bin), { recursive: true });
    fs.writeFileSync(bin, '#!/bin/sh\necho uciok\n', { mode: 0o755 });

    const deps = {
      extraBinaryCandidates: [bin],
      detectRocmToolkit: () => false,
      inspectBinary: async () => {
        await new Promise((r) => setTimeout(r, 20));
        return {
          identityName: 'Lc0 v0.32.1',
          options: [{ name: 'Backend', type: 'combo' as const, default: 'blas', vars: ['blas'] }],
        };
      },
    };

    await Promise.all([
      probeAndDetectLc0(store, root, { autoRegister: true, deps }),
      probeAndDetectLc0(store, root, { autoRegister: true, deps }),
    ]);

    expect(store.list().filter((e) => e.dialect === 'lc0')).toHaveLength(1);
  });

  it('scanne les poids .pb dans les dossiers weightsDirs configurés sur le moteur Lc0', async () => {
    const root = makeTmpDir();
    const store = new EngineStore(path.join(root, 'engines.json'));
    const bin = path.join(root, 'engines', 'lc0', 'lc0');
    const gyalDir = path.join(root, 'Gyal');
    fs.mkdirSync(path.dirname(bin), { recursive: true });
    fs.mkdirSync(gyalDir, { recursive: true });
    fs.writeFileSync(bin, '#!/bin/sh\necho uciok\n', { mode: 0o755 });
    fs.writeFileSync(path.join(gyalDir, 'tinygyal-200000.pb'), Buffer.from('tiny'));
    fs.writeFileSync(path.join(gyalDir, 'goodgyal-192x16-swa-200000.pb'), Buffer.from('good'));

    store.add({ name: 'Lc0', binaryPath: bin, args: [], dialect: 'lc0', weightsDirs: [gyalDir] });

    const res = await probeAndDetectLc0(store, root, {
      autoRegister: false,
      deps: {
        detectRocmToolkit: () => false,
        inspectBinary: async () => ({
          identityName: 'Lc0 v0.32.1',
          options: [{ name: 'Backend', type: 'combo', default: 'blas', vars: ['blas'] }],
        }),
      },
    });

    expect(res.configuredWeightsDirs).toEqual([gyalDir]);
    expect(res.otherWeights).toContain('tinygyal-200000.pb');
    expect(res.otherWeights).toContain('goodgyal-192x16-swa-200000.pb');
  });
});
