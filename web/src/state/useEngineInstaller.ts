import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  EngineCatalogEntry,
  EngineInstallJob,
  EngineInstallPhase,
  EngineInstallerSnapshot,
  InstallableEngineId,
  StartEngineInstallRequest,
  SystemToolStatus,
} from '@rcg/shared';
import { api } from '../services/apiClient';

const ENGINE_IDS: readonly InstallableEngineId[] = ['stockfish', 'rodent4', 'rodent5', 'lc0'];

const ACTIVE_PHASES = new Set<EngineInstallPhase>([
  'resolving',
  'downloading',
  'extracting',
  'building',
  'verifying',
]);

export function isJobActive(phase: EngineInstallPhase): boolean {
  return ACTIVE_PHASES.has(phase);
}

export function formatBytes(bytes: number | undefined): string {
  if (bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} Go`;
}

const TOOL_LABELS: Record<keyof Omit<SystemToolStatus, 'systemLc0Path'>, string> = {
  tar: 'tar',
  unzip: 'unzip',
  sevenZip: '7z / 7za',
  git: 'git',
  gpp: 'g++',
  make: 'make',
  go: 'go',
  meson: 'meson',
  ninja: 'ninja',
  pkgConfig: 'pkg-config',
  openblas: 'libopenblas-dev',
  zlib: 'zlib1g-dev',
  dnnl: 'libdnnl-dev',
  rocmToolkit: 'ROCm (hipcc / rocminfo)',
};

export function getMissingTools(
  entry: EngineCatalogEntry,
  tools: SystemToolStatus,
  lc0ReuseExistingBinary = false,
): string[] {
  if (entry.id === 'lc0' && lc0ReuseExistingBinary && tools.systemLc0Path) {
    return [];
  }
  return entry.requiredTools
    .filter((tool) => !tools[tool])
    .map((tool) => TOOL_LABELS[tool]);
}

export function useEngineInstaller(onEngineInstalled: () => void | Promise<void>) {
  const [snapshot, setSnapshot] = useState<EngineInstallerSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const onInstalledRef = useRef(onEngineInstalled);
  onInstalledRef.current = onEngineInstalled;
  const prevPhasesRef = useRef<Partial<Record<InstallableEngineId, EngineInstallPhase>>>({});

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    api.getEngineInstallStatus()
      .then((snap) => {
        if (!active) return;
        for (const id of ENGINE_IDS) {
          prevPhasesRef.current[id] = snap.jobs[id]?.phase;
        }
        setSnapshot(snap);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Impossible de charger le catalogue des moteurs');
        setLoading(false);
      });

    if (typeof EventSource === 'undefined') return () => { active = false; };

    const es = new EventSource('/api/engines/install/events');
    es.addEventListener('snapshot', (ev) => {
      if (!active) return;
      try {
        const snap = JSON.parse((ev as MessageEvent<string>).data) as EngineInstallerSnapshot;
        for (const id of ENGINE_IDS) {
          prevPhasesRef.current[id] = snap.jobs[id]?.phase;
        }
        setSnapshot(snap);
        setLoading(false);
      } catch { /* ignore */ }
    });

    es.addEventListener('job', (ev) => {
      if (!active) return;
      try {
        const job = JSON.parse((ev as MessageEvent<string>).data) as EngineInstallJob;
        const prev = prevPhasesRef.current[job.engineId];
        prevPhasesRef.current[job.engineId] = job.phase;
        setSnapshot((cur) => (cur ? { ...cur, jobs: { ...cur.jobs, [job.engineId]: job } } : cur));
        if (job.phase === 'done' && prev !== 'done') {
          void onInstalledRef.current();
        }
      } catch { /* ignore */ }
    });

    return () => {
      active = false;
      es.close();
    };
  }, []);

  const startInstall = useCallback(async (req: StartEngineInstallRequest) => {
    setError(null);
    try {
      const job = await api.startEngineInstall(req);
      setSnapshot((cur) => (cur ? { ...cur, jobs: { ...cur.jobs, [job.engineId]: job } } : cur));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du lancement de l’installation');
    }
  }, []);

  const cancelInstall = useCallback(async (engineId: InstallableEngineId) => {
    try {
      await api.cancelEngineInstall(engineId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’annuler l’installation');
    }
  }, []);

  return {
    snapshot,
    loading,
    error,
    startInstall,
    cancelInstall,
  };
}
