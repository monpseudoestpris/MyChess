import { useState } from 'react';
import type { EngineConfig, EngineDialect, UciOption } from '@rcg/shared';
import { api, type InspectResult } from '../../services/apiClient';
import { Icon } from '../ui/Icon';

interface Props { engines: EngineConfig[]; onChanged: () => void; onClose: () => void }

const DIALECTS: Array<[EngineDialect, string]> = [['rodent4', 'Rodent IV'], ['rodent5', 'Rodent V'], ['generic-uci', 'Autre moteur UCI']];

export function EngineManagerModal({ engines, onChanged, onClose }: Props) {
  const [name, setName] = useState('');
  const [path, setPath] = useState('');
  const [dialect, setDialect] = useState<EngineDialect>('rodent4');
  const [allOptions, setAllOptions] = useState(false);
  const [dir, setDir] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [inspect, setInspect] = useState<{ id: string; res: InspectResult } | null>(null);

  const add = async () => {
    setBusy(true); setMsg(null);
    try {
      const cfg = await api.addEngine({
        name: name.trim() || path.split('/').pop() || 'Moteur', binaryPath: path.trim(), args: [], dialect,
        ...(dir.trim() ? { personalitiesDir: dir.trim() } : {}), ...(dialect === 'rodent5' && allOptions ? { allOptions: true } : {}),
      });
      setName(''); setPath(''); setDir('');
      setMsg({ ok: true, text: `« ${cfg.name} » ajouté.` });
      onChanged();
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'Erreur' }); }
    finally { setBusy(false); }
  };

  const test = async (id: string) => {
    setBusy(true); setMsg(null);
    try {
      let res = await api.inspect(id);
      const cfg = engines.find((e) => e.id === id);
      // Le type détecté par `id name` fait foi : on corrige la config (Rodent V → alloptions pour voir tous les paramètres).
      if (cfg && res.dialect !== 'generic-uci' && (res.dialect !== cfg.dialect || (res.dialect === 'rodent5' && !cfg.allOptions))) {
        await api.updateEngine(id, { dialect: res.dialect, allOptions: res.dialect === 'rodent5' });
        onChanged();
        res = await api.inspect(id);
        setMsg({ ok: true, text: `Type corrigé : ${res.dialect === 'rodent5' ? 'Rodent V (alloptions activé)' : 'Rodent IV'}.` });
      }
      setInspect({ id, res });
    }
    catch (e) { setMsg({ ok: false, text: `Échec du test : ${e instanceof Error ? e.message : 'Erreur'}` }); }
    finally { setBusy(false); }
  };

  const remove = async (id: string) => { await api.removeEngine(id); if (inspect?.id === id) setInspect(null); onChanged(); };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-label="Gestionnaire de moteurs" onClick={(e) => e.stopPropagation()}>
        <header className="modal-head"><h2>Moteurs UCI</h2><button onClick={onClose} aria-label="Fermer"><Icon name="close" size={16} /></button></header>
        <section>
          <h3>Ajouter un moteur</h3>
          <div className="form-grid">
            <label>Chemin du binaire (absolu)<input value={path} onChange={(e) => setPath(e.target.value)} placeholder="/home/moi/rodent/rodent-iv" spellCheck={false} /></label>
            <label>Nom affiché<input value={name} onChange={(e) => setName(e.target.value)} placeholder="Rodent IV" /></label>
            <label>Type
              <select value={dialect} onChange={(e) => setDialect(e.target.value as EngineDialect)}>
                {DIALECTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
            <label>Dossier personalities/ (optionnel)<input value={dir} onChange={(e) => setDir(e.target.value)} placeholder="détecté à côté du binaire" spellCheck={false} /></label>
          </div>
          {dialect === 'rodent5' && (
            <label className="check"><input type="checkbox" checked={allOptions} onChange={(e) => setAllOptions(e.target.checked)} /> Lancer avec <code>alloptions</code> (expose tous les paramètres)</label>
          )}
          <div className="row"><button className="primary" disabled={busy || !path.trim()} onClick={add}>Ajouter</button></div>
          {msg && <p className={msg.ok ? 'note ok' : 'note err'} role="status">{msg.text}</p>}
        </section>
        <section>
          <h3>Moteurs configurés</h3>
          {engines.length === 0 && <p className="muted">Aucun moteur. Ajoutez le binaire de Rodent IV ou V ci-dessus.</p>}
          <ul className="engine-list">
            {engines.map((e) => (
              <li key={e.id}>
                <div><strong>{e.name}</strong> <span className="chip">{DIALECTS.find(([d]) => d === e.dialect)?.[1]}</span><div className="muted mono small">{e.binaryPath}</div></div>
                <div className="row"><button disabled={busy} onClick={() => test(e.id)}>Tester</button><button onClick={() => remove(e.id)}>Retirer</button></div>
              </li>
            ))}
          </ul>
          {inspect && <InspectView res={inspect.res} />}
        </section>
      </div>
    </div>
  );
}

function InspectView({ res }: { res: InspectResult }) {
  const opts: UciOption[] = res.options;
  return (
    <div className="inspect">
      <p className="note ok"><Icon name="check" size={14} /> {res.identity.name ?? 'Moteur'} — {opts.length} options UCI exposées (type détecté : {res.dialect}).</p>
      <details><summary>Voir les options</summary>
        <table className="mono small"><tbody>
          {opts.map((o) => <tr key={o.name}><td>{o.name}</td><td>{o.type}</td><td>{o.default ?? ''}</td><td>{o.min !== undefined ? `${o.min}…${o.max}` : ''}</td></tr>)}
        </tbody></table>
      </details>
    </div>
  );
}
