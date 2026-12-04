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

export function PersonalitySliderGroup({ items, getValue, onChange, onReset }: Props) {
  const groups = new Map<string, EditorItem[]>();
  for (const it of items) (groups.get(it.group) ?? groups.set(it.group, []).get(it.group)!).push(it);

  return (
    <div className="sliders">
      {[...groups].map(([group, list]) => (
        <details key={group} open={group !== 'Autres options UCI'}>
          <summary>{group} <span className="muted small">({list.length})</span></summary>
          {list.map((it) => {
            const raw = getValue(it.name);
            const shown = raw ?? it.default ?? (it.min !== undefined ? String(it.min) : '');
            const changed = raw !== undefined && raw !== (it.default ?? '');
            return (
              <div className={`slider-row ${changed ? 'changed' : ''}`} key={it.name} title={it.description}>
                <label htmlFor={`opt-${it.name}`}>
                  {it.label}
                  <span className="muted small mono"> {it.name}</span>
                </label>
                <div className="ctl">
                  {it.type === 'spin' && it.min !== undefined && it.max !== undefined && (
                    <>
                      <input id={`opt-${it.name}`} type="range" min={it.min} max={it.max} value={Number(shown) || 0} onChange={(e) => onChange(it.name, e.target.value)} />
                      <input className="mono num" type="number" min={it.min} max={it.max} value={shown} onChange={(e) => onChange(it.name, e.target.value)} aria-label={`${it.label} valeur`} />
                    </>
                  )}
                  {it.type === 'check' && (
                    <input id={`opt-${it.name}`} type="checkbox" checked={shown === 'true'} onChange={(e) => onChange(it.name, e.target.checked ? 'true' : 'false')} />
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
              </div>
            );
          })}
        </details>
      ))}
    </div>
  );
}
