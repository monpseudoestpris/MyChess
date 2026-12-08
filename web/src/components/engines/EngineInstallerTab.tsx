import { useEffect, useState } from 'react';
import type { EngineConfig, InstallableEngineId, Lc0WeightPackId } from '@rcg/shared';
import { PathPickerInput } from '../ui/FilePickerModal';
import { Icon } from '../ui/Icon';
import {
  formatBytes,
  getMissingTools,
  isJobActive,
  useEngineInstaller,
} from '../../state/useEngineInstaller';
import styles from './EngineInstallerTab.module.css';

interface Props {
  engines: EngineConfig[];
  onChanged: () => void | Promise<void>;
}

export function EngineInstallerTab({ engines, onChanged }: Props) {
  const { snapshot, loading, error, startInstall, cancelInstall } = useEngineInstaller(onChanged);
  const [installDir, setInstallDir] = useState('');
  const [lc0Weights, setLc0Weights] = useState<Lc0WeightPackId[]>(['maia', 't1', 't3']);
  const [lc0ReuseBinary, setLc0ReuseBinary] = useState(true);
  const [lc0UseRocm, setLc0UseRocm] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (snapshot?.defaultInstallDir && !installDir) {
      setInstallDir(snapshot.defaultInstallDir);
    }
    if (snapshot?.tools.rocmToolkit) {
      setLc0UseRocm(true);
    }
  }, [snapshot?.defaultInstallDir, snapshot?.tools.rocmToolkit, installDir]);

  const toggleWeightPack = (pack: Lc0WeightPackId) => {
    setLc0Weights((prev) => (prev.includes(pack) ? prev.filter((p) => p !== pack) : [...prev, pack]));
  };

  const handleInstallOne = (engineId: InstallableEngineId) => {
    const targetDir = installDir.trim() || snapshot?.defaultInstallDir;
    void startInstall({
      engineId,
      ...(targetDir ? { installDir: targetDir } : {}),
      ...(engineId === 'lc0'
        ? { lc0Weights, lc0ReuseExistingBinary: lc0ReuseBinary, lc0UseRocm: lc0UseRocm && Boolean(snapshot?.tools.rocmToolkit) }
        : {}),
    });
  };

  const handleInstallAll = () => {
    if (!snapshot) return;
    for (const entry of snapshot.catalog) {
      const job = snapshot.jobs[entry.id];
      const missing = getMissingTools(entry, snapshot.tools, lc0ReuseBinary);
      if (!isJobActive(job.phase) && missing.length === 0) {
        handleInstallOne(entry.id);
      }
    }
  };

  const copyCommand = async (id: string, cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
    } catch { /* ignore */ }
  };

  if (loading && !snapshot) {
    return <p className="muted">Chargement du catalogue des moteurs…</p>;
  }

  if (!snapshot) {
    return <p className="note err" role="alert">{error ?? 'Catalogue indisponible.'}</p>;
  }

  const anyActive = snapshot.catalog.some((entry) => isJobActive(snapshot.jobs[entry.id].phase));

  return (
    <div className={styles.root}>
      <div className={styles.toolbar}>
        <label className={styles.dirField}>
          Dossier d’installation cible
          <PathPickerInput
            mode="dir"
            value={installDir}
            onChange={setInstallDir}
            placeholder={snapshot.defaultInstallDir}
            title="Choisir le dossier d’installation des moteurs"
          />
        </label>
        <button className="primary" disabled={anyActive} onClick={handleInstallAll}>
          <Icon name="download" size={14} /> Tout installer
        </button>
      </div>

      {error && <p className="note err" role="alert">{error}</p>}

      <div className={styles.list}>
        {snapshot.catalog.map((entry) => {
          const job = snapshot.jobs[entry.id];
          const active = isJobActive(job.phase);
          const configured = engines.find((e) => e.dialect === entry.dialect);
          const missingTools = getMissingTools(entry, snapshot.tools, lc0ReuseBinary);
          const pct = job.progress !== null ? Math.max(0, Math.min(100, job.progress)) : null;

          return (
            <article key={entry.id} className={styles.item}>
              <div className={styles.itemHead}>
                <div className={styles.itemMeta}>
                  <div className={styles.titleRow}>
                    <span className={styles.title}>{entry.name}</span>
                    {active ? (
                      <span className={styles.badgeBusy}>En cours…</span>
                    ) : configured ? (
                      <span className={styles.badgeOk}>Configuré</span>
                    ) : (
                      <span className={styles.badgeIdle}>Non installé</span>
                    )}
                  </div>
                  <p className={styles.summary}>{entry.summary}</p>
                  <a
                    className={styles.sourceLink}
                    href={entry.homepageUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {entry.homepageUrl}
                  </a>
                  {configured && (
                    <div className={`${styles.installedPath} mono`} title={configured.binaryPath}>
                      Binaire actif : {configured.binaryPath}
                    </div>
                  )}
                </div>

                <div className={styles.actions}>
                  {active ? (
                    <button onClick={() => void cancelInstall(entry.id)}>
                      <Icon name="stop" size={14} /> Annuler
                    </button>
                  ) : (
                    <button
                      className={configured ? undefined : 'primary'}
                      disabled={missingTools.length > 0}
                      onClick={() => handleInstallOne(entry.id)}
                    >
                      <Icon name="download" size={14} /> {configured ? 'Réinstaller / MàJ' : 'Télécharger & installer'}
                    </button>
                  )}
                </div>
              </div>

              {entry.id === 'lc0' && entry.weightPacks && (
                <div className={styles.weightsBox}>
                  <span className={styles.weightsTitle}>Réseaux neuronaux à télécharger (.pb.gz)</span>
                  {entry.weightPacks.map((pack) => (
                    <label key={pack.id} className={styles.weightOption}>
                      <input
                        type="checkbox"
                        checked={lc0Weights.includes(pack.id)}
                        disabled={active}
                        onChange={() => toggleWeightPack(pack.id)}
                      />
                      <span>
                        <strong>{pack.label}</strong>{' '}
                        <span className={styles.weightDesc}>— {pack.description}</span>
                      </span>
                    </label>
                  ))}
                  {snapshot.tools.systemLc0Path && (
                    <label className={styles.weightOption}>
                      <input
                        type="checkbox"
                        checked={lc0ReuseBinary}
                        disabled={active}
                        onChange={(e) => setLc0ReuseBinary(e.target.checked)}
                      />
                      <span>
                        Réutiliser le binaire existant (<code className="mono">{snapshot.tools.systemLc0Path}</code>) et télécharger uniquement les poids manquants
                      </span>
                    </label>
                  )}
                  {snapshot.tools.rocmToolkit ? (
                    <label className={styles.weightOption}>
                      <input
                        type="checkbox"
                        checked={lc0UseRocm}
                        disabled={active || lc0ReuseBinary}
                        onChange={(e) => setLc0UseRocm(e.target.checked)}
                      />
                      <span>
                        <strong>Support GPU AMD ROCm détecté</strong>{' '}
                        <span className={styles.weightDesc}>— compile Lc0 avec ROCm et configure automatiquement le backend GPU.</span>
                      </span>
                    </label>
                  ) : (
                    <div className={styles.weightDesc}>
                      ROCm non détecté sur ce poste — compilation CPU native (<code className="mono">-O3 -march=native</code>, backend <code className="mono">blas</code>).
                    </div>
                  )}
                </div>
              )}

              {missingTools.length > 0 && (
                <div className={styles.missingBox} role="status">
                  <div>Prérequis manquants : <strong>{missingTools.join(', ')}</strong></div>
                  {entry.missingToolsHint && (
                    <div className={styles.cmdRow}>
                      <code className={styles.cmdCode}>{entry.missingToolsHint}</code>
                      <button type="button" onClick={() => void copyCommand(entry.id, entry.missingToolsHint!)}>
                        <Icon name={copiedId === entry.id ? 'check' : 'copy'} size={13} />{' '}
                        {copiedId === entry.id ? 'Copié' : 'Copier'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {(active || job.phase === 'done' || job.phase === 'error' || job.phase === 'cancelled') && (
                <div className={styles.progressWrap}>
                  <div className={styles.progressHead}>
                    <span>{job.stepLabel}</span>
                    <span className={styles.progressNums}>
                      {job.bytesDownloaded !== undefined
                        ? `${formatBytes(job.bytesDownloaded)}${job.bytesTotal ? ` / ${formatBytes(job.bytesTotal)}` : ''}`
                        : pct !== null
                          ? `${pct} %`
                          : ''}
                    </span>
                  </div>
                  {pct !== null && (
                    <div className={styles.progressTrack} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                      <div className={styles.progressFill} style={{ width: `${pct}%` }} />
                    </div>
                  )}
                </div>
              )}

              {job.phase === 'done' && (
                <p className="note ok" role="status">
                  <Icon name="check" size={14} /> Installé dans <code className="mono">{job.installedBinaryPath}</code>
                  {job.installedWeights && job.installedWeights.length > 0
                    ? ` (${job.installedWeights.length} réseaux .pb.gz prêts)`
                    : ''}
                </p>
              )}

              {job.phase === 'error' && job.error && (
                <p className="note err" role="alert">{job.error}</p>
              )}

              {job.logs.length > 0 && (
                <details className={styles.logsDetails}>
                  <summary>Journal technique ({job.logs.length} lignes)</summary>
                  <pre className={styles.logsPre}>{job.logs.join('\n')}</pre>
                </details>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
