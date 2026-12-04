import type { EngineDialect } from '@rcg/shared';

interface Macro { label: string; hint: string; params: string[] }

/** Curseurs de style : chacun règle réellement un petit groupe de paramètres du moteur (100 = neutre). */
const MACROS: Partial<Record<EngineDialect, Macro[]>> = {
  rodent4: [
    { label: 'Agressivité', hint: 'Attaque le roi adverse et lance ses pions', params: ['OwnAttack', 'PawnStorm'] },
    { label: 'Solidité', hint: "Se méfie de l'attaque adverse", params: ['OppAttack'] },
    { label: 'Activité', hint: 'Cherche des pièces actives et mobiles', params: ['OwnMobility'] },
  ],
  rodent5: [
    { label: 'Agressivité', hint: 'Attaque le roi adverse, crée des menaces', params: ['OppSafety', 'OwnThreats'] },
    { label: 'Solidité', hint: 'Protège son propre roi', params: ['OwnSafety'] },
    { label: 'Activité', hint: 'Cherche des pièces actives et mobiles', params: ['OwnMobility'] },
  ],
};

interface Props {
  dialect: EngineDialect;
  getValue: (name: string) => string | undefined;
  onChange: (names: string[], value: string) => void;
}

export function PersonalityStyleSliders({ dialect, getValue, onChange }: Props) {
  const macros = MACROS[dialect];
  if (!macros) return null;
  return (
    <div className="style-sliders" aria-label="Style de jeu">
      <h3>Style de jeu</h3>
      {macros.map((m) => {
        const current = Number(getValue(m.params[0] as string) ?? 100);
        return (
          <div className="slider-row" key={m.label} title={`${m.hint}\nRègle : ${m.params.join(', ')}`}>
            <label htmlFor={`style-${m.label}`}>{m.label}<span className="muted small"> {m.params.join(' + ')}</span></label>
            <div className="ctl">
              <input id={`style-${m.label}`} type="range" min={0} max={400} step={5} value={Number.isFinite(current) ? current : 100}
                onChange={(e) => onChange(m.params, e.target.value)} />
              <span className="mono num-out">{current}%</span>
            </div>
            <span className="muted small">{m.hint}</span>
          </div>
        );
      })}
      <p className="muted small">100 % = neutre. Chaque curseur écrit les paramètres indiqués dans le fichier ; le détail fin est dans les groupes ci-dessous.</p>
    </div>
  );
}
