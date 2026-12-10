import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  EngineInstallJob,
  InstallableEngineId,
  Lc0WeightPackId,
  StartEngineInstallRequest,
} from '@rcg/shared';
import { EngineStore } from '../storage/engineStore';
import { BookStore } from '../storage/bookStore';
import { EngineInstallerService } from '../engines/engineInstaller';
import { SyzygyInstallerService } from '../engines/syzygyInstaller';
import { INSTALLABLE_ENGINE_IDS } from '../engines/engineCatalog';

export type InstallProfile = 'minimal' | 'cpu' | 'rocm';

export interface InstallCliOptions {
  profile: InstallProfile;
  engines: InstallableEngineId[];
  syzygy: boolean;
  dataDir: string;
  lc0UseRocm: boolean;
  lc0Weights: Lc0WeightPackId[];
  lc0ReuseExistingBinary: boolean;
  help: boolean;
}

const PROFILE_ENGINES: Record<InstallProfile, InstallableEngineId[]> = {
  minimal: ['stockfish'],
  cpu: ['stockfish', 'rodent4', 'rodent5', 'lc0'],
  rocm: ['stockfish', 'rodent4', 'rodent5', 'lc0'],
};

const PROFILE_LC0_WEIGHTS: Record<InstallProfile, Lc0WeightPackId[]> = {
  minimal: [],
  cpu: ['maia', 't1'],
  rocm: ['maia', 't1', 't3'],
};

function isInstallableEngineId(value: string): value is InstallableEngineId {
  return (INSTALLABLE_ENGINE_IDS as readonly string[]).includes(value);
}

/** Parse les arguments CLI et résout la liste de moteurs et options d'installation. */
export function parseInstallCliArgs(argv: readonly string[], defaultDataDir: string): InstallCliOptions {
  let profile: InstallProfile = 'cpu';
  let explicitEngines: InstallableEngineId[] | null = null;
  let syzygy = false;
  let dataDir = defaultDataDir;
  let help = false;
  let lc0ReuseExistingBinary = true;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      help = true;
    } else if (arg === '--profile') {
      const next = argv[++i];
      if (next !== 'minimal' && next !== 'cpu' && next !== 'rocm') {
        throw new Error(`Profil invalide : ${next ?? '(vide)'} (attendus : minimal, cpu, rocm)`);
      }
      profile = next;
    } else if (arg === '--engines') {
      const next = argv[++i] ?? '';
      const parsed = next
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (parsed.length === 0) throw new Error('Option --engines : liste vide');
      const invalid = parsed.filter((id) => !isInstallableEngineId(id));
      if (invalid.length > 0) {
        throw new Error(`Moteur(s) inconnu(s) : ${invalid.join(', ')}`);
      }
      explicitEngines = Array.from(new Set(parsed)) as InstallableEngineId[];
    } else if (arg === '--syzygy') {
      syzygy = true;
    } else if (arg === '--data') {
      const next = argv[++i];
      if (!next) throw new Error('Option --data : chemin manquant');
      dataDir = path.resolve(next);
    } else if (arg === '--no-reuse-lc0') {
      lc0ReuseExistingBinary = false;
    } else {
      throw new Error(`Option inconnue : ${arg}`);
    }
  }

  return {
    profile,
    engines: explicitEngines ?? [...PROFILE_ENGINES[profile]],
    syzygy,
    dataDir,
    lc0UseRocm: profile === 'rocm',
    lc0Weights: [...PROFILE_LC0_WEIGHTS[profile]],
    lc0ReuseExistingBinary,
    help,
  };
}

function runSingleEngineInstall(
  installer: EngineInstallerService,
  req: StartEngineInstallRequest,
): Promise<EngineInstallJob> {
  return new Promise((resolve, reject) => {
    let lastLabel = '';
    const unsubscribe = installer.subscribe((job) => {
      if (job.engineId !== req.engineId) return;
      const pct = job.progress !== null ? ` (${Math.round(job.progress)}%)` : '';
      const label = `${job.stepLabel}${pct}`;
      if (label !== lastLabel) {
        lastLabel = label;
        console.log(`  [${job.engineId}] ${label}`);
      }
      if (job.phase === 'done' || job.phase === 'error' || job.phase === 'cancelled') {
        unsubscribe();
        resolve(job);
      }
    });
    try {
      installer.startInstall(req);
    } catch (err) {
      unsubscribe();
      reject(err);
    }
  });
}

async function runSyzygyInstall(syzygyInstaller: SyzygyInstallerService): Promise<boolean> {
  console.log('\n→ Installation des tablebases Syzygy 3–4 pièces (~6,8 Mo)…');
  syzygyInstaller.startInstall({ packs: ['3-4'] });
  let lastCount = -1;
  while (true) {
    const snap = syzygyInstaller.getSnapshot();
    if (snap.filesCompleted !== lastCount && snap.filesTotal > 0) {
      lastCount = snap.filesCompleted;
      const pct = snap.progress !== null ? ` (${Math.round(snap.progress)}%)` : '';
      console.log(`  [syzygy] ${snap.filesCompleted}/${snap.filesTotal} fichiers${pct}`);
    }
    if (snap.phase === 'done') {
      console.log(`  ✓ Syzygy prêt dans ${snap.syzygyDir}`);
      return true;
    }
    if (snap.phase === 'error' || snap.phase === 'cancelled') {
      console.error(`  ✗ Syzygy : ${snap.error ?? 'annulé'}`);
      return false;
    }
    await new Promise((r) => setTimeout(r, 400));
  }
}

async function main(): Promise<void> {
  const defaultDataDir = path.resolve(process.cwd(), '..', 'data');
  const opts = parseInstallCliArgs(process.argv.slice(2), defaultDataDir);

  if (opts.help) {
    console.log(
      [
        'Usage : npm run install-engines --workspace=server -- [options]',
        '  --profile <minimal|cpu|rocm>   profil de moteurs (défaut : cpu)',
        '  --engines <a,b,c>              liste explicite (stockfish,rodent4,rodent5,lc0)',
        '  --syzygy                       installe aussi les tablebases Syzygy 3-4 pièces',
        '  --data <dir>                   dossier de données (défaut : ../data)',
        '  --no-reuse-lc0                 force la recompilation de Lc0 même si déjà présent',
      ].join('\n'),
    );
    return;
  }

  const engineStore = new EngineStore(path.join(opts.dataDir, 'engines.json'));
  const bookStore = new BookStore(path.join(opts.dataDir, 'books.json'));
  const installer = new EngineInstallerService(engineStore, path.join(opts.dataDir, 'engines'), bookStore);
  const syzygyInstaller = new SyzygyInstallerService(engineStore, path.join(opts.dataDir, 'syzygy'));

  console.log(`→ Installation des moteurs (profil : ${opts.profile}, cible : ${opts.dataDir})`);
  const succeeded: string[] = [];
  const failed: Array<{ id: string; reason: string }> = [];

  for (const engineId of opts.engines) {
    console.log(`\n→ [${engineId}] Démarrage…`);
    const req: StartEngineInstallRequest = { engineId };
    if (engineId === 'lc0') {
      req.lc0UseRocm = opts.lc0UseRocm;
      req.lc0Weights = opts.lc0Weights.length > 0 ? opts.lc0Weights : ['maia', 't1'];
      req.lc0ReuseExistingBinary = opts.lc0ReuseExistingBinary;
    }
    try {
      const job = await runSingleEngineInstall(installer, req);
      if (job.phase === 'done') {
        console.log(`  ✓ [${engineId}] Installé et vérifié (${job.installedBinaryPath ?? 'OK'})`);
        succeeded.push(engineId);
      } else {
        const reason = job.error ?? 'échec inconnu';
        console.error(`  ✗ [${engineId}] Échec : ${reason}`);
        failed.push({ id: engineId, reason });
      }
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      console.error(`  ✗ [${engineId}] Échec : ${reason}`);
      failed.push({ id: engineId, reason });
    }
  }

  if (opts.syzygy) {
    const ok = await runSyzygyInstall(syzygyInstaller);
    if (ok) succeeded.push('syzygy-3-4');
    else failed.push({ id: 'syzygy-3-4', reason: 'échec du téléchargement' });
  }

  console.log('\n==================================================================');
  console.log(`Résumé installation : ${succeeded.length} réussi(s), ${failed.length} échec(s)`);
  if (succeeded.length > 0) console.log(`  ✓ Réussis : ${succeeded.join(', ')}`);
  for (const f of failed) {
    console.log(`  ✗ Échec   : ${f.id} — ${f.reason}`);
  }
  console.log(`Moteurs enregistrés dans ${path.join(opts.dataDir, 'engines.json')} : ${engineStore.list().length}`);
  console.log('==================================================================');

  if (succeeded.length === 0 && failed.length > 0) {
    process.exitCode = 1;
  }
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
