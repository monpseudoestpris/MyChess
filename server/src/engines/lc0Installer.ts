import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { env as runtimeEnv } from 'node:process';
import type { EngineInstallJob, Lc0WeightPackId } from '@rcg/shared';
import {
  LC0_REPO_URL,
  LC0_VERSION_TAG,
  getLc0WeightsForPacks,
} from './engineCatalog';
import type { DownloadFileOptions } from './safeDownload';
import type { RunCommandOptions } from './archiveExtractor';

export interface Lc0InstallDeps {
  downloadFile: (url: string, destFile: string, opts?: DownloadFileOptions) => Promise<{ bytesDownloaded: number }>;
  runCmd: (bin: string, args: readonly string[], opts?: RunCommandOptions) => Promise<{ code: number }>;
  systemLc0Path?: string;
}

export interface Lc0InstallParams {
  engineDir: string;
  weightPacks: readonly Lc0WeightPackId[];
  reuseExistingBinary: boolean;
  useRocm?: boolean;
  signal: AbortSignal;
  update: (patch: Partial<EngineInstallJob>) => void;
  log: (line: string) => void;
  deps: Lc0InstallDeps;
}

export interface Lc0InstallOutcome {
  binaryPath: string;
  installedWeights: string[];
  defaultWeightsFile?: string;
}

function isExecutableFile(filePath: string): boolean {
  try {
    const st = fs.statSync(filePath);
    if (!st.isFile()) return false;
    fs.accessSync(filePath, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function pickDefaultWeightFile(weightsDir: string, installedNames: readonly string[]): string | undefined {
  if (installedNames.length === 0) return undefined;
  const preferred = [
    't1-256x10-distilled-swa-2432500.pb.gz',
    't3-512x15x16h-distill-swa-2767500.pb.gz',
    'maia-1500.pb.gz',
  ];
  for (const name of preferred) {
    if (installedNames.includes(name)) return path.join(weightsDir, name);
  }
  const first = installedNames[0];
  return first ? path.join(weightsDir, first) : undefined;
}

function detectOnnxRocmPaths(): { includeDir: string; libDir: string } | undefined {
  const candidates = [
    {
      includeDir: path.join(os.homedir(), 'src', 'onnxruntime', 'include', 'onnxruntime', 'core', 'session'),
      libDir: path.join(os.homedir(), 'src', 'onnxruntime', 'build', 'Linux', 'Release'),
    },
    { includeDir: '/usr/local/include/onnxruntime', libDir: '/usr/local/lib' },
  ];
  for (const c of candidates) {
    if (fs.existsSync(path.join(c.libDir, 'libonnxruntime_providers_rocm.so')) && fs.existsSync(c.includeDir)) {
      return c;
    }
  }
  return undefined;
}

/** Installe Lc0 (compilation native v0.32.1 ou réutilisation du binaire existant) et télécharge les poids sélectionnés. */
export async function installLc0Engine(params: Lc0InstallParams): Promise<Lc0InstallOutcome> {
  const { engineDir, weightPacks, reuseExistingBinary, useRocm = false, signal, update, log, deps } = params;
  fs.mkdirSync(engineDir, { recursive: true });

  const targetBinary = path.join(engineDir, 'lc0');
  let binaryPath: string | undefined;

  if (reuseExistingBinary) {
    if (isExecutableFile(targetBinary)) {
      binaryPath = targetBinary;
      log(`Binaire Lc0 existant réutilisé : ${targetBinary}`);
    } else if (deps.systemLc0Path && isExecutableFile(deps.systemLc0Path)) {
      binaryPath = deps.systemLc0Path;
      log(`Binaire Lc0 système réutilisé : ${deps.systemLc0Path}`);
    }
  }

  if (!binaryPath) {
    const srcDir = path.join(engineDir, '.tmp-lc0-src');
    fs.rmSync(srcDir, { recursive: true, force: true });
    try {
      update({
        phase: 'downloading',
        stepLabel: `Clonage de Lc0 ${LC0_VERSION_TAG}…`,
        progress: 5,
      });
      log(`Clonage de ${LC0_REPO_URL} (${LC0_VERSION_TAG})…`);
      await deps.runCmd(
        'git',
        ['clone', '--depth', '1', '-b', LC0_VERSION_TAG, '--recurse-submodules', '--shallow-submodules', LC0_REPO_URL, srcDir],
        { signal, onLog: log, timeoutMs: 300_000 },
      );

      update({
        phase: 'building',
        stepLabel: useRocm
          ? `Compilation de Lc0 ${LC0_VERSION_TAG} avec ROCm / OpenCL (GPU AMD)…`
          : `Compilation native CPU de Lc0 ${LC0_VERSION_TAG} (OpenBLAS, -O3 -march=native)…`,
        progress: 25,
      });
      const buildEnv: Record<string, string> = {
        CFLAGS: '-O3 -march=native',
        CXXFLAGS: '-O3 -march=native',
      };
      const rocmRoot = fs.existsSync('/opt/rocm/core-10.2')
        ? '/opt/rocm/core-10.2'
        : fs.existsSync('/opt/rocm')
          ? '/opt/rocm'
          : undefined;
      if (useRocm && rocmRoot) {
        buildEnv.ROCM_PATH = rocmRoot;
        buildEnv.HIP_PATH = rocmRoot;
        buildEnv.PATH = `${rocmRoot}/bin:${runtimeEnv.PATH ?? ''}`;
        buildEnv.LD_LIBRARY_PATH = `${rocmRoot}/lib${runtimeEnv.LD_LIBRARY_PATH ? `:${runtimeEnv.LD_LIBRARY_PATH}` : ''}`;
      }
      const onnxRocm = useRocm ? detectOnnxRocmPaths() : undefined;
      const mesonArgs = useRocm
        ? [
            'setup', 'build/release', '--buildtype=release',
            '-Dopencl=true', '-Dopencl_include=/usr/include', '-Dopencl_libdirs=/usr/lib/x86_64-linux-gnu',
            ...(onnxRocm ? ['-Donnx=true', `-Donnx_include=${onnxRocm.includeDir}`, `-Donnx_libdir=${onnxRocm.libDir}`] : []),
          ]
        : ['setup', 'build/release', '--buildtype=release', '-Dopencl=false'];
      log(`Configuration meson (${useRocm ? (onnxRocm ? 'ROCm/OpenCL + ONNX-ROCm + OpenBLAS' : 'ROCm/OpenCL + OpenBLAS') : 'CPU OpenBLAS'})…`);
      await deps.runCmd('meson', mesonArgs, {
        cwd: srcDir,
        extraEnv: buildEnv,
        signal,
        onLog: log,
        timeoutMs: 300_000,
      });

      update({
        phase: 'building',
        stepLabel: `Compilation ninja de Lc0 ${LC0_VERSION_TAG}…`,
        progress: 38,
      });
      log('Compilation via ninja -C build/release…');
      await deps.runCmd('ninja', ['-C', 'build/release'], {
        cwd: srcDir,
        extraEnv: buildEnv,
        signal,
        onLog: log,
        timeoutMs: 900_000,
      });

      const builtBinary = path.join(srcDir, 'build', 'release', 'lc0');
      if (!fs.existsSync(builtBinary)) {
        throw new Error('Compilation terminée mais binaire build/release/lc0 introuvable');
      }
      fs.copyFileSync(builtBinary, targetBinary);
      fs.chmodSync(targetBinary, 0o755);
      binaryPath = targetBinary;
      log(`Binaire Lc0 compilé : ${targetBinary}`);
    } finally {
      try { fs.rmSync(srcDir, { recursive: true, force: true }); } catch { /* noop */ }
    }
  }

  const weightsDir = path.join(engineDir, 'weights');
  fs.mkdirSync(weightsDir, { recursive: true });
  const specs = getLc0WeightsForPacks(weightPacks);
  const installedWeights: string[] = [];

  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i];
    if (!spec) continue;
    const destFile = path.join(weightsDir, spec.fileName);
    const basePct = 50 + Math.round((i / Math.max(1, specs.length)) * 42);

    let alreadyPresent = false;
    try {
      alreadyPresent = fs.statSync(destFile).size > 0;
    } catch { /* absent */ }

    if (alreadyPresent) {
      log(`Poids déjà présent (conservé) : ${spec.fileName}`);
      installedWeights.push(spec.fileName);
      update({
        phase: 'downloading',
        stepLabel: `Poids ${i + 1}/${specs.length} déjà présent : ${spec.label}`,
        progress: basePct,
      });
      continue;
    }

    update({
      phase: 'downloading',
      stepLabel: `Téléchargement du réseau (${i + 1}/${specs.length}) : ${spec.label}`,
      progress: basePct,
      bytesDownloaded: 0,
      bytesTotal: undefined,
    });
    log(`Téléchargement de ${spec.fileName}…`);
    await deps.downloadFile(spec.url, destFile, {
      signal,
      onProgress: (p) => {
        const fileRatio = p.bytesTotal ? Math.min(1, p.bytesDownloaded / p.bytesTotal) : 0;
        const pct = Math.min(92, Math.round(50 + ((i + fileRatio) / Math.max(1, specs.length)) * 42));
        update({
          phase: 'downloading',
          stepLabel: `Téléchargement du réseau (${i + 1}/${specs.length}) : ${spec.label}`,
          progress: pct,
          bytesDownloaded: p.bytesDownloaded,
          bytesTotal: p.bytesTotal,
        });
      },
    });
    installedWeights.push(spec.fileName);
  }

  const defaultWeightsFile = pickDefaultWeightFile(weightsDir, installedWeights);
  return {
    binaryPath,
    installedWeights,
    ...(defaultWeightsFile ? { defaultWeightsFile } : {}),
  };
}
