import type { EngineConfig, EngineDialect } from './uci';

export type InstallableEngineId = 'stockfish' | 'rodent4' | 'rodent5' | 'lc0';

export type Lc0WeightPackId = 'maia' | 't1' | 't3';

/** URL des releases GitHub où récupérer les modèles Lc0 optionnels (famille Gyal). */
export const LC0_GYAL_WEIGHTS_URL = 'https://github.com/dkappe/leela-chess-weights/releases?page=1';

/** Poids Lc0 optionnels (famille Gyal + Leela 9149) reconnus automatiquement s'ils sont chargés via un dossier de poids. */
export const LC0_OPTIONAL_PERSONALITY_WEIGHTS: ReadonlyArray<{
  id: string;
  label: string;
  elo: number;
  fileName: string;
}> = [
  { id: 'lc0-tinygyal', label: 'Tiny Gyal', elo: 1000, fileName: 'tinygyal-200000.pb' },
  { id: 'lc0-meangirl', label: 'Mean Girl', elo: 1450, fileName: 'meangirl-swa-200000.pb' },
  { id: 'lc0-leela-9149', label: 'Leela 9149', elo: 1750, fileName: 'weights_9149.pb' },
  { id: 'lc0-badgyal-100k', label: 'Bad Gyal 100k', elo: 1850, fileName: 'badgyal-128x10-4096-swa-100000.pb' },
  { id: 'lc0-badgyal-200k', label: 'Bad Gyal 200k', elo: 2050, fileName: 'badgyal-128x10-swa-200000.pb' },
  { id: 'lc0-goodgyal', label: 'Good Gyal', elo: 2250, fileName: 'goodgyal-192x16-swa-200000.pb' },
];

export type EngineInstallPhase =
  | 'idle'
  | 'resolving'
  | 'downloading'
  | 'extracting'
  | 'building'
  | 'verifying'
  | 'done'
  | 'error'
  | 'cancelled';

export interface SystemToolStatus {
  tar: boolean;
  unzip: boolean;
  sevenZip: boolean;
  git: boolean;
  gpp: boolean;
  make: boolean;
  go: boolean;
  meson: boolean;
  ninja: boolean;
  pkgConfig: boolean;
  openblas: boolean;
  zlib: boolean;
  dnnl: boolean;
  rocmToolkit: boolean;
  systemLc0Path?: string;
}

export interface Lc0ProbeResult {
  lc0Installed: boolean;
  lc0Configured: boolean;
  binaryPath?: string;
  engine?: EngineConfig;
  identityName?: string;
  backends: string[];
  rocmSupported: boolean;
  rocmToolkitAvailable: boolean;
  recommendedBackend?: string;
  maiaElos: number[];
  missingMaiaElos: number[];
  otherWeights: string[];
  weightsDirs: string[];
  configuredWeightsDirs?: string[];
  error?: string;
}

export interface Lc0WeightFileSpec {
  pack: Lc0WeightPackId;
  fileName: string;
  label: string;
  url: string;
}

export interface Lc0WeightPackMeta {
  id: Lc0WeightPackId;
  label: string;
  description: string;
  fileCount: number;
  defaultSelected: boolean;
}

export interface EngineCatalogEntry {
  id: InstallableEngineId;
  name: string;
  dialect: EngineDialect;
  summary: string;
  homepageUrl: string;
  installMethod: 'prebuilt' | 'archive-and-build' | 'prebuilt-or-build' | 'source-build';
  requiredTools: Array<keyof Omit<SystemToolStatus, 'systemLc0Path'>>;
  missingToolsHint?: string;
  weightPacks?: Lc0WeightPackMeta[];
}

export interface EngineInstallJob {
  engineId: InstallableEngineId;
  phase: EngineInstallPhase;
  stepLabel: string;
  progress: number | null;
  bytesDownloaded?: number;
  bytesTotal?: number;
  installDir?: string;
  installedBinaryPath?: string;
  installedEngine?: EngineConfig;
  installedWeights?: string[];
  error?: string;
  logs: string[];
  updatedAt: number;
}

export interface EngineInstallerSnapshot {
  defaultInstallDir: string;
  platform: string;
  arch: string;
  tools: SystemToolStatus;
  catalog: EngineCatalogEntry[];
  jobs: Record<InstallableEngineId, EngineInstallJob>;
}

export interface StartEngineInstallRequest {
  engineId: InstallableEngineId;
  installDir?: string;
  /** Packs de poids neuronaux à télécharger pour Lc0 (défaut : ['maia', 't1', 't3']). */
  lc0Weights?: Lc0WeightPackId[];
  /** Si true et qu'un binaire lc0 est déjà présent (installDir ou /usr/local/bin/lc0), évite de recompiler. */
  lc0ReuseExistingBinary?: boolean;
  /** Si true et que le toolkit ROCm est détecté, compile Lc0 avec support GPU AMD ROCm. */
  lc0UseRocm?: boolean;
}

export type SyzygyPackId = '3-4' | '5';

export interface SyzygyStatusSnapshot {
  syzygyDir: string;
  present3to4Tables: number;
  total3to4Tables: number;
  present5Tables: number;
  total5Tables: number;
  totalFiles: number;
  configuredEngineIds: string[];
  phase: EngineInstallPhase;
  stepLabel: string;
  progress: number | null;
  filesCompleted: number;
  filesTotal: number;
  bytesDownloaded: number;
  error?: string;
  logs: string[];
  updatedAt: number;
}

export interface StartSyzygyInstallRequest {
  packs?: SyzygyPackId[];
  targetDir?: string;
}
