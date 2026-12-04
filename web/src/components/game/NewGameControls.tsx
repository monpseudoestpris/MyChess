import { useEffect, useState } from 'react';
import type { EngineConfig, PersonalityFileInfo } from '@rcg/shared';
import { api } from '../../services/apiClient';
import type { GameSettings, Phase, SideConfig } from '../../state/useChessApp';

interface Props {
  engines: EngineConfig[];
  settings: GameSettings;
  onSettings: (s: GameSettings) => void;
  phase: Phase;
  onStart: () => void;
  onPause: () => void;
  onStop: () => void;
  onUndo: () => void;
  onResign: () => void;
  onOpenEngines: () => void;
}

function SideEditor({ label, side, engines, onChange }: { label: string; side: SideConfig; engines: EngineConfig[]; onChange: (s: SideConfig) => void }) {
  const [files, setFiles] = useState<PersonalityFileInfo[]>([]);
  useEffect(() => {
    if (side.kind === 'engine' && side.engineId) api.listPersonalities(side.engineId).then(setFiles).catch(() => setFiles([]));
    else setFiles([]);
  }, [side.kind, side.engineId]);
  const value = side.kind === 'human' ? 'human' : side.engineId ?? '';
  return (
    <fieldset className="side">
      <legend>{label}</legend>
      <select aria-label={`Joueur ${label}`} value={value} onChange={(e) => {
        const v = e.target.value;
        onChange(v === 'human' ? { kind: 'human' } : { kind: 'engine', engineId: v });
      }}>
        <option value="human">Humain</option>
        {side.kind === 'engine' && !side.engineId && <option value="" disabled>Choisir un moteur…</option>}
        {engines.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
      </select>
      {side.kind === 'engine' && (
        <select aria-label={`Personnalité ${label}`} value={side.personality ?? ''} onChange={(e) => onChange({ ...side, personality: e.target.value || undefined })}>
          <option value="">Personnalité par défaut</option>
          {files.map((f) => <option key={`${f.origin}${f.fileName}`} value={f.fileName}>{f.fileName.replace(/\.txt$/i, '')}{f.origin === 'app' ? ' (app)' : ''}</option>)}
        </select>
      )}
    </fieldset>
  );
}

export function NewGameControls(p: Props) {
  const { settings: s, phase } = p;
  const active = phase === 'running' || phase === 'paused' || phase === 'starting';
  const missing = (s.white.kind === 'engine' && !s.white.engineId) || (s.black.kind === 'engine' && !s.black.engineId);
  return (
    <section className="panel" aria-label="Partie">
      <h2>Partie</h2>
      <SideEditor label="Blancs" side={s.white} engines={p.engines} onChange={(white) => p.onSettings({ ...s, white })} />
      <SideEditor label="Noirs" side={s.black} engines={p.engines} onChange={(black) => p.onSettings({ ...s, black })} />
      {p.engines.length === 0 && <p className="note">Aucun moteur configuré. <button className="link" onClick={p.onOpenEngines}>Ajouter Rodent IV / V</button></p>}
      <div className="form-grid compact">
        <label>Minutes<input type="number" min={0} max={180} value={s.baseMin} onChange={(e) => p.onSettings({ ...s, baseMin: Math.max(0, Number(e.target.value)) })} /></label>
        <label>Incrément (s)<input type="number" min={0} max={60} value={s.incSec} disabled={s.baseMin === 0} onChange={(e) => p.onSettings({ ...s, incSec: Math.max(0, Number(e.target.value)) })} /></label>
        <label>Temps/coup (ms)<input type="number" min={50} step={100} value={s.moveTimeMs} disabled={s.baseMin > 0} onChange={(e) => p.onSettings({ ...s, moveTimeMs: Math.max(50, Number(e.target.value)) })} /></label>
      </div>
      <p className="muted small">{s.baseMin > 0 ? 'Pendule Fischer.' : 'Pas de pendule : temps fixe par coup pour les moteurs.'}</p>
      <div className="row wrap">
        <button className="primary" onClick={p.onStart} disabled={missing || phase === 'starting'}>{active ? 'Recommencer' : 'Nouvelle partie'}</button>
        {(phase === 'running' || phase === 'paused') && <button onClick={p.onPause}>{phase === 'paused' ? 'Reprendre' : 'Pause'}</button>}
        {active && <button onClick={p.onStop}>Arrêter</button>}
        <button onClick={p.onUndo} disabled={phase === 'starting'}>↶ Annuler</button>
        {phase === 'running' && <button onClick={p.onResign}>Abandonner</button>}
      </div>
    </section>
  );
}
