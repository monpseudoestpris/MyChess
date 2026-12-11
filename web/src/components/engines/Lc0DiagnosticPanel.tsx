import { useCallback, useEffect, useState } from 'react';
import { LC0_GYAL_WEIGHTS_URL, LC0_OPTIONAL_PERSONALITY_WEIGHTS, type Lc0ProbeResult } from '@rcg/shared';
import { api } from '../../services/apiClient';
import { PathPickerInput } from '../ui/FilePickerModal';
import { Icon } from '../ui/Icon';
import styles from './EngineInstallerTab.module.css';

const ALL_MAIA_ELOS = [1100, 1200, 1300, 1400, 1500, 1600, 1700, 1800, 1900] as const;

function hasWeightFile(otherWeights: readonly string[], expectedFileName: string): boolean {
  const base = expectedFileName.replace(/\.pb(?:\.gz)?$/i, '').toLowerCase();
  return otherWeights.some((w) => w.replace(/\.pb(?:\.gz)?$/i, '').toLowerCase() === base);
}

interface Props {
  onChanged: () => void | Promise<void>;
  onOpenInstaller?: () => void;
}

export function Lc0DiagnosticPanel({ onChanged, onOpenInstaller }: Props) {
  const [probe, setProbe] = useState<Lc0ProbeResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newWeightsDir, setNewWeightsDir] = useState('');
  const [dirMsg, setDirMsg] = useState<{ ok: boolean; text: string } | null>(null);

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

  const updateWeightsDirs = async (nextDirs: string[], successText: string) => {
    const engineId = probe?.engine?.id;
    if (!engineId) return;
    setBusy(true);
    setError(null);
    setDirMsg(null);
    try {
      await api.updateEngine(engineId, { weightsDirs: nextDirs });
      const refreshed = await api.probeLc0();
      setProbe(refreshed);
      setNewWeightsDir('');
      setDirMsg({ ok: true, text: successText });
      await onChanged();
    } catch (e) {
      setDirMsg({ ok: false, text: e instanceof Error ? e.message : 'Impossible de mettre à jour les dossiers de poids' });
    } finally {
      setBusy(false);
    }
  };

  const addWeightsDir = () => {
    const trimmed = newWeightsDir.trim();
    if (!trimmed) return;
    const current = probe?.configuredWeightsDirs ?? [];
    if (current.includes(trimmed)) {
      setDirMsg({ ok: false, text: 'Ce dossier est déjà chargé.' });
      return;
    }
    void updateWeightsDirs([...current, trimmed], 'Dossier de poids Lc0 chargé et personnalités actualisées.');
  };

  const removeWeightsDir = (dirToRemove: string) => {
    const current = probe?.configuredWeightsDirs ?? [];
    void updateWeightsDirs(
      current.filter((d) => d !== dirToRemove),
      'Dossier de poids retiré et personnalités actualisées.',
    );
  };

  const maiaCount = probe?.maiaElos.length ?? 0;
  const optionalLoadedCount = probe
    ? LC0_OPTIONAL_PERSONALITY_WEIGHTS.filter((w) => hasWeightFile(probe.otherWeights, w.fileName)).length
    : 0;
  const configuredDirs = probe?.configuredWeightsDirs ?? [];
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
                  Autres réseaux : {probe.otherWeights.length} ({probe.otherWeights.slice(0, 3).join(', ')})
                </span>
              )}
            </div>
          </div>

          <div className={styles.diagRow}>
            <span className={styles.diagLabel}>Poids optionnels</span>
            <div className={styles.diagValue}>
              <span className={optionalLoadedCount > 0 ? styles.badgeOk : styles.badgeIdle}>
                {optionalLoadedCount} / {LC0_OPTIONAL_PERSONALITY_WEIGHTS.length} personnalités Gyal / Leela actives
              </span>
              <div className={styles.maiaChips}>
                {LC0_OPTIONAL_PERSONALITY_WEIGHTS.map((w) => {
                  const ok = hasWeightFile(probe.otherWeights, w.fileName);
                  return (
                    <span
                      key={w.id}
                      className={ok ? styles.maiaChipOk : styles.maiaChipMiss}
                      title={ok ? `${w.fileName} chargé (${w.elo} Elo)` : `${w.fileName} non chargé`}
                    >
                      {w.label}
                    </span>
                  );
                })}
              </div>
              <div className="muted small" style={{ width: '100%' }}>
                Les modèles Gyal se récupèrent ici :{' '}
                <a
                  className={styles.sourceLink}
                  href={LC0_GYAL_WEIGHTS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {LC0_GYAL_WEIGHTS_URL}
                </a>
              </div>
              {probe.engine ? (
                <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
                  <div className="row" style={{ gap: 6, alignItems: 'center' }}>
                    <div style={{ flex: 1 }}>
                      <PathPickerInput
                        mode="dir"
                        value={newWeightsDir}
                        onChange={setNewWeightsDir}
                        placeholder="/chemin/vers/poids-lc0 (ex. Gyal)"
                        title="Choisir un dossier contenant des poids Lc0 (.pb / .pb.gz)"
                      />
                    </div>
                    <button
                      type="button"
                      className="primary"
                      disabled={busy || !newWeightsDir.trim()}
                      onClick={addWeightsDir}
                    >
                      Charger
                    </button>
                  </div>
                  {configuredDirs.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {configuredDirs.map((dir) => (
                        <div key={dir} className="row" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <code className="mono small muted">{dir}</code>
                          <button type="button" disabled={busy} onClick={() => removeWeightsDir(dir)}>
                            Retirer
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  {dirMsg && <span className={dirMsg.ok ? 'note ok small' : 'note err small'} role="status">{dirMsg.text}</span>}
                </div>
              ) : (
                <span className="muted small">
                  Détectez ou installez Lc0 d’abord pour charger un dossier de poids personnalisé (`.pb` / `.pb.gz`).
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
