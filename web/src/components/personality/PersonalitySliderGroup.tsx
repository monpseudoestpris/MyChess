import { useState, type CSSProperties } from 'react';
import type { PersonalityCatalogItem } from '@rcg/shared';
import { PathPickerInput } from '../ui/FilePickerModal';
import { Icon } from '../ui/Icon';

export interface EditorItem extends PersonalityCatalogItem { vars?: string[] }

interface Props {
  items: EditorItem[];
  /** valeur explicitement définie dans le fichier (insensible à la casse), sinon undefined */
  getValue: (name: string) => string | undefined;
  onChange: (name: string, value: string) => void;
  onReset: (name: string) => void;
}

/** Courte introduction de chaque groupe du catalogue (clé = nom du groupe). */
const GROUP_HINTS: Readonly<Record<string, string>> = {
  'Force & recherche': 'Niveau de jeu, qualité du calcul et rapport à la nulle.',
  'Style : attaque & roi': 'Comment il traite les deux rois : attaquer le vôtre, protéger le sien.',
  'Style : attaque & sécurité': 'Comment il traite les deux rois : attaquer le vôtre, protéger le sien.',
  'Style : activité & espace': 'Activité des pièces, espace et contrôle des cases.',
  'Style : activité': 'Activité des pièces et type de positions recherché.',
  'Matériel': 'Valeur des pièces : détermine ce qu\'il accepte d\'échanger ou de sacrifier.',
  'Matériel & placement': 'Importance du matériel et du placement des pièces.',
  'Garder les pièces': 'Envie d\'éviter (positif) ou de rechercher (négatif) les échanges.',
  'Structure de pions': 'Rapport aux pions : structure, chaînes, pions passés.',
  'Cases & placement': 'Cases préférées des pièces ; un placement faible donne une ouverture « naïve ».',
  'Évaluation : NNUE / classique': 'Rodent V : seule la part classique (HCE) est sensible aux réglages de style.',
};

const HELP_KEY = 'mychess.personality.showHelp';

function readHelpPref(): boolean {
  try { return localStorage.getItem(HELP_KEY) !== '0'; } catch { return true; }
}

function defaultPct(it: EditorItem): number | null {
  if (it.type !== 'spin' || it.min === undefined || it.max === undefined || it.default === undefined || it.max <= it.min) return null;
  const d = Number(it.default);
  return Number.isFinite(d) ? ((d - it.min) / (it.max - it.min)) * 100 : null;
}

export function PersonalitySliderGroup({ items, getValue, onChange, onReset }: Props) {
  const [filter, setFilter] = useState('');
  const [showHelp, setShowHelp] = useState(readHelpPref);
  const toggleHelp = () => {
    setShowHelp((v) => {
      try { localStorage.setItem(HELP_KEY, v ? '0' : '1'); } catch { /* stockage indisponible : préférence non mémorisée */ }
      return !v;
    });
  };

  const q = filter.trim().toLowerCase();
  const visible = q
    ? items.filter((it) => [it.label, it.name, it.description].some((s) => s.toLowerCase().includes(q)))
    : items;
  const groups = new Map<string, EditorItem[]>();
  for (const it of visible) (groups.get(it.group) ?? groups.set(it.group, []).get(it.group)!).push(it);

  return (
    <div className={`sliders ${showHelp ? 'with-help' : ''}`}>
      <div className="sliders-tools">
        <input type="search" placeholder="Filtrer les paramètres…" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filtrer les paramètres" />
        <button type="button" aria-pressed={showHelp} onClick={toggleHelp} title="Afficher ou masquer les explications">
          {showHelp ? 'Masquer l\'aide' : 'Afficher l\'aide'}
        </button>
      </div>
      {groups.size === 0 && <p className="muted small">Aucun paramètre ne correspond à « {filter} ».</p>}
      {[...groups].map(([group, list]) => (
        <details key={group} open={q !== '' || group !== 'Autres options UCI'}>
          <summary>{group} <span className="muted small">({list.length})</span></summary>
          {showHelp && GROUP_HINTS[group] && <p className="group-hint muted small">{GROUP_HINTS[group]}</p>}
          {list.map((it) => {
            const raw = getValue(it.name);
            const shown = raw ?? it.default ?? (it.min !== undefined ? String(it.min) : '');
            const changed = raw !== undefined && raw !== (it.default ?? '');
            const pct = defaultPct(it);
            const descId = `desc-${it.name}`;
            return (
              <div className={`slider-row ${changed ? 'changed' : ''}`} key={it.name}>
                <label htmlFor={`opt-${it.name}`}>
                  {it.label}
                  {changed && <span className="badge-changed small"> modifié</span>}
                  <span className="muted small mono opt-name"> {it.name}</span>
                </label>
                {showHelp && <p id={descId} className="opt-desc small">{it.description}</p>}
                <div className="ctl">
                  {it.type === 'spin' && it.min !== undefined && it.max !== undefined && (
                    <>
                      <span className="range-wrap" style={pct !== null ? ({ '--def': `${pct}%` } as CSSProperties) : undefined} data-has-default={pct !== null}>
                        <input id={`opt-${it.name}`} type="range" min={it.min} max={it.max} value={Number(shown) || 0} aria-describedby={showHelp ? descId : undefined}
                          onChange={(e) => onChange(it.name, e.target.value)} />
                      </span>
                      <input className="mono num" type="number" min={it.min} max={it.max} value={shown} onChange={(e) => onChange(it.name, e.target.value)} aria-label={`${it.label} valeur`} />
                    </>
                  )}
                  {it.type === 'check' && (
                    <input id={`opt-${it.name}`} type="checkbox" checked={shown === 'true'} aria-describedby={showHelp ? descId : undefined} onChange={(e) => onChange(it.name, e.target.checked ? 'true' : 'false')} />
                  )}
                  {it.type === 'string' && it.vars && (
                    <select id={`opt-${it.name}`} value={shown} onChange={(e) => onChange(it.name, e.target.value)}>
                      {it.vars.map((v) => <option key={v}>{v}</option>)}
                    </select>
                  )}
                  {it.type === 'string' && !it.vars && (
                    <PathPickerInput
                      id={`opt-${it.name}`}
                      mode={/syzygypath|dir$/i.test(it.name) ? 'dir' : 'file'}
                      value={shown}
                      title={`Choisir : ${it.label}`}
                      onChange={(v) => onChange(it.name, v)}
                    />
                  )}
                  <button className="icon" disabled={raw === undefined} onClick={() => onReset(it.name)} aria-label={`Réinitialiser ${it.label}`} title="Retirer du fichier (valeur par défaut)"><Icon name="reset" size={14} /></button>
                </div>
                {showHelp && it.effect && (
                  <div className="opt-effect small">
                    <span>← {it.type === 'check' ? 'décoché' : 'bas'} : {it.effect.low}</span>
                    <span>{it.type === 'check' ? 'coché' : 'haut'} : {it.effect.high} →</span>
                  </div>
                )}
              </div>
            );
          })}
        </details>
      ))}
    </div>
  );
}
