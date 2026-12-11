import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { EngineConfig, Lc0ProbeResult, UciOption } from '@rcg/shared';
import type { EngineStore } from '../storage/engineStore';
import { UciEngineProcess } from '../uci/uciProcess';
import { MAIA_ELOS } from './engineCatalog';
import { detectSystemTools, findCommandOnPath } from './archiveExtractor';
import { findMaiaWeightFile, getMaiaSearchDirs } from '../personalities/maiaPersonalities';

export interface Lc0UciProbeData {
  identityName?: string;
  options: UciOption[];
}

export interface Lc0ProbeDeps {
  inspectBinary?: (binaryPath: string) => Promise<Lc0UciProbeData>;
  detectRocmToolkit?: () => boolean;
  extraBinaryCandidates?: readonly string[];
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

async function defaultInspectBinary(binaryPath: string): Promise<Lc0UciProbeData> {
  const proc = new UciEngineProcess({ binaryPath, args: [], handshakeTimeoutMs: 8000 });
  try {
    await proc.start();
    return {
      identityName: proc.identity.name,
      options: proc.options,
    };
  } finally {
    await proc.quit();
  }
}

/** Extrait les backends déclarés par Lc0 (`option name Backend type combo ...`) et détecte le support ROCm/OpenCL. */
export function parseLc0Backends(
  options: readonly UciOption[],
  rocmToolkitAvailable = false,
): {
  backends: string[];
  rocmSupported: boolean;
  recommendedBackend?: string;
} {
  const backendOpt = options.find((o) => o.name.toLowerCase() === 'backend');
  const rawVars = backendOpt?.vars ?? (backendOpt?.default ? [backendOpt.default] : []);
  const backends = [...new Set(rawVars.map((v) => v.trim().toLowerCase()).filter(Boolean))];
  const directRocm = backends.find((b) => b === 'rocm' || b === 'hip' || b.includes('rocm'));
  const openclBackend = backends.find((b) => b === 'opencl');
  const rocmSupported = Boolean(directRocm || (openclBackend && rocmToolkitAvailable));
  const gpuBackend = directRocm ?? (rocmSupported ? openclBackend : undefined);
  const recommendedBackend = gpuBackend
    ?? backends.find((b) => b === 'blas')
    ?? backends.find((b) => b === 'eigen')
    ?? backends[0];
  return {
    backends,
    rocmSupported,
    ...(recommendedBackend ? { recommendedBackend } : {}),
  };
}

function findLc0BinaryCandidate(store: EngineStore, dataDir: string, extra?: readonly string[]): {
  configured?: EngineConfig;
  binaryPath?: string;
} {
  const configured = store.list().find((e) => e.dialect === 'lc0' || /\blc0\b/i.test(e.name) || /\blc0\b/i.test(path.basename(e.binaryPath)));
  if (configured && isExecutableFile(configured.binaryPath)) {
    return { configured, binaryPath: configured.binaryPath };
  }
  const candidates = [
    ...(extra ?? []),
    path.join(dataDir, 'engines', 'lc0', 'lc0'),
    '/usr/local/bin/lc0',
    '/usr/bin/lc0',
    '/opt/homebrew/bin/lc0',
  ];
  const found = candidates.find(isExecutableFile) ?? findCommandOnPath(['lc0']);
  return { ...(configured ? { configured } : {}), ...(found ? { binaryPath: found } : {}) };
}

function collectWeightDirs(configured: EngineConfig | undefined, binaryPath: string | undefined, dataDir: string): string[] {
  if (configured) {
    return getMaiaSearchDirs(configured, dataDir);
  }
  const dirs: string[] = [];
  const push = (d: string | undefined) => {
    if (!d) return;
    const resolved = path.resolve(d);
    if (!dirs.includes(resolved)) dirs.push(resolved);
  };
  push(path.join(dataDir, 'engines', 'lc0', 'weights'));
  if (binaryPath) push(path.join(path.dirname(binaryPath), 'weights'));
  push(path.join(os.homedir(), '.local', 'share', 'lc0'));
  return dirs;
}

function scanWeights(searchDirs: readonly string[]): {
  maiaElos: number[];
  missingMaiaElos: number[];
  otherWeights: string[];
  firstDefaultWeightPath?: string;
  activeDirs: string[];
} {
  const maiaElos: number[] = [];
  const missingMaiaElos: number[] = [];
  let firstMaiaPath: string | undefined;

  for (const elo of MAIA_ELOS) {
    const found = findMaiaWeightFile(`maia-${elo}.pb.gz`, searchDirs);
    if (found) {
      maiaElos.push(elo);
      if (!firstMaiaPath) firstMaiaPath = found;
    } else {
      missingMaiaElos.push(elo);
    }
  }

  const otherSet = new Set<string>();
  const activeDirs: string[] = [];
  let preferredOtherPath: string | undefined;

  for (const dir of searchDirs) {
    if (!fs.existsSync(dir)) continue;
    let hasAny = false;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isFile() || !/\.pb(?:\.gz)?$/i.test(entry.name)) continue;
      const full = path.join(dir, entry.name);
      try {
        if (fs.statSync(full).size <= 0) continue;
      } catch {
        continue;
      }
      hasAny = true;
      if (!/^maia-\d{4}\.pb(?:\.gz)?$/i.test(entry.name)) {
        otherSet.add(entry.name);
        if (!preferredOtherPath || /t1-256x10/i.test(entry.name)) {
          preferredOtherPath = full;
        }
      }
    }
    if (hasAny) activeDirs.push(dir);
  }

  return {
    maiaElos,
    missingMaiaElos,
    otherWeights: [...otherSet].sort(),
    firstDefaultWeightPath: preferredOtherPath ?? firstMaiaPath,
    activeDirs,
  };
}

/** Sonde Lc0 (binaire UCI, backends & support ROCm) + modèles Maia / poids `.pb.gz`.
 *  Si `autoRegister` est vrai et qu'un binaire Lc0 valide est détecté, l'enregistre automatiquement dans `EngineStore`. */
export async function probeAndDetectLc0(
  store: EngineStore,
  dataDir: string,
  opts: { autoRegister?: boolean; deps?: Lc0ProbeDeps } = {},
): Promise<Lc0ProbeResult> {
  const inspectBinary = opts.deps?.inspectBinary ?? defaultInspectBinary;
  const rocmToolkitAvailable = opts.deps?.detectRocmToolkit
    ? opts.deps.detectRocmToolkit()
    : detectSystemTools().rocmToolkit;

  const { configured, binaryPath } = findLc0BinaryCandidate(store, dataDir, opts.deps?.extraBinaryCandidates);
  const searchDirs = collectWeightDirs(configured, binaryPath, dataDir);
  const weights = scanWeights(searchDirs);

  if (!binaryPath) {
    return {
      lc0Installed: false,
      lc0Configured: Boolean(configured),
      backends: [],
      rocmSupported: false,
      rocmToolkitAvailable,
      maiaElos: weights.maiaElos,
      missingMaiaElos: weights.missingMaiaElos,
      otherWeights: weights.otherWeights,
      weightsDirs: weights.activeDirs,
      configuredWeightsDirs: configured?.weightsDirs ?? [],
    };
  }

  try {
    const uci = await inspectBinary(binaryPath);
    const { backends, rocmSupported, recommendedBackend } = parseLc0Backends(uci.options, rocmToolkitAvailable);

    let engine = configured;
    if (opts.autoRegister) {
      // Re-vérification synchrone après l'await (évite les doublons lors de deux appels concurrents, ex. React StrictMode).
      engine = store.list().find(
        (e) => e.dialect === 'lc0' || path.resolve(e.binaryPath) === path.resolve(binaryPath),
      ) ?? engine;
      if (!engine) {
        const defaultOpts: Record<string, string> = {};
        const isTransformer = Boolean(
          weights.firstDefaultWeightPath && /(?:^|[\\/])(t1|t2|t3|bt\d+)[-_]|distill|transformer/i.test(weights.firstDefaultWeightPath),
        );
        const initialBackend = isTransformer && recommendedBackend === 'opencl'
          ? (backends.find((b) => b === 'blas') ?? backends.find((b) => b === 'eigen') ?? 'blas')
          : recommendedBackend;
        if (initialBackend) defaultOpts.Backend = initialBackend;
        if (weights.firstDefaultWeightPath) defaultOpts.WeightsFile = weights.firstDefaultWeightPath;
        engine = store.add({
          name: 'Lc0',
          binaryPath,
          args: [],
          dialect: 'lc0',
          ...(Object.entries(defaultOpts).length > 0 ? { options: defaultOpts } : {}),
        });
      } else if (engine.dialect !== 'lc0') {
        engine = store.update(engine.id, { dialect: 'lc0' });
      }
    }

    return {
      lc0Installed: true,
      lc0Configured: Boolean(engine),
      binaryPath,
      ...(engine ? { engine } : {}),
      ...(uci.identityName ? { identityName: uci.identityName } : {}),
      backends,
      rocmSupported,
      rocmToolkitAvailable,
      ...(recommendedBackend ? { recommendedBackend } : {}),
      maiaElos: weights.maiaElos,
      missingMaiaElos: weights.missingMaiaElos,
      otherWeights: weights.otherWeights,
      weightsDirs: weights.activeDirs,
      configuredWeightsDirs: engine?.weightsDirs ?? [],
    };
  } catch (err) {
    return {
      lc0Installed: false,
      lc0Configured: Boolean(configured),
      binaryPath,
      ...(configured ? { engine: configured } : {}),
      backends: [],
      rocmSupported: false,
      rocmToolkitAvailable,
      maiaElos: weights.maiaElos,
      missingMaiaElos: weights.missingMaiaElos,
      otherWeights: weights.otherWeights,
      weightsDirs: weights.activeDirs,
      configuredWeightsDirs: configured?.weightsDirs ?? [],
      error: err instanceof Error ? err.message : 'Échec du test UCI de Lc0',
    };
  }
}
