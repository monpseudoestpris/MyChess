interface Props {
  text: string;
  original: string;
  onChange: (t: string) => void;
}

/** Diff ligne à ligne simple (ensemble de lignes ajoutées / retirées). */
export function lineDiff(original: string, current: string): { added: string[]; removed: string[] } {
  const a = new Set(original.split('\n').filter(Boolean));
  const b = new Set(current.split('\n').filter(Boolean));
  return { added: [...b].filter((l) => !a.has(l)), removed: [...a].filter((l) => !b.has(l)) };
}

export function PersonalityRawEditor({ text, original, onChange }: Props) {
  const { added, removed } = lineDiff(original, text);
  return (
    <div className="raw-editor">
      <textarea className="mono" value={text} onChange={(e) => onChange(e.target.value)} spellCheck={false} rows={14} aria-label="Contenu du fichier de personnalité" />
      <div className="diff mono small" aria-label="Modifications non enregistrées">
        {added.length + removed.length === 0 && <span className="muted">Aucune modification.</span>}
        {removed.map((l) => <div key={`-${l}`} className="rm">− {l}</div>)}
        {added.map((l) => <div key={`+${l}`} className="add">+ {l}</div>)}
      </div>
    </div>
  );
}
