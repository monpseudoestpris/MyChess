import { useEffect, useState } from 'react';
import type { OpeningBooksConfig, EngineConfig, PersonalityFileInfo } from '@rcg/shared';
import { api } from '../../services/apiClient';
import { Icon } from '../ui/Icon';
import type { GameSettings, Phase, RandomSetup, SideConfig } from '../../state/useChessApp';
import { RandomOpponentPanel } from './RandomOpponentPanel';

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
  booksConfig: OpeningBooksConfig;
  onOpenBooks: () => void;
  random: RandomSetup;
  onRandom: (r: RandomSetup) => void;
  onDraw: () => void;
  onStartRandom: () => void;
}

function SideEditor({
  label, side, engines, booksConfig, onChange,
}: {
  label: string; side: SideConfig; engines: EngineConfig[]; booksConfig: OpeningBooksConfig; onChange: (s: SideConfig) => void;
}) {
  const [files, setFiles] = useState<PersonalityFileInfo[]>([]);
  const selectedEngine = side.kind === 'engine' ? engines.find((e) => e.id === side.engineId) : undefined;
  const isStockfish = selectedEngine?.dialect === 'stockfish';
  const isRodent = selectedEngine?.dialect === 'rodent4' || selectedEngine?.dialect === 'rodent5';
  useEffect(() => {
    if (side.kind === 'engine' && side.engineId && !isStockfish) api.listPersonalities(side.engineId).then(setFiles).catch(() => setFiles([]));
    else setFiles([]);
  }, [side.kind, side.engineId, isStockfish]);
  const value = side.kind === 'human' ? 'human' : side.engineId ?? '';
  const strengthMode = side.elo !== undefined ? 'elo' : side.skillLevel !== undefined ? 'skill' : 'max';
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
      {side.kind === 'engine' && !isStockfish && (
        <select aria-label={`Personnalité ${label}`} value={side.personality ?? ''} onChange={(e) => onChange({ ...side, personality: e.target.value || undefined })}>
          <option value="">Personnalité par défaut</option>
          {files.map((f) => <option key={`${f.origin}${f.fileName}`} value={f.fileName}>{f.fileName.replace(/\.txt$/i, '')}{f.origin === 'app' ? ' (app)' : ''}</option>)}
        </select>
      )}
      {side.kind === 'engine' && isRodent && booksConfig.books.length > 0 && (
        <select aria-label={`Opening book ${label}`} value={side.bookPath ?? ''} onChange={(e) => onChange({ ...side, bookPath: e.target.value || undefined })}>
          <option value="">Livre par défaut du moteur</option>
          <option value="__random__">Livre au hasard ({booksConfig.books.length})</option>
          {booksConfig.books.map((b) => <option key={b.path} value={b.path}>Livre : {b.label}</option>)}
        </select>
      )}
      {side.kind === 'engine' && isStockfish && (
        <div className="row wrap">
          <select aria-label={`Force ${label}`} value={strengthMode} onChange={(e) => {
            const m = e.target.value;
            if (m === 'max') onChange({ kind: 'engine', engineId: side.engineId });
            else if (m === 'elo') onChange({ kind: 'engine', engineId: side.engineId, elo: 1800 });
            else onChange({ kind: 'engine', engineId: side.engineId, skillLevel: 10 });
          }}>
            <option value="max">Force maximale</option>
            <option value="elo">Elo limité (1320–3190)</option>
            <option value="skill">Niveau (0–20)</option>
          </select>
          {strengthMode === 'elo' && (
            <input className="mono" type="number" min={1320} max={3190} step={50} style={{ width: 84 }}
              aria-label={`Elo ${label}`} value={side.elo ?? 1800}
              onChange={(e) => onChange({ ...side, elo: Math.min(3190, Math.max(1320, Number(e.target.value) || 1320)) })} />
          )}
          {strengthMode === 'skill' && (
            <input className="mono" type="number" min={0} max={20} step={1} style={{ width: 68 }}
              aria-label={`Niveau ${label}`} value={side.skillLevel ?? 10}
              onChange={(e) => onChange({ ...side, skillLevel: Math.min(20, Math.max(0, Number(e.target.value) || 0)) })} />
          )}
        </div>
      )}
    </fieldset>
  );
}

export function NewGameControls(p: Props) {
  const [mode, setMode] = useState<'classic' | 'random'>('classic');
  const { settings: s, phase } = p;
  const active = phase === 'running' || phase === 'paused' || phase === 'starting';
  const missing = (s.white.kind === 'engine' && !s.white.engineId) || (s.black.kind === 'engine' && !s.black.engineId);
  return (
    <section className="panel" aria-label="Partie">
      <div className="row between">
        <h2>Partie</h2>
        <div className="seg" role="tablist" aria-label="Type de partie">
          <button role="tab" aria-selected={mode === 'classic'} className={mode === 'classic' ? 'on' : ''} disabled={active} onClick={() => setMode('classic')}>Classique</button>
          <button role="tab" aria-selected={mode === 'random'} className={mode === 'random' ? 'on' : ''} disabled={active} onClick={() => setMode('random')}>Aléatoire</button>
        </div>
      </div>
      {mode === 'classic' ? (
        <>
          <SideEditor label="Blancs" side={s.white} engines={p.engines} booksConfig={p.booksConfig} onChange={(white) => p.onSettings({ ...s, white })} />
          <SideEditor label="Noirs" side={s.black} engines={p.engines} booksConfig={p.booksConfig} onChange={(black) => p.onSettings({ ...s, black })} />
          {p.engines.length === 0 && <p className="note">Aucun moteur configuré. <button className="link" onClick={p.onOpenEngines}>Ajouter un moteur (Stockfish, Rodent…)</button></p>}
        </>
      ) : (
        <RandomOpponentPanel
          engines={p.engines} booksConfig={p.booksConfig} random={p.random} onRandom={p.onRandom}
          phase={phase} onDraw={p.onDraw} onStart={p.onStartRandom} onOpenBooks={p.onOpenBooks}
        />
      )}
      <div className="form-grid compact">
        <label>Minutes<input type="number" min={0} max={180} value={s.baseMin} onChange={(e) => p.onSettings({ ...s, baseMin: Math.max(0, Number(e.target.value)) })} /></label>
        <label>Incrément (s)<input type="number" min={0} max={60} value={s.incSec} disabled={s.baseMin === 0} onChange={(e) => p.onSettings({ ...s, incSec: Math.max(0, Number(e.target.value)) })} /></label>
        <label>Temps/coup (ms)<input type="number" min={50} step={100} value={s.moveTimeMs} disabled={s.baseMin > 0} onChange={(e) => p.onSettings({ ...s, moveTimeMs: Math.max(50, Number(e.target.value)) })} /></label>
      </div>
      <p className="muted small">{s.baseMin > 0 ? 'Pendule Fischer.' : 'Pas de pendule : temps fixe par coup pour les moteurs.'}</p>
      <div className="row wrap">
        {mode === 'classic' && <button className="primary" onClick={p.onStart} disabled={missing || phase === 'starting'}><Icon name={active ? 'reset' : 'play'} size={16} />{active ? 'Recommencer' : 'Nouvelle partie'}</button>}
        {(phase === 'running' || phase === 'paused') && <button onClick={p.onPause}><Icon name={phase === 'paused' ? 'play' : 'pause'} size={16} />{phase === 'paused' ? 'Reprendre' : 'Pause'}</button>}
        {active && <button onClick={p.onStop}><Icon name="stop" size={16} />Arrêter</button>}
        <button onClick={p.onUndo} disabled={phase === 'starting'}><Icon name="undo" size={16} /> Annuler</button>
        {phase === 'running' && <button onClick={p.onResign}><Icon name="flag" size={16} />Abandonner</button>}
      </div>
    </section>
  );
}
