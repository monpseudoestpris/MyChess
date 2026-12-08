import { useCallback, useEffect, useState } from 'react';
import type { Lc0ProbeResult } from '@rcg/shared';
import { api } from '../../services/apiClient';
import { Icon } from '../ui/Icon';
import styles from './EngineInstallerTab.module.css';

const ALL_MAIA_ELOS = [1100, 1200, 1300, 1400, 1500, 1600, 1700, 1800, 1900] as const;

interface Props {
  onChanged: () => void | Promise<void>;
  onOpenInstaller?: () => void;
}

export function Lc0DiagnosticPanel({ onChanged, onOpenInstaller }: Props) {
  const [probe, setProbe] = useState<Lc0ProbeResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runProbe = useCallback(async (autoRegister: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const res = autoRegister ? await api.detectLc0() : await api.probeLc0();
      setProbe(res);
      if (autoRegister && res.lc0Installed) {
        await onChanged();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erreur lors du test Lc0 / Maia');
    } finally {
      setBusy(false);
    }
  }, [onChanged]);

  useEffect(() => {
    void runProbe(false);
  }, [runProbe]);

  const maiaCount = probe?.maiaElos.length ?? 0;
  const incomplete = !probe?.lc0Installed || maiaCount < ALL_MAIA_ELOS.length;

  return (
    <section className={styles.diagBox} aria-label="Diagnostic Lc0, Maia et ROCm">
      <div className={styles.diagHead}>
        <div>
          <strong className={styles.title}>Diagnostic Lc0 · Maia · ROCm</strong>
          <div className="muted small">
            Vérifie le binaire Lc0, le support GPU AMD (ROCm) et les 9 réseaux humains Maia (1100–1900).
          </div>
        </div>
        <div className={styles.actions}>
          <button type="button" disabled={busy} onClick={() => void runProbe(true)}>
            <Icon name="reset" size={13} /> {busy ? 'Test…' : 'Tester & détecter'}
          </button>
          {incomplete && onOpenInstaller && (
            <button type="button" className="primary" onClick={onOpenInstaller}>
              <Icon name="download" size={13} /> Installer
            </button>
          )}
        </div>
      </div>

      {error && <p className="note err" role="alert">{error}</p>}

      {probe && (
        <div className={styles.diagGrid}>
          <div className={styles.diagRow}>
            <span className={styles.diagLabel}>Lc0</span>
            <div className={styles.diagValue}>
              {probe.lc0Installed ? (
                <span className={styles.badgeOk}>
                  Installé{probe.identityName ? ` (${probe.identityName})` : ''}
                </span>
              ) : (
                <span className={styles.badgeIdle}>Non installé</span>
              )}
              {probe.binaryPath && <code className="mono small muted">{probe.binaryPath}</code>}
              {probe.error && <span className="note err small">{probe.error}</span>}
            </div>
          </div>

          <div className={styles.diagRow}>
            <span className={styles.diagLabel}>Accélération ROCm</span>
            <div className={styles.diagValue}>
              {probe.rocmSupported ? (
                <span className={styles.badgeOk}>ROCm actif (GPU AMD)</span>
              ) : (
                <span className={styles.badgeIdle}>
                  Sans ROCm{probe.backends.length > 0 ? ` — CPU (${probe.backends.slice(0, 3).join(', ')})` : ''}
                </span>
              )}
              <span className="muted small">
                {probe.rocmToolkitAvailable
                  ? 'Toolkit ROCm détecté sur ce poste'
                  : 'Toolkit ROCm absent sur ce poste'}
              </span>
            </div>
          </div>

          <div className={styles.diagRow}>
            <span className={styles.diagLabel}>Modèles Maia</span>
            <div className={styles.diagValue}>
              <span className={maiaCount === ALL_MAIA_ELOS.length ? styles.badgeOk : maiaCount > 0 ? styles.badgeBusy : styles.badgeIdle}>
                {maiaCount} / {ALL_MAIA_ELOS.length} prêts
              </span>
              <div className={styles.maiaChips}>
                {ALL_MAIA_ELOS.map((elo) => {
                  const ok = probe.maiaElos.includes(elo);
                  return (
                    <span
                      key={elo}
                      className={ok ? styles.maiaChipOk : styles.maiaChipMiss}
                      title={ok ? `maia-${elo}.pb.gz présent` : `maia-${elo}.pb.gz manquant`}
                    >
                      {elo}
                    </span>
                  );
                })}
              </div>
              {probe.otherWeights.length > 0 && (
                <span className="muted small">
                  Autres réseaux : {probe.otherWeights.length} ({probe.otherWeights.slice(0, 2).join(', ')})
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
