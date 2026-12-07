import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  parsePersonality, personalityToMap, removePersonalityOption, serializePersonality, setPersonalityOption,
  type EngineConfig, type PersonalityCatalogItem, type PersonalityFileInfo,
} from '@rcg/shared';
import { api, type InspectResult } from '../../services/apiClient';
import { Icon } from '../ui/Icon';
import { PersonalityListSidebar } from './PersonalityListSidebar';
import { PersonalityStyleSliders } from './PersonalityStyleSliders';
import { PersonalityRawEditor } from './PersonalityRawEditor';
import { PersonalitySliderGroup, type EditorItem } from './PersonalitySliderGroup';

interface Props {
  engines: EngineConfig[];
  initialFile?: { engineId: string; fileName: string } | null;
  onUse: (engineId: string, fileName: string, side: 'white' | 'black') => void;
}

const SKIP = new Set(['hash', 'threads', 'ponder', 'multipv', 'personalityfile', 'uci_analysemode', 'clear hash']);

function toItems(catalog: PersonalityCatalogItem[], inspect: InspectResult | null): EditorItem[] {
  // Rodent masque l'essentiel de ses paramètres en UCI : le catalogue reste donc toujours affiché,
  // et la découverte ajoute seulement les options supplémentaires réellement exposées.
  const items: EditorItem[] = [...catalog];
  if (inspect) {
    const known = new Set(catalog.map((c) => c.name.toLowerCase()));
    for (const o of inspect.options) {
      const key = o.name.toLowerCase();
      if (known.has(key) || SKIP.has(key) || o.type === 'button') continue;
      items.push({
        name: o.name, group: 'Autres options UCI', label: o.name, description: 'Option exposée par le moteur.',
        type: o.type === 'spin' ? 'spin' : o.type === 'check' ? 'check' : 'string',
        ...(o.min !== undefined ? { min: o.min } : {}), ...(o.max !== undefined ? { max: o.max } : {}),
        ...(o.default !== undefined ? { default: o.default } : {}), ...(o.vars ? { vars: o.vars } : {}), dialects: [],
      });
    }
  }
  return items;
}

export function PersonalityStudio({ engines, initialFile, onUse }: Props) {
  const [engineId, setEngineId] = useState<string>(() => initialFile?.engineId || engines[0]?.id || '');
  const engine = engines.find((e) => e.id === engineId);
  const [files, setFiles] = useState<PersonalityFileInfo[]>([]);
  const [current, setCurrent] = useState<PersonalityFileInfo | null>(null);
  const [original, setOriginal] = useState('');
  const [text, setText] = useState('');
  const [catalog, setCatalog] = useState<PersonalityCatalogItem[]>([]);
  const [inspect, setInspect] = useState<InspectResult | null>(null);
  const [target, setTarget] = useState<'app' | 'engine'>('app');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [tab, setTab] = useState<'visual' | 'raw'>('visual');

  useEffect(() => {
    if (initialFile?.engineId && engines.some((e) => e.id === initialFile.engineId)) {
      setEngineId(initialFile.engineId);
    } else if (!engineId && engines[0]) {
      setEngineId(engines[0].id);
    }
  }, [engines, engineId, initialFile]);

  const refresh = useCallback(async (id: string) => {
    const all = await api.listPersonalities(id);
    // Les 60 personnalités officielles sont protégées en lecture seule dans la Galerie Officielle.
    const customOnly = all.filter((f) => !f.official);
    setFiles(customOnly);
    return customOnly;
  }, []);

  const open = useCallback(async (f: PersonalityFileInfo, targetEngineId?: string) => {
    const eid = targetEngineId ?? engine?.id;
    if (!eid) return;
    try {
      const content = await api.readPersonality(eid, f.fileName);
      setCurrent(f); setText(content); setOriginal(content); setTarget(f.origin); setMsg(null);
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'Erreur' }); }
  }, [engine?.id]);

  useEffect(() => {
    if (!engine) return;
    setCurrent(null); setText(''); setOriginal(''); setInspect(null); setMsg(null);
    refresh(engine.id)
      .then((customOnly) => {
        if (initialFile && initialFile.engineId === engine.id) {
          const match = customOnly.find((f) => f.fileName === initialFile.fileName);
          if (match) void open(match, engine.id);
        }
      })
      .catch(() => setFiles([]));
    api.catalog(engine.dialect).then(setCatalog).catch(() => setCatalog([]));
  }, [engine, refresh, initialFile, open]);

  const style = 'setoption'; // tous les fichiers Rodent (IV et V) utilisent `setoption name X value Y`
  const doc = useMemo(() => parsePersonality(text), [text]);
  const map = useMemo(() => new Map([...personalityToMap(doc)].map(([k, v]) => [k.toLowerCase(), v])), [doc]);
  const items = useMemo(() => toItems(catalog, inspect), [catalog, inspect]);
  const dirty = text !== original;

  const discover = async () => {
    if (!engine) return;
    setMsg(null);
    try { setInspect(await api.inspect(engine.id)); }
    catch (e) { setMsg({ ok: false, text: `Découverte impossible : ${e instanceof Error ? e.message : 'Erreur'}` }); }
  };

  const save = async (file: string, tgt: 'app' | 'engine', content: string) => {
    if (!engine) return;
    try {
      await api.savePersonality(engine.id, file, content, tgt, tgt === 'engine' && engine.dialect === 'rodent4');
      await refresh(engine.id);
      setOriginal(content);
      setMsg({ ok: true, text: `Enregistré : ${file}` });
      return true;
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'Erreur' }); return false; }
  };

  const create = async (file: string) => {
    if (await save(file, 'app', '')) { setCurrent({ fileName: file, origin: 'app' }); setText(''); setOriginal(''); setTarget('app'); }
  };

  const duplicate = async () => {
    if (!current) return;
    const base = current.fileName.replace(/\.txt$/i, '');
    const copy = `${base}-copie.txt`;
    if (await save(copy, 'app', text)) setCurrent({ fileName: copy, origin: 'app' });
  };

  const remove = async () => {
    if (!engine || !current) return;
    if (!window.confirm(`Supprimer « ${current.fileName} » (${current.origin}) ?`)) return;
    try {
      await api.deletePersonality(engine.id, current.fileName, current.origin);
      setCurrent(null); setText(''); setOriginal(''); await refresh(engine.id);
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'Erreur' }); }
  };

  if (engines.length === 0) {
    return <section className="panel"><h2>Atelier Sur-Mesure</h2><p className="muted">Ajoutez d'abord un moteur Rodent via « Moteurs ».</p></section>;
  }

  return (
    <section className="studio" aria-label="Atelier de personnalités sur-mesure">
      <header className="studio-head">
        <h2>Fichiers sur-mesure</h2>
        <label className="field-inline"><span>Moteur</span>
          <select value={engineId} onChange={(e) => setEngineId(e.target.value)}>{engines.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select>
        </label>
        <button type="button" onClick={discover} title="Lance le moteur pour lister toutes ses options">
          <Icon name="search" size={15} />
          Découvrir les options
        </button>
      </header>
      <div className="studio-body">
        <PersonalityListSidebar
          files={files} selected={current?.fileName ?? null} onSelect={(f) => void open(f)} onNew={create}
          onDuplicate={duplicate} onDelete={remove} canModify={!!current}
        />
        <div className="studio-main">
          {msg && <p className={msg.ok ? 'note ok' : 'note err'} role="status">{msg.text}</p>}
          {!current ? (
            <p className="muted">
              Sélectionnez une création existante, créez un nouveau fichier ou cliquez sur « Dupliquer dans l’Atelier Sur-Mesure » depuis la Galerie Officielle.
            </p>
          ) : (
            <>
              <div className="row wrap between">
                <div className="seg" role="tablist">
                  <button type="button" role="tab" aria-selected={tab === 'visual'} className={tab === 'visual' ? 'on' : ''} onClick={() => setTab('visual')}>Visuel</button>
                  <button type="button" role="tab" aria-selected={tab === 'raw'} className={tab === 'raw' ? 'on' : ''} onClick={() => setTab('raw')}>Fichier .txt</button>
                </div>
                <div className="row wrap">
                  <label className="field-inline"><span>Enregistrer dans</span>
                    <select value={engine?.dialect === 'stockfish' ? 'app' : target} onChange={(e) => setTarget(e.target.value as 'app' | 'engine')}>
                      <option value="app">Dossier de l'application</option>
                      {engine?.dialect !== 'stockfish' && <option value="engine">Dossier du moteur</option>}
                    </select>
                  </label>
                  <button type="button" className="primary" disabled={!dirty && target === current.origin} onClick={() => save(current.fileName, target, text)}>
                    <Icon name="save" size={15} />
                    Enregistrer{dirty ? <span className="dirty-dot" aria-label="modifications non enregistrées" /> : null}
                  </button>
                </div>
              </div>
              {target === 'engine' && <p className="note">Écriture dans le dossier du moteur{engine?.dialect === 'rodent4' ? ' (basic.ini sera mis à jour)' : ''}.</p>}
              {tab === 'visual' ? (
                <div className="studio-visual">
                  <PersonalityStyleSliders
                    dialect={engine?.dialect ?? 'generic-uci'}
                    getValue={(n) => map.get(n.toLowerCase())}
                    onChange={(names, v) => setText(names.reduce((d, n) => serializePersonality(setPersonalityOption(parsePersonality(d), n, v, style)), text))}
                  />
                  <PersonalitySliderGroup
                    items={items}
                    getValue={(n) => map.get(n.toLowerCase())}
                    onChange={(n, v) => setText(serializePersonality(setPersonalityOption(doc, n, v, style)))}
                    onReset={(n) => setText(serializePersonality(removePersonalityOption(doc, n)))}
                  />
                </div>
              ) : <PersonalityRawEditor text={text} original={original} onChange={setText} />}
              <div className="row wrap">
                <span className="muted small grow-label">Jouer avec cette personnalité :</span>
                <button type="button" disabled={dirty} onClick={() => onUse(engineId, current.fileName, 'white')}>Blancs</button>
                <button type="button" disabled={dirty} onClick={() => onUse(engineId, current.fileName, 'black')}>Noirs</button>
                {dirty && <span className="muted small">(enregistrez d'abord)</span>}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
