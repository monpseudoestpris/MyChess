import { useEffect, useState } from 'react';
import type { EngineConfig, OpeningBooksConfig } from '@rcg/shared';
import { api } from '../../services/apiClient';
import type { Phase, RandomSetup } from '../../state/useChessApp';
import { Icon } from '../ui/Icon';
import { ARCHETYPES, type ArchetypeId } from '../../domain/randomArchetypes';

interface Props {
  engines: EngineConfig[];
  booksConfig: OpeningBooksConfig;
  random: RandomSetup;
  onRandom: (r: RandomSetup) => void;
  phase: Phase;
  onDraw: () => void;
  onStart: () => void;
  onOpenBooks: () => void;
}

const NAME_RE = /^[\w-]{1,48}$/;

function StyleReveal({ style }: { style: { aggressivity: number; solidity: number; activity: number } }) {
  const rows: Array<[string, number]> = [['Agressivité', style.aggressivity], ['Solidité', style.solidity], ['Activité', style.activity]];
  return (
    <div className="profile" aria-label="Style révélé">
      {rows.map(([label, v]) => (
        <div key={label} className="bar-row">
          <span className="small">{label}</span>
          <div className="bar" title={`${v} %`}><div style={{ width: `${Math.min(100, (v / 400) * 100)}%` }} /></div>
        </div>
      ))}
    </div>
  );
}

export function RandomOpponentPanel({ engines, booksConfig, random, onRandom, phase, onDraw, onStart, onOpenBooks }: Props) {
  const { opp } = random;
  const engineName = engines.find((e) => e.id === opp?.engineId)?.name ?? '';
  const inGame = phase === 'running' || phase === 'paused' || phase === 'starting';
  const finished = !!opp && random.played && !inGame;
  const [file, setFile] = useState('');
  const [target, setTarget] = useState<'app' | 'engine'>('app');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const slug = file || opp?.slug || '';

  // Réinitialise le nom saisi et le message dès qu'on tire un nouvel adversaire (évite d'écraser le précédent).
  useEffect(() => { setFile(''); setMsg(null); }, [opp?.seed]);

  const save = async () => {
    if (!opp) return;
    setMsg(null);
    const cfg = engines.find((e) => e.id === opp.engineId);
    try {
      const existing = await api.listPersonalities(opp.engineId);
      const fileName = `${slug}.txt`;
      if (existing.some((f) => f.fileName === fileName && f.origin === target)) {
        if (!window.confirm(`Un fichier « ${fileName} » existe déjà (${target === 'app' ? 'application' : 'moteur'}). Le remplacer ?`)) return;
      }
      await api.savePersonality(opp.engineId, fileName, opp.text, target, target === 'engine' && cfg?.dialect === 'rodent4');
      setMsg({ ok: true, text: `Enregistrée : ${fileName} — disponible dans l'atelier Personnalités.` });
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'Erreur' }); }
  };

  return (
    <div className="random-panel">
      <div className="row wrap between">
        <span className="muted small">Je joue</span>
        <div className="seg" role="group" aria-label="Mon camp">
          {([['w', 'Blancs'], ['b', 'Noirs'], ['r', 'Au hasard']] as const).map(([v, l]) => (
            <button key={v} className={random.side === v ? 'on' : ''} aria-pressed={random.side === v} disabled={inGame} onClick={() => onRandom({ ...random, side: v })}>{l}</button>
          ))}
        </div>
      </div>
      <div className="row wrap between">
        <label className="muted small" htmlFor="rnd-style">Style de l'adversaire</label>
        <select id="rnd-style" value={random.archetype} disabled={inGame}
          onChange={(e) => onRandom({ ...random, archetype: e.target.value as ArchetypeId | 'any' })}>
          <option value="any">Au hasard</option>
          {ARCHETYPES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
        </select>
      </div>
      <div className="slider-row">
        <label htmlFor="rnd-elo">Force de l'adversaire <span className="muted small">UCI_Elo</span></label>
        <div className="ctl">
          <input id="rnd-elo" type="range" min={800} max={2800} step={50} value={random.elo} disabled={inGame}
            onChange={(e) => onRandom({ ...random, elo: Number(e.target.value) })} />
          <input className="mono num" type="number" min={800} max={2800} step={50} value={random.elo} disabled={inGame} aria-label="Elo"
            onChange={(e) => onRandom({ ...random, elo: Math.min(2800, Math.max(800, Number(e.target.value) || 800)) })} />
        </div>
      </div>

      <div className="row wrap between">
        <span className="muted small">Livres d'ouvertures</span>
        <div className="row">
          <span className="chip mono" title={booksConfig.dir ?? undefined}>
            {!booksConfig.dir
              ? 'Non configuré'
              : booksConfig.error
                ? 'Dossier invalide'
                : `${booksConfig.books.length} livre${booksConfig.books.length > 1 ? 's' : ''}`}
          </span>
          <button type="button" onClick={onOpenBooks} disabled={inGame}>
            <Icon name="book" size={14} />Configurer
          </button>
        </div>
      </div>

      {!opp ? (
        <button className="primary" onClick={onDraw}><Icon name="plus" size={16} />Tirer un adversaire</button>
      ) : (
        <div className="opp-card" aria-live="polite">
          <div className="opp-name">{opp.name}</div>
          <div className="row wrap">
            <span className="chip">{engineName || (opp.dialect === 'rodent5' ? 'Rodent V' : 'Rodent IV')}</span>
            <span className="muted small">{random.elo} Elo</span>
            {opp.book && <span className="chip">Livre aléatoire</span>}
          </div>
          {!finished && <p className="muted small">Son style{opp.book ? ' et son livre' : ''} restent secrets jusqu'à la fin de la partie.</p>}
          <div className="row wrap">
            <button className="primary" onClick={onStart} disabled={inGame}><Icon name="play" size={16} />{random.played ? 'Rejouer contre lui' : 'Jouer contre lui'}</button>
            <button onClick={onDraw} disabled={inGame}><Icon name="reset" size={16} />Autre adversaire</button>
          </div>
        </div>
      )}

      {finished && opp && (
        <div className="opp-reveal">
          <h3>Son style : {opp.archetype.label}</h3>
          <p className="muted small">{opp.archetype.blurb}</p>
          {opp.book && (
            <p className="small" style={{ margin: 0 }}>
              <span className="muted">Livre d'ouvertures : </span>
              <strong className="mono">{opp.book.label}</strong>{' '}
              <span className="muted mono small">({opp.book.fileName})</span>
            </p>
          )}
          <StyleReveal style={opp.style} />
          <h3>Garder cette personnalité ?</h3>
          <div className="row wrap">
            <input value={slug} onChange={(e) => setFile(e.target.value)} aria-label="Nom du fichier" spellCheck={false} />
            <select value={target} onChange={(e) => setTarget(e.target.value as 'app' | 'engine')} aria-label="Destination">
              <option value="app">Dossier de l'application</option>
              <option value="engine">Dossier du moteur</option>
            </select>
            <button className="primary" disabled={!NAME_RE.test(slug)} onClick={save}><Icon name="save" size={16} />Enregistrer</button>
          </div>
          {!NAME_RE.test(slug) && <p className="note err">Lettres, chiffres, « - » et « _ » uniquement.</p>}
          {msg && <p className={msg.ok ? 'note ok' : 'note err'} role="status">{msg.text}</p>}
        </div>
      )}
    </div>
  );
}
