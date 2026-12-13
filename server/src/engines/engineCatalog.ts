import type {
  EngineCatalogEntry,
  InstallableEngineId,
  Lc0WeightFileSpec,
  Lc0WeightPackId,
  Lc0WeightPackMeta,
} from '@rcg/shared';

export const INSTALLABLE_ENGINE_IDS: readonly InstallableEngineId[] = [
  'stockfish',
  'rodent4',
  'rodent5',
  'lc0',
];

export const STOCKFISH_RELEASE_API = 'https://api.github.com/repos/official-stockfish/Stockfish/releases/latest';
export const RODENT4_ASSETS_URL = 'http://www.pkoziol.cal24.pl/rodent/FinalRodent.7z';
export const RODENT4_SOURCE_TARBALL_URL = 'https://codeload.github.com/nescitus/rodent-iv/tar.gz/refs/heads/master';
export const RODENT5_RELEASE_API = 'https://api.github.com/repos/nescitus/Rodent-V/releases/latest';
export const RODENT5_SOURCE_TARBALL_URL = 'https://codeload.github.com/nescitus/Rodent-V/tar.gz/refs/heads/main';
export const LC0_REPO_URL = 'https://github.com/LeelaChessZero/lc0.git';
export const LC0_VERSION_TAG = 'v0.32.1';

const HTTPS_ONLY_HOSTS = new Set([
  'api.github.com',
  'github.com',
  'raw.githubusercontent.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'codeload.github.com',
  'storage.lczero.org',
  'tablebase.lichess.ovh',
]);

const HTTP_ALLOWED_HOST = 'www.pkoziol.cal24.pl';
const HTTP_ALLOWED_PATH = '/rodent/FinalRodent.7z';

export const MAIA_ELOS = [1100, 1200, 1300, 1400, 1500, 1600, 1700, 1800, 1900] as const;

export const LC0_WEIGHT_FILES: readonly Lc0WeightFileSpec[] = [
  ...MAIA_ELOS.map((elo): Lc0WeightFileSpec => ({
    pack: 'maia',
    fileName: `maia-${elo}.pb.gz`,
    label: `Maia ${elo}`,
    url: `https://github.com/CSSLab/maia-chess/raw/master/maia_weights/maia-${elo}.pb.gz`,
  })),
  {
    pack: 't1',
    fileName: 't1-256x10-distilled-swa-2432500.pb.gz',
    label: 'T1 256×10 Distilled (CPU rapide)',
    url: 'https://storage.lczero.org/files/networks-contrib/t1-256x10-distilled-swa-2432500.pb.gz',
  },
  {
    pack: 't3',
    fileName: 't3-512x15x16h-distill-swa-2767500.pb.gz',
    label: 'T3 512×15×16h Transformer (Fort)',
    url: 'https://storage.lczero.org/files/networks-contrib/t3-512x15x16h-distill-swa-2767500.pb.gz',
  },
];

export const LC0_WEIGHT_PACKS: readonly Lc0WeightPackMeta[] = [
  {
    id: 'maia',
    label: 'Maia (1100 à 1900)',
    description: '9 réseaux entraînés sur des parties humaines (1100–1900 Elo).',
    fileCount: MAIA_ELOS.length,
    defaultSelected: true,
  },
  {
    id: 't1',
    label: 'T1 Distilled (CPU rapide)',
    description: 't1-256x10-distilled-swa-2432500 — très fluide sur CPU.',
    fileCount: 1,
    defaultSelected: true,
  },
  {
    id: 't3',
    label: 'T3 Transformer (Fort)',
    description: 't3-512x15x16h-distill-swa-2767500 — réseau Transformer puissant.',
    fileCount: 1,
    defaultSelected: true,
  },
];

export const ENGINE_CATALOG: readonly EngineCatalogEntry[] = [
  {
    id: 'stockfish',
    name: 'Stockfish',
    dialect: 'stockfish',
    summary: 'Moteur d’analyse et de jeu le plus fort (archive officielle Linux précompilée).',
    homepageUrl: 'https://stockfishchess.org/download/',
    installMethod: 'prebuilt',
    requiredTools: ['tar'],
    missingToolsHint: 'sudo apt install -y tar',
  },
  {
    id: 'rodent4',
    name: 'Rodent IV',
    dialect: 'rodent4',
    summary: 'Livres & personnalités depuis FinalRodent.7z + compilation native Linux (nescitus/rodent-iv).',
    homepageUrl: 'http://www.pkoziol.cal24.pl/rodent/FinalRodent.7z',
    installMethod: 'archive-and-build',
    requiredTools: ['sevenZip', 'tar', 'gpp', 'make'],
    missingToolsHint: 'sudo apt install -y p7zip-full build-essential',
  },
  {
    id: 'rodent5',
    name: 'Rodent V',
    dialect: 'rodent5',
    summary: 'Release Linux GitHub ou compilation native Go (alloptions activé automatiquement).',
    homepageUrl: 'https://github.com/nescitus/Rodent-V',
    installMethod: 'prebuilt-or-build',
    requiredTools: ['unzip', 'tar'],
    missingToolsHint: 'sudo apt install -y unzip tar',
  },
  {
    id: 'lc0',
    name: 'Lc0 (Leela Chess Zero)',
    dialect: 'lc0',
    summary: `Compilation native CPU (${LC0_VERSION_TAG}, -O3 -march=native) + poids Maia (1100–1900), T1 & T3.`,
    homepageUrl: 'https://github.com/LeelaChessZero/lc0',
    installMethod: 'source-build',
    requiredTools: ['git', 'meson', 'ninja', 'pkgConfig', 'gpp', 'openblas', 'zlib'],
    missingToolsHint: 'sudo apt install -y git meson ninja-build build-essential pkg-config libopenblas-dev zlib1g-dev',
    weightPacks: [...LC0_WEIGHT_PACKS],
  },
];

export function isInstallableEngineId(value: unknown): value is InstallableEngineId {
  return typeof value === 'string' && (INSTALLABLE_ENGINE_IDS as readonly string[]).includes(value);
}

export function isLc0WeightPackId(value: unknown): value is Lc0WeightPackId {
  return value === 'maia' || value === 't1' || value === 't3';
}

export function getLc0WeightsForPacks(packs: readonly Lc0WeightPackId[]): Lc0WeightFileSpec[] {
  const set = new Set(packs);
  return LC0_WEIGHT_FILES.filter((w) => set.has(w.pack));
}

/** Valide strictement qu'une URL sortante appartient à la liste blanche des sources officielles. */
export function assertAllowedDownloadUrl(rawUrl: string): URL {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error(`URL de téléchargement invalide : ${rawUrl}`);
  }
  const host = url.hostname.toLowerCase();
  if (url.username || url.password) {
    throw new Error(`Identifiants interdits dans l'URL : ${host}`);
  }
  if (url.port && url.port !== '443' && url.port !== '80') {
    throw new Error(`Port non autorisé dans l'URL : ${url.port}`);
  }
  if (url.protocol === 'https:' && HTTPS_ONLY_HOSTS.has(host)) {
    return url;
  }
  if ((url.protocol === 'http:' || url.protocol === 'https:') && host === HTTP_ALLOWED_HOST && url.pathname === HTTP_ALLOWED_PATH) {
    return url;
  }
  throw new Error(`Source de téléchargement non autorisée : ${url.protocol}//${host}`);
}

export interface GithubReleaseAsset {
  name: string;
  browser_download_url: string;
  size?: number;
}

/** Sélectionne la meilleure archive Stockfish pour la plateforme et l'architecture courantes. */
export function selectStockfishAsset(
  assets: readonly GithubReleaseAsset[],
  platform: string = process.platform,
  arch: string = process.arch,
): GithubReleaseAsset | undefined {
  const archives = assets.filter((a) => /\.(tar\.gz|tgz|tar|zip)$/i.test(a.name));
  if (platform === 'linux') {
    if (arch === 'arm64') {
      return (
        archives.find((a) => /linux.*arm64.*universal/i.test(a.name))
        ?? archives.find((a) => /(linux|ubuntu).*arm64|aarch64/i.test(a.name))
      );
    }
    return (
      archives.find((a) => /linux.*x86[-_]?64.*universal/i.test(a.name))
      ?? archives.find((a) => /(linux|ubuntu).*x86[-_]?64.*avx2/i.test(a.name))
      ?? archives.find((a) => /(linux|ubuntu).*x86[-_]?64.*sse41/i.test(a.name))
      ?? archives.find((a) => /(linux|ubuntu).*x86[-_]?64/i.test(a.name))
    );
  }
  if (platform === 'darwin') {
    if (arch === 'arm64') {
      return archives.find((a) => /macos.*(apple[-_]?silicon|m1|arm64)/i.test(a.name));
    }
    return archives.find((a) => /macos.*x86[-_]?64/i.test(a.name));
  }
  return undefined;
}

/** Sélectionne une release Linux/macOS précompilée pour Rodent V si elle existe. */
export function selectRodent5Asset(
  assets: readonly GithubReleaseAsset[],
  platform: string = process.platform,
  arch: string = process.arch,
): GithubReleaseAsset | undefined {
  const candidates = assets.filter((a) => !/\.(exe|msi|sha256|txt|md)$/i.test(a.name));
  if (platform === 'linux') {
    const linux = candidates.filter((a) => /linux|ubuntu/i.test(a.name));
    if (arch === 'arm64') {
      return linux.find((a) => /arm64|aarch64/i.test(a.name));
    }
    const combinedBundle = candidates.find(
      (a) => /\.(zip|tar\.gz|tgz|tar|7z)$/i.test(a.name) && !/win(dows|32|64)?|macos|darwin|osx|arm64|aarch64/i.test(a.name),
    );
    return (
      linux.find((a) => /amd64|x86[-_]?64|x64/i.test(a.name))
      ?? linux.find((a) => !/arm64|aarch64|386|x86\b/i.test(a.name))
      ?? combinedBundle
    );
  }
  if (platform === 'darwin') {
    const mac = candidates.filter((a) => /darwin|macos|osx/i.test(a.name));
    if (arch === 'arm64') return mac.find((a) => /arm64|apple/i.test(a.name)) ?? mac[0];
    return mac.find((a) => /amd64|x86[-_]?64|x64/i.test(a.name)) ?? mac[0];
  }
  return undefined;
}
