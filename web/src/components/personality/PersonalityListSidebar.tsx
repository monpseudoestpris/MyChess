import { useMemo, useState } from 'react';
import type { PersonalityFileInfo } from '@rcg/shared';

interface Props {
  files: PersonalityFileInfo[];
  selected: string | null;
  onSelect: (f: PersonalityFileInfo) => void;
  onNew: (name: string) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  canModify: boolean;
}

const NAME_RE = /^[\w-]{1,48}$/;

export function PersonalityListSidebar({ files, selected, onSelect, onNew, onDuplicate, onDelete, canModify }: Props) {
  const [q, setQ] = useState('');
  const [name, setName] = useState('');
  const shown = useMemo(() => files.filter((f) => f.fileName.toLowerCase().includes(q.toLowerCase())), [files, q]);
  const valid = NAME_RE.test(name);
  return (
    <div className="studio-list">
      <input type="search" placeholder="Rechercher…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Rechercher une personnalité" />
      <ul>
        {shown.map((f) => (
          <li key={`${f.origin}/${f.fileName}`}>
            <button className={selected === f.fileName ? 'on' : ''} onClick={() => onSelect(f)} aria-pressed={selected === f.fileName}>
              <span>{f.fileName.replace(/\.txt$/i, '')}</span>
              <span className="chip">{f.origin === 'engine' ? 'moteur' : 'app'}</span>
            </button>
          </li>
        ))}
        {shown.length === 0 && <li className="muted small">Aucune personnalité.</li>}
      </ul>
      <div className="row">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="nouvelle-perso" aria-label="Nom de la nouvelle personnalité" />
        <button disabled={!valid} onClick={() => { onNew(`${name}.txt`); setName(''); }}>Créer</button>
      </div>
      <div className="row">
        <button disabled={!selected} onClick={onDuplicate}>Dupliquer</button>
        <button disabled={!selected || !canModify} onClick={onDelete}>Supprimer</button>
      </div>
    </div>
  );
}
