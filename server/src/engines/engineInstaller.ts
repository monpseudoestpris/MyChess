import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import type {
  EngineConfig,
  EngineDialect,
  EngineInstallJob,
  EngineInstallerSnapshot,
  InstallableEngineId,
  Lc0WeightPackId,
  StartEngineInstallRequest,
  SystemToolStatus,
} from '@rcg/shared';
import type { EngineStore } from '../storage/engineStore';
import type { BookStore } from '../storage/bookStore';
import { UciEngineProcess } from '../uci/uciProcess';
import {
  ENGINE_CATALOG,
  INSTALLABLE_ENGINE_IDS,
  RODENT4_ASSETS_URL,
  RODENT4_SOURCE_TARBALL_URL,
  RODENT5_RELEASE_API,
  RODENT5_SOURCE_TARBALL_URL,
  STOCKFISH_RELEASE_API,
  isLc0WeightPackId,
  selectRodent5Asset,
  selectStockfishAsset,
  type GithubReleaseAsset,
} from './engineCatalog';
import { downloadToFile, fetchAllowedJson, type DownloadFileOptions, type SafeFetchOptions } from './safeDownload';
import {
  detectSystemTools,
  extractArchiveSafely,
  runCommand,
  validateInstallDir,
  type RunCommandOptions,
} from './archiveExtractor';
import { installLc0Engine } from './lc0Installer';
import { parseLc0Backends } from './lc0Probe';

const MAX_LOG_LINES = 150;

interface GithubReleasePayload {
  tag_name?: string;
  assets?: GithubReleaseAsset[];
}

export interface EngineInstallerDeps {
  fetchJson: <T>(url: string, opts?: SafeFetchOptions) => Promise<T>;
  downloadFile: (url: string, destFile: string, opts?: DownloadFileOptions) => Promise<{ bytesDownloaded: number }>;
  extractArchive: typeof extractArchiveSafely;
  runCmd: (bin: string, args: readonly string[], opts?: RunCommandOptions) => Promise<{ code: number }>;
  detectTools: () => SystemToolStatus;
  verifyUci: (binaryPath: string, args: readonly string[]) => Promise<{ name?: string; options?: import('@rcg/shared').UciOption[] }>;
}

const DEFAULT_DEPS: EngineInstallerDeps = {
  fetchJson: fetchAllowedJson,
  downloadFile: downloadToFile,
  extractArchive: extractArchiveSafely,
  runCmd: runCommand,
  detectTools: detectSystemTools,
  verifyUci: async (binaryPath, args) => {
    const proc = new UciEngineProcess({ binaryPath, args: [...args], handshakeTimeoutMs: 8000 });
    try {
      await proc.start();
      return { name: proc.identity.name, options: proc.options };
    } finally {
      await proc.quit();
    }
  },
};

function createIdleJob(engineId: InstallableEngineId): EngineInstallJob {
  return {
    engineId,
    phase: 'idle',
    stepLabel: '',
    progress: null,
    logs: [],
    updatedAt: Date.now(),
  };
}

function walkFiles(dir: string, maxDepth = 5, depth = 0): string[] {
  if (depth > maxDepth || !fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, maxDepth, depth + 1));
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
}

function findSubdirByName(root: string, targetName: string, maxDepth = 4, depth = 0): string | undefined {
  if (depth > maxDepth || !fs.existsSync(root)) return undefined;
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const full = path.join(root, entry.name);
    if (entry.name.toLowerCase() === targetName.toLowerCase()) return full;
    const nested = findSubdirByName(full, targetName, maxDepth, depth + 1);
    if (nested) return nested;
  }
  return undefined;
}

function isElfOrScriptBinary(filePath: string): boolean {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(4);
    const bytes = fs.readSync(fd, buf, 0, 4, 0);
    fs.closeSync(fd);
    if (bytes < 2) return false;
    // ELF (\x7fELF), Mach-O, ou script (#!)
    const isElf = buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46;
    const isShebang = buf[0] === 0x23 && buf[1] === 0x21;
    const isMachO = (buf[0] === 0xcf && buf[1] === 0xfa) || (buf[0] === 0xfe && buf[1] === 0xed);
    return isElf || isShebang || isMachO;
  } catch {
    return false;
  }
}

function findBinariesInDir(dir: string): string[] {
  return walkFiles(dir, 5).filter((f) => {
    const base = path.basename(f);
    if (/\.(txt|md|pdf|ini|bin|nnue|pgn|exe|dll|so|a|o|c|cpp|h|hpp|go|mod|sum|sh|bat|zip|tar|gz|7z)$/i.test(base)) {
      return false;
    }
    return isElfOrScriptBinary(f);
  });
}

function findBinaryInDir(dir: string, namePattern: RegExp): string | undefined {
  const files = findBinariesInDir(dir);
  return files.find((f) => namePattern.test(path.basename(f))) ?? files[0];
}

/** Sélectionne le binaire principal Rodent V dans un bundle multi-variantes (en évitant _Tal / _testers). */
function findPrimaryRodent5Binary(dir: string): string | undefined {
  const files = findBinariesInDir(dir).filter((f) => /rodent/i.test(path.basename(f)));
  if (files.length === 0) return findBinaryInDir(dir, /rodent/i);
  const primary = files
    .filter((f) => !/(^|[_-])(tal|testers?)\b/i.test(path.basename(f)))
    .sort((a, b) => path.basename(a).length - path.basename(b).length);
  return primary[0] ?? files.sort((a, b) => path.basename(a).length - path.basename(b).length)[0];
}

function copyDirRecursive(src: string, dest: string): void {
  fs.mkdirSync(dest, { recursive: true });
  fs.cpSync(src, dest, { recursive: true, force: true });
}

interface InstalledArtifact {
  binaryPath: string;
  defaultName: string;
  dialect: EngineDialect;
  personalitiesDir?: string;
  booksDir?: string;
  allOptions?: boolean;
  installedWeights?: string[];
  defaultWeightsFile?: string;
  recommendedBackend?: string;
}

export class EngineInstallerService {
  private readonly jobs = new Map<InstallableEngineId, EngineInstallJob>();
  private readonly controllers = new Map<InstallableEngineId, AbortController>();
  private readonly events = new EventEmitter();
  private readonly deps: EngineInstallerDeps;

  constructor(
    private readonly store: EngineStore,
    private readonly defaultInstallDir: string,
    private readonly bookStore?: BookStore,
    deps: Partial<EngineInstallerDeps> = {},
  ) {
    this.deps = { ...DEFAULT_DEPS, ...deps };
    for (const id of INSTALLABLE_ENGINE_IDS) {
      this.jobs.set(id, createIdleJob(id));
    }
  }

  getSnapshot(): EngineInstallerSnapshot {
    const jobs = {} as Record<InstallableEngineId, EngineInstallJob>;
    for (const id of INSTALLABLE_ENGINE_IDS) {
      jobs[id] = { ...(this.jobs.get(id) ?? createIdleJob(id)) };
    }
    return {
      defaultInstallDir: this.defaultInstallDir,
      platform: process.platform,
      arch: process.arch,
      tools: this.deps.detectTools(),
      catalog: [...ENGINE_CATALOG],
      jobs,
    };
  }

  subscribe(listener: (job: EngineInstallJob) => void): () => void {
    this.events.on('job', listener);
    return () => { this.events.off('job', listener); };
  }

  isRunning(engineId: InstallableEngineId): boolean {
    return this.controllers.has(engineId);
  }

  cancel(engineId: InstallableEngineId): boolean {
    const ctrl = this.controllers.get(engineId);
    if (!ctrl) return false;
    ctrl.abort(new Error('Installation annulée par l’utilisateur'));
    return true;
  }

  startInstall(req: StartEngineInstallRequest): EngineInstallJob {
    const { engineId } = req;
    if (this.controllers.has(engineId)) {
      throw new Error(`Une installation est déjà en cours pour ${engineId}`);
    }

    const installRoot = req.installDir?.trim()
      ? validateInstallDir(req.installDir)
      : this.defaultInstallDir;

    const lc0Weights: Lc0WeightPackId[] = Array.isArray(req.lc0Weights)
      ? req.lc0Weights.filter(isLc0WeightPackId)
      : ['maia', 't1', 't3'];

    const controller = new AbortController();
    this.controllers.set(engineId, controller);

    const initial: EngineInstallJob = {
      engineId,
      phase: 'resolving',
      stepLabel: 'Préparation…',
      progress: 0,
      installDir: path.join(installRoot, engineId),
      logs: [],
      updatedAt: Date.now(),
    };
    this.jobs.set(engineId, initial);
    this.emitJob(initial);

    void this.runInstallJob(
      engineId,
      installRoot,
      lc0Weights,
      req.lc0ReuseExistingBinary === true,
      req.lc0UseRocm === true,
      controller,
    );
    return { ...initial };
  }

  private emitJob(job: EngineInstallJob): void {
    this.events.emit('job', { ...job, logs: [...job.logs] });
  }

  private updateJob(engineId: InstallableEngineId, patch: Partial<EngineInstallJob>): void {
    const cur = this.jobs.get(engineId) ?? createIdleJob(engineId);
    const next: EngineInstallJob = { ...cur, ...patch, updatedAt: Date.now() };
    this.jobs.set(engineId, next);
    this.emitJob(next);
  }

  private appendLog(engineId: InstallableEngineId, line: string): void {
    const cur = this.jobs.get(engineId) ?? createIdleJob(engineId);
    const logs = [...cur.logs, line];
    if (logs.length > MAX_LOG_LINES) logs.splice(0, logs.length - MAX_LOG_LINES);
    const next: EngineInstallJob = { ...cur, logs, updatedAt: Date.now() };
    this.jobs.set(engineId, next);
    this.emitJob(next);
  }

  private async runInstallJob(
    engineId: InstallableEngineId,
    installRoot: string,
    lc0Weights: Lc0WeightPackId[],
    lc0ReuseExistingBinary: boolean,
    lc0UseRocm: boolean,
    controller: AbortController,
  ): Promise<void> {
    const engineDir = path.join(installRoot, engineId);
    const signal = controller.signal;
    const update = (patch: Partial<EngineInstallJob>) => this.updateJob(engineId, patch);
    const log = (line: string) => this.appendLog(engineId, line);

    try {
      let artifact: InstalledArtifact;
      if (engineId === 'stockfish') {
        artifact = await this.installStockfish(engineDir, signal, update, log);
      } else if (engineId === 'rodent4') {
        artifact = await this.installRodent4(engineDir, signal, update, log);
      } else if (engineId === 'rodent5') {
        artifact = await this.installRodent5(engineDir, signal, update, log);
      } else {
        const tools = this.deps.detectTools();
        const lc0 = await installLc0Engine({
          engineDir,
          weightPacks: lc0Weights,
          reuseExistingBinary: lc0ReuseExistingBinary,
          useRocm: lc0UseRocm && tools.rocmToolkit,
          signal,
          update,
          log,
          deps: {
            downloadFile: this.deps.downloadFile,
            runCmd: this.deps.runCmd,
            systemLc0Path: tools.systemLc0Path,
          },
        });
        artifact = {
          binaryPath: lc0.binaryPath,
          defaultName: 'Lc0',
          dialect: 'lc0',
          installedWeights: lc0.installedWeights,
          ...(lc0.defaultWeightsFile ? { defaultWeightsFile: lc0.defaultWeightsFile } : {}),
        };
      }

      if (signal.aborted) {
        throw signal.reason instanceof Error ? signal.reason : new Error('Installation annulée');
      }

      update({
        phase: 'verifying',
        stepLabel: 'Vérification du protocole UCI…',
        progress: 94,
      });
      const verifyArgs = artifact.dialect === 'rodent5' && artifact.allOptions ? ['alloptions'] : [];
      const uciInfo = await this.deps.verifyUci(artifact.binaryPath, verifyArgs);
      log(`Handshake UCI validé : ${uciInfo.name ?? artifact.defaultName}`);
      if (artifact.dialect === 'lc0' && uciInfo.options) {
        const parsed = parseLc0Backends(uciInfo.options, this.deps.detectTools().rocmToolkit);
        if (parsed.recommendedBackend) artifact.recommendedBackend = parsed.recommendedBackend;
        log(parsed.rocmSupported
          ? `Backends Lc0 : ${parsed.backends.join(', ')} (ROCm/OpenCL GPU actif -> ${parsed.recommendedBackend})`
          : `Backends Lc0 : ${parsed.backends.join(', ') || 'cpu'} (sans ROCm -> ${parsed.recommendedBackend ?? 'blas'})`);
      }

      const registered = this.registerInStore(artifact);
      if (artifact.booksDir && this.bookStore && !this.bookStore.getConfig().dir) {
        try {
          this.bookStore.setDir(artifact.booksDir);
          log(`Livres d'ouvertures associés : ${artifact.booksDir}`);
        } catch { /* optionnel */ }
      }

      update({
        phase: 'done',
        stepLabel: 'Installé et configuré',
        progress: 100,
        installedBinaryPath: artifact.binaryPath,
        installedEngine: registered,
        ...(artifact.installedWeights ? { installedWeights: artifact.installedWeights } : {}),
        error: undefined,
      });
    } catch (err) {
      const cancelled = signal.aborted;
      const message = err instanceof Error ? err.message : 'Erreur lors de l’installation';
      log(cancelled ? `Annulé : ${message}` : `Erreur : ${message}`);
      update({
        phase: cancelled ? 'cancelled' : 'error',
        stepLabel: cancelled ? 'Annulé' : 'Échec de l’installation',
        error: cancelled ? undefined : message,
      });
    } finally {
      this.controllers.delete(engineId);
    }
  }

  private registerInStore(artifact: InstalledArtifact): EngineConfig {
    const existing = this.store.list().find((e) => e.dialect === artifact.dialect);
    if (existing) {
      const mergedOpts: Record<string, string> = { ...(existing.options ?? {}) };
      if (artifact.defaultWeightsFile && !mergedOpts.WeightsFile) mergedOpts.WeightsFile = artifact.defaultWeightsFile;
      if (artifact.recommendedBackend && !mergedOpts.Backend) mergedOpts.Backend = artifact.recommendedBackend;
      const hasOpts = Object.entries(mergedOpts).length > 0;
      return this.store.update(existing.id, {
        binaryPath: artifact.binaryPath,
        ...(artifact.personalitiesDir ? { personalitiesDir: artifact.personalitiesDir } : {}),
        ...(artifact.allOptions ? { allOptions: true } : {}),
        ...(hasOpts ? { options: mergedOpts } : {}),
      });
    }
    const initOpts: Record<string, string> = {};
    if (artifact.defaultWeightsFile) initOpts.WeightsFile = artifact.defaultWeightsFile;
    if (artifact.recommendedBackend) initOpts.Backend = artifact.recommendedBackend;
    return this.store.add({
      name: artifact.defaultName,
      binaryPath: artifact.binaryPath,
      args: [],
      dialect: artifact.dialect,
      ...(artifact.personalitiesDir ? { personalitiesDir: artifact.personalitiesDir } : {}),
      ...(artifact.allOptions ? { allOptions: true } : {}),
      ...(Object.entries(initOpts).length > 0 ? { options: initOpts } : {}),
    });
  }

  private async installStockfish(
    engineDir: string,
    signal: AbortSignal,
    update: (patch: Partial<EngineInstallJob>) => void,
    log: (line: string) => void,
  ): Promise<InstalledArtifact> {
    fs.mkdirSync(engineDir, { recursive: true });
    const tmpDir = path.join(engineDir, '.tmp');
    fs.rmSync(tmpDir, { recursive: true, force: true });
    fs.mkdirSync(tmpDir, { recursive: true });

    try {
      update({ phase: 'resolving', stepLabel: 'Recherche de la dernière release Stockfish…', progress: 5 });
      const release = await this.deps.fetchJson<GithubReleasePayload>(STOCKFISH_RELEASE_API, { signal });
      const asset = selectStockfishAsset(release.assets ?? []);
      if (!asset) {
        throw new Error(`Aucune archive Stockfish compatible trouvée pour ${process.platform}/${process.arch}`);
      }
      log(`Release détectée : ${release.tag_name ?? 'latest'} (${asset.name})`);

      const archiveFile = path.join(tmpDir, path.basename(asset.name));
      update({ phase: 'downloading', stepLabel: `Téléchargement de ${asset.name}…`, progress: 10 });
      await this.deps.downloadFile(asset.browser_download_url, archiveFile, {
        signal,
        onProgress: (p) => {
          const pct = p.bytesTotal ? Math.min(75, 10 + Math.round((p.bytesDownloaded / p.bytesTotal) * 65)) : 40;
          update({ phase: 'downloading', progress: pct, bytesDownloaded: p.bytesDownloaded, bytesTotal: p.bytesTotal });
        },
      });

      const extractedDir = path.join(tmpDir, 'extracted');
      update({ phase: 'extracting', stepLabel: 'Extraction de Stockfish…', progress: 80 });
      await this.deps.extractArchive(archiveFile, extractedDir, { signal, onLog: log });

      const found = findBinaryInDir(extractedDir, /^stockfish/i);
      if (!found) {
        throw new Error('Binaire Stockfish introuvable dans l’archive extraite');
      }
      const destBinary = path.join(engineDir, path.basename(found));
      fs.copyFileSync(found, destBinary);
      fs.chmodSync(destBinary, 0o755);
      log(`Binaire installé : ${destBinary}`);

      return { binaryPath: destBinary, defaultName: 'Stockfish', dialect: 'stockfish' };
    } finally {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* noop */ }
    }
  }

  private async installRodent4(
    engineDir: string,
    signal: AbortSignal,
    update: (patch: Partial<EngineInstallJob>) => void,
    log: (line: string) => void,
  ): Promise<InstalledArtifact> {
    fs.mkdirSync(engineDir, { recursive: true });
    const tmpDir = path.join(engineDir, '.tmp');
    fs.rmSync(tmpDir, { recursive: true, force: true });
    fs.mkdirSync(tmpDir, { recursive: true });

    try {
      const assetsArchive = path.join(tmpDir, 'FinalRodent.7z');
      update({ phase: 'downloading', stepLabel: 'Téléchargement de FinalRodent.7z (livres & personnalités)…', progress: 10 });
      log(`Téléchargement de ${RODENT4_ASSETS_URL}…`);
      await this.deps.downloadFile(RODENT4_ASSETS_URL, assetsArchive, {
        signal,
        onProgress: (p) => {
          const pct = p.bytesTotal ? Math.min(40, 10 + Math.round((p.bytesDownloaded / p.bytesTotal) * 30)) : 25;
          update({ phase: 'downloading', progress: pct, bytesDownloaded: p.bytesDownloaded, bytesTotal: p.bytesTotal });
        },
      });

      const assetsExtracted = path.join(tmpDir, 'assets');
      update({ phase: 'extracting', stepLabel: 'Extraction des livres et personnalités Rodent IV…', progress: 45 });
      await this.deps.extractArchive(assetsArchive, assetsExtracted, { signal, onLog: log });

      const persSrc = findSubdirByName(assetsExtracted, 'personalities');
      const booksSrc = findSubdirByName(assetsExtracted, 'books');
      const personalitiesDir = path.join(engineDir, 'personalities');
      const booksDir = path.join(engineDir, 'books');
      if (persSrc) {
        copyDirRecursive(persSrc, personalitiesDir);
        log(`Personnalités copiées dans ${personalitiesDir}`);
      }
      if (booksSrc) {
        copyDirRecursive(booksSrc, booksDir);
        log(`Livres d'ouvertures copiés dans ${booksDir}`);
      }

      const srcArchive = path.join(tmpDir, 'rodent-iv-src.tar.gz');
      update({ phase: 'downloading', stepLabel: 'Téléchargement des sources Linux (nescitus/rodent-iv)…', progress: 55 });
      await this.deps.downloadFile(RODENT4_SOURCE_TARBALL_URL, srcArchive, { signal });

      const srcExtracted = path.join(tmpDir, 'src');
      update({ phase: 'extracting', stepLabel: 'Extraction des sources Rodent IV…', progress: 65 });
      await this.deps.extractArchive(srcArchive, srcExtracted, { signal, onLog: log });

      const makefile = walkFiles(srcExtracted, 4).find((f) => path.basename(f).toLowerCase() === 'makefile');
      if (!makefile) {
        throw new Error('Makefile introuvable dans les sources de Rodent IV');
      }
      const buildDir = path.dirname(makefile);
      const jobs = String(Math.max(1, Math.min(8, os.cpus().length)));
      update({ phase: 'building', stepLabel: 'Compilation native Linux de Rodent IV…', progress: 75 });
      log(`Compilation dans ${buildDir} (make -j${jobs})…`);
      await this.deps.runCmd('make', [`-j${jobs}`], { cwd: buildDir, signal, onLog: log, timeoutMs: 300_000 });

      // Le Makefile upstream écrit EXENAME=../mac/rodentIV en dehors de sources/.
      const builtBin = findBinaryInDir(buildDir, /^rodent/i) ?? findBinaryInDir(srcExtracted, /^rodent/i);
      if (!builtBin) {
        throw new Error('Compilation terminée mais binaire Rodent IV introuvable');
      }
      const destBinary = path.join(engineDir, 'rodent-iv');
      fs.copyFileSync(builtBin, destBinary);
      fs.chmodSync(destBinary, 0o755);
      log(`Binaire Rodent IV installé : ${destBinary}`);

      return {
        binaryPath: destBinary,
        defaultName: 'Rodent IV',
        dialect: 'rodent4',
        ...(fs.existsSync(personalitiesDir) ? { personalitiesDir } : {}),
        ...(fs.existsSync(booksDir) ? { booksDir } : {}),
      };
    } finally {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* noop */ }
    }
  }

  private async installRodent5(
    engineDir: string,
    signal: AbortSignal,
    update: (patch: Partial<EngineInstallJob>) => void,
    log: (line: string) => void,
  ): Promise<InstalledArtifact> {
    fs.mkdirSync(engineDir, { recursive: true });
    const tmpDir = path.join(engineDir, '.tmp');
    fs.rmSync(tmpDir, { recursive: true, force: true });
    fs.mkdirSync(tmpDir, { recursive: true });

    try {
      update({ phase: 'resolving', stepLabel: 'Recherche d’une release GitHub Rodent V…', progress: 8 });
      let releaseAsset: GithubReleaseAsset | undefined;
      try {
        const release = await this.deps.fetchJson<GithubReleasePayload>(RODENT5_RELEASE_API, { signal });
        releaseAsset = selectRodent5Asset(release.assets ?? []);
        if (releaseAsset) {
          log(`Release Linux détectée : ${release.tag_name ?? 'latest'} (${releaseAsset.name})`);
        }
      } catch {
        log('Aucune release précompilée détectée — bascule vers la compilation Go depuis les sources.');
      }

      const destBinary = path.join(engineDir, 'rodent-v');
      const personalitiesDir = path.join(engineDir, 'personalities');
      const booksDir = path.join(engineDir, 'books');
      const netsDir = path.join(engineDir, 'nets');

      if (releaseAsset) {
        const dlPath = path.join(tmpDir, path.basename(releaseAsset.name));
        update({ phase: 'downloading', stepLabel: `Téléchargement de ${releaseAsset.name}…`, progress: 20 });
        await this.deps.downloadFile(releaseAsset.browser_download_url, dlPath, {
          signal,
          onProgress: (p) => {
            const pct = p.bytesTotal ? Math.min(75, 20 + Math.round((p.bytesDownloaded / p.bytesTotal) * 55)) : 50;
            update({ phase: 'downloading', progress: pct, bytesDownloaded: p.bytesDownloaded, bytesTotal: p.bytesTotal });
          },
        });

        if (/\.(tar\.gz|tgz|tar|zip|7z)$/i.test(dlPath)) {
          const extracted = path.join(tmpDir, 'extracted');
          update({ phase: 'extracting', stepLabel: 'Extraction de Rodent V…', progress: 80 });
          await this.deps.extractArchive(dlPath, extracted, { signal, onLog: log });
          const bin = findPrimaryRodent5Binary(extracted);
          if (!bin) throw new Error('Binaire Rodent V introuvable dans l’archive');
          fs.copyFileSync(bin, destBinary);
          const persSrc = findSubdirByName(extracted, 'personalities');
          if (persSrc) {
            copyDirRecursive(persSrc, personalitiesDir);
            log(`Personnalités copiées dans ${personalitiesDir}`);
          }
          const netsSrc = findSubdirByName(extracted, 'nets');
          if (netsSrc) {
            copyDirRecursive(netsSrc, netsDir);
            log(`Réseaux NNUE copiés dans ${netsDir}`);
          }
          const booksSrc = findSubdirByName(extracted, 'books');
          if (booksSrc) {
            copyDirRecursive(booksSrc, booksDir);
            log(`Livres d'ouvertures copiés dans ${booksDir}`);
          }
          for (const f of walkFiles(extracted, 3)) {
            if (f.toLowerCase().endsWith('.nnue')) {
              fs.copyFileSync(f, path.join(engineDir, path.basename(f)));
            }
          }
        } else {
          fs.copyFileSync(dlPath, destBinary);
        }
        fs.chmodSync(destBinary, 0o755);
      } else {
        const srcArchive = path.join(tmpDir, 'rodent-v-src.tar.gz');
        update({ phase: 'downloading', stepLabel: 'Téléchargement des sources Rodent V…', progress: 20 });
        await this.deps.downloadFile(RODENT5_SOURCE_TARBALL_URL, srcArchive, { signal });

        const srcExtracted = path.join(tmpDir, 'src');
        update({ phase: 'extracting', stepLabel: 'Extraction des sources Rodent V…', progress: 45 });
        await this.deps.extractArchive(srcArchive, srcExtracted, { signal, onLog: log });

        const goMod = walkFiles(srcExtracted, 4).find((f) => path.basename(f) === 'go.mod');
        if (!goMod) {
          throw new Error('Fichier go.mod introuvable dans les sources Rodent V');
        }
        const goDir = path.dirname(goMod);
        update({ phase: 'building', stepLabel: 'Compilation Go de Rodent V…', progress: 65 });
        log(`Compilation Go dans ${goDir}…`);
        await this.deps.runCmd('go', ['build', '-o', destBinary, '.'], { cwd: goDir, signal, onLog: log, timeoutMs: 300_000 });
        fs.chmodSync(destBinary, 0o755);

        const persSrc = findSubdirByName(srcExtracted, 'personalities');
        if (persSrc) copyDirRecursive(persSrc, personalitiesDir);
        for (const f of walkFiles(srcExtracted, 3)) {
          if (f.toLowerCase().endsWith('.nnue')) {
            fs.copyFileSync(f, path.join(engineDir, path.basename(f)));
          }
        }
      }

      log(`Binaire Rodent V installé : ${destBinary}`);
      return {
        binaryPath: destBinary,
        defaultName: 'Rodent V',
        dialect: 'rodent5',
        allOptions: true,
        ...(fs.existsSync(personalitiesDir) ? { personalitiesDir } : {}),
        ...(fs.existsSync(booksDir) ? { booksDir } : {}),
      };
    } finally {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* noop */ }
    }
  }
}
