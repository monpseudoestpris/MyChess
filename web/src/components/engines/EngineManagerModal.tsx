import { useState } from 'react';
import type { EngineConfig, EngineDialect, UciOption } from '@rcg/shared';
import { api, type InspectResult } from '../../services/apiClient';
import { PathPickerInput } from '../ui/FilePickerModal';
import { Icon } from '../ui/Icon';
import { EngineInstallerTab } from './EngineInstallerTab';
import { Lc0DiagnosticPanel } from './Lc0DiagnosticPanel';

interface Props { engines: EngineConfig[]; onChanged: () => void | Promise<void>; onClose: () => void }

const DIALECTS: Array<[EngineDialect, string]> = [
  ['rodent4', 'Rodent IV'],
  ['rodent5', 'Rodent V'],
  ['stockfish', 'Stockfish'],
  ['lc0', 'Lc0 (Leela Chess Zero)'],
  ['generic-uci', 'Autre moteur UCI'],
];

const DIALECT_LABEL: Record<EngineDialect, string> = {
  rodent4: 'Rodent IV',
  rodent5: 'Rodent V (alloptions activé)',
  stockfish: 'Stockfish',
  lc0: 'Lc0 (Leela Chess Zero)',
  'generic-uci': 'Autre moteur UCI',
};

export function EngineManagerModal({ engines, onChanged, onClose }: Props) {
  const [tab, setTab] = useState<'configured' | 'install'>('configured');
  const [name, setName] = useState('');
  const [path, setPath] = useState('');
  const [dialect, setDialect] = useState<EngineDialect>('rodent4');
  const [allOptions, setAllOptions] = useState(false);
  const [dir, setDir] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [inspect, setInspect] = useState<{ id: string; res: InspectResult } | null>(null);
  const [draftOpts, setDraftOpts] = useState<Record<string, string>>({});
  const [saveMsg, setSaveMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const add = async () => {
    setBusy(true); setMsg(null);
    try {
      const cfg = await api.addEngine({
        name: name.trim() || path.split('/').pop() || 'Moteur', binaryPath: path.trim(), args: [], dialect,
        ...(dialect !== 'stockfish' && dialect !== 'lc0' && dir.trim() ? { personalitiesDir: dir.trim() } : {}),
        ...(dialect === 'rodent5' && allOptions ? { allOptions: true } : {}),
      });
      setName(''); setPath(''); setDir('');
      setMsg({ ok: true, text: `« ${cfg.name} » ajouté.` });
      onChanged();
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'Erreur' }); }
    finally { setBusy(false); }
  };

  const test = async (id: string) => {
    setBusy(true); setMsg(null); setSaveMsg(null);
    try {
      let res = await api.inspect(id);
      const cfg = engines.find((e) => e.id === id);
      // Le type détecté par `id name` fait foi : on corrige la config (Rodent V → alloptions pour voir tous les paramètres).
      if (cfg && res.dialect !== 'generic-uci' && (res.dialect !== cfg.dialect || (res.dialect === 'rodent5' && !cfg.allOptions))) {
        await api.updateEngine(id, { dialect: res.dialect, allOptions: res.dialect === 'rodent5' });
        await onChanged();
        res = await api.inspect(id);
        setMsg({ ok: true, text: `Type corrigé : ${DIALECT_LABEL[res.dialect]}.` });
      }
      setInspect({ id, res });
      setDraftOpts({ ...(cfg?.options ?? {}) });
    }
    catch (e) { setMsg({ ok: false, text: `Échec du test : ${e instanceof Error ? e.message : 'Erreur'}` }); }
    finally { setBusy(false); }
  };

  const saveOptions = async (id: string) => {
    setBusy(true); setMsg(null); setSaveMsg(null);
    try {
      const updated = await api.updateEngine(id, { options: draftOpts });
      setDraftOpts({ ...(updated.options ?? {}) });
      await onChanged();
      setSaveMsg({ ok: true, text: 'Options enregistrées ! Elles seront appliquées à chaque démarrage du moteur.' });
    } catch (e) { setSaveMsg({ ok: false, text: e instanceof Error ? e.message : 'Erreur' }); }
    finally { setBusy(false); }
  };

  const remove = async (id: string) => { await api.removeEngine(id); if (inspect?.id === id) setInspect(null); onChanged(); };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-label="Gestionnaire de moteurs" onClick={(e) => e.stopPropagation()}>
        <header className="modal-head"><h2>Moteurs UCI</h2><button onClick={onClose} aria-label="Fermer"><Icon name="close" size={16} /></button></header>
        <div className="row" role="tablist" aria-label="Gestion des moteurs" style={{ marginBottom: 14, borderBottom: '1px solid var(--border)', paddingBottom: 10 }}>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'configured'}
            className={tab === 'configured' ? 'primary' : undefined}
            onClick={() => setTab('configured')}
          >
            <Icon name="engine" size={14} /> Moteurs configurés ({engines.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'install'}
            className={tab === 'install' ? 'primary' : undefined}
            onClick={() => setTab('install')}
          >
            <Icon name="download" size={14} /> Télécharger & installer
          </button>
        </div>
        {tab === 'install' ? (
          <>
            <Lc0DiagnosticPanel onChanged={onChanged} />
            <EngineInstallerTab engines={engines} onChanged={onChanged} />
          </>
        ) : (
          <>
        <Lc0DiagnosticPanel onChanged={onChanged} onOpenInstaller={() => setTab('install')} />
        <section>
          <h3>Ajouter un moteur</h3>
          <div className="form-grid">
            <label>Chemin du binaire (absolu)
              <PathPickerInput mode="file" value={path} onChange={setPath} placeholder="/usr/games/stockfish" title="Choisir le binaire du moteur" />
            </label>
            <label>Nom affiché<input value={name} onChange={(e) => setName(e.target.value)} placeholder="Stockfish / Rodent IV" /></label>
            <label>Type
              <select value={dialect} onChange={(e) => setDialect(e.target.value as EngineDialect)}>
                {DIALECTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
            {dialect !== 'stockfish' && dialect !== 'lc0' && (
              <label>Dossier personalities/ (optionnel)
                <PathPickerInput mode="dir" value={dir} onChange={setDir} placeholder="détecté à côté du binaire" title="Choisir le dossier personalities/" />
              </label>
            )}
          </div>
          {dialect === 'rodent5' && (
            <label className="check"><input type="checkbox" checked={allOptions} onChange={(e) => setAllOptions(e.target.checked)} /> Lancer avec <code>alloptions</code> (expose tous les paramètres)</label>
          )}
          <div className="row"><button className="primary" disabled={busy || !path.trim()} onClick={add}>Ajouter</button></div>
          {msg && <p className={msg.ok ? 'note ok' : 'note err'} role="status">{msg.text}</p>}
        </section>
        <section>
          <h3>Moteurs configurés</h3>
          {engines.length === 0 && <p className="muted">Aucun moteur. Ajoutez un binaire (Stockfish, Rodent IV/V, UCI) ci-dessus.</p>}
          <ul className="engine-list">
            {engines.map((e) => {
              const threads = e.options?.Threads ?? e.options?.threads;
              const hash = e.options?.Hash ?? e.options?.hash;
              return (
                <li key={e.id}>
                  <div>
                    <strong>{e.name}</strong>{' '}
                    <span className="chip">{DIALECTS.find(([d]) => d === e.dialect)?.[1]}</span>
                    {threads && <span className="chip mono" style={{ marginLeft: 4 }}>{threads} threads</span>}
                    {hash && <span className="chip mono" style={{ marginLeft: 4 }}>Hash {hash} Mo</span>}
                    <div className="muted mono small">{e.binaryPath}</div>
                  </div>
                  <div className="row"><button disabled={busy} onClick={() => test(e.id)}>Options / Tester</button><button onClick={() => remove(e.id)}>Retirer</button></div>
                </li>
              );
            })}
          </ul>
          {inspect && (
            <InspectView
              key={inspect.id}
              res={inspect.res}
              draftOpts={draftOpts}
              busy={busy}
              saveMsg={saveMsg}
              onOptChange={(k, v) => {
                setSaveMsg(null);
                setDraftOpts((prev) => {
                  const next = { ...prev };
                  if (v === '') delete next[k];
                  else next[k] = v;
                  return next;
                });
              }}
              onSave={() => saveOptions(inspect.id)}
            />
          )}
        </section>
          </>
        )}
      </div>
    </div>
  );
}

const COMMON_OPTIONS = new Set([
  'threads', 'hash', 'move overhead', 'moveoverheadms', 'skill level', 'uci_limitstrength', 'uci_elo', 'uci_showwdl', 'ponder', 'syzygypath',
  'weightsfile', 'backend', 'nncachesize',
]);

function InspectView({
  res, draftOpts, busy, saveMsg, onOptChange, onSave,
}: {
  res: InspectResult;
  draftOpts: Record<string, string>;
  busy: boolean;
  saveMsg: { ok: boolean; text: string } | null;
  onOptChange: (name: string, value: string) => void;
  onSave: () => void;
}) {
  const opts: UciOption[] = res.options;
  const configurable = opts.filter((o) => o.type !== 'button' && COMMON_OPTIONS.has(o.name.toLowerCase()));
  return (
    <div className="inspect">
      <p className="note ok"><Icon name="check" size={14} /> {res.identity.name ?? 'Moteur'} — {opts.length} options UCI exposées (type détecté : {res.dialect}).</p>
      {configurable.length > 0 && (
        <details open>
          <summary>Options par défaut ({configurable.length})</summary>
          <div className="form-grid" style={{ marginTop: 8 }}>
            {configurable.map((o) => {
              const val = draftOpts[o.name] ?? '';
              if (o.type === 'check') {
                const checked = (val || o.default) === 'true';
                return (
                  <label className="check" key={o.name}>
                    <input type="checkbox" checked={checked} onChange={(e) => onOptChange(o.name, e.target.checked ? 'true' : 'false')} />
                    {o.name}
                  </label>
                );
              }
              if (o.type === 'combo' && o.vars && o.vars.length > 0) {
                return (
                  <label key={o.name}>
                    {o.name}
                    <select value={val || o.default || ''} onChange={(e) => onOptChange(o.name, e.target.value)}>
                      {o.vars.map((v) => <option key={v} value={v}>{v}</option>)}
                    </select>
                  </label>
                );
              }
              return (
                <label key={o.name}>
                  {o.name} {o.min !== undefined ? `(${o.min}…${o.max})` : ''}
                  {o.type === 'string' && /path|file|book/i.test(o.name) ? (
                    <PathPickerInput
                      mode={/path$/i.test(o.name) ? 'dir' : 'file'}
                      value={val}
                      placeholder={o.default ?? ''}
                      title={`Choisir : ${o.name}`}
                      onChange={(v) => onOptChange(o.name, v)}
                    />
                  ) : (
                    <input
                      type={o.type === 'spin' ? 'number' : 'text'}
                      min={o.min}
                      max={o.max}
                      placeholder={o.default ?? ''}
                      value={val}
                      onChange={(e) => onOptChange(o.name, e.target.value)}
                      spellCheck={false}
                    />
                  )}
                </label>
              );
            })}
          </div>
          <div className="row" style={{ marginTop: 8 }}>
            <button className="primary" disabled={busy} onClick={onSave}>Enregistrer les options</button>
          </div>
          {saveMsg && <p className={saveMsg.ok ? 'note ok' : 'note err'} role="status" style={{ marginTop: 8 }}>{saveMsg.text}</p>}
        </details>
      )}
      <details><summary>Voir toutes les options ({opts.length})</summary>
        <table className="mono small"><tbody>
          {opts.map((o) => {
            const saved = draftOpts[o.name];
            return (
              <tr key={o.name}>
                <td>{o.name}</td>
                <td>{o.type}</td>
                <td>{saved ? <><strong>{saved}</strong> <span className="muted">(défaut {o.default ?? ''})</span></> : (o.default ?? '')}</td>
                <td>{o.min !== undefined ? `${o.min}…${o.max}` : ''}</td>
              </tr>
            );
          })}
        </tbody></table>
      </details>
    </div>
  );
}
