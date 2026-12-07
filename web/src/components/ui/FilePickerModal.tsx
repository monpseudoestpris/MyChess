import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, type FsEntry, type FsListResult } from '../../services/apiClient';
import { Icon } from './Icon';

interface ModalProps {
  mode: 'file' | 'dir';
  initialPath?: string;
  title?: string;
  onSelect: (path: string) => void;
  onClose: () => void;
}

function parentOrSelf(p: string | undefined): string | undefined {
  const s = p?.trim();
  if (!s || !s.startsWith('/')) return undefined;
  const idx = s.lastIndexOf('/');
  return idx > 0 ? s.slice(0, idx) : '/';
}

export function FilePickerModal({ mode, initialPath, title, onSelect, onClose }: ModalProps) {
  const [data, setData] = useState<FsListResult | null>(null);
  const [selected, setSelected] = useState<string>('');
  const [dirInput, setDirInput] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const load = async (dir?: string) => {
    setErr(null);
    try {
      const res = await api.listFs(dir);
      setData(res);
      setDirInput(res.dir);
      setSelected(mode === 'dir' ? res.dir : '');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Erreur');
    }
  };

  useEffect(() => {
    const start = mode === 'dir' ? (initialPath?.trim().startsWith('/') ? initialPath.trim() : undefined) : parentOrSelf(initialPath);
    void load(start);
  }, [initialPath, mode]);

  const onEntryClick = (entry: FsEntry) => {
    if (entry.isDir) {
      void load(entry.path);
    } else if (mode === 'file') {
      setSelected(entry.path);
    }
  };

  return createPortal(
    <div className="modal-backdrop" style={{ zIndex: 30 }} onClick={onClose}>
      <div className="modal" role="dialog" aria-label={title ?? (mode === 'dir' ? 'Choisir un dossier' : 'Choisir un fichier')} onClick={(e) => e.stopPropagation()}>
        <header className="modal-head">
          <h2>{title ?? (mode === 'dir' ? 'Choisir un dossier' : 'Choisir un fichier')}</h2>
          <button type="button" onClick={onClose} aria-label="Fermer"><Icon name="close" size={16} /></button>
        </header>

        {data && (
          <div className="row wrap" style={{ marginBottom: 8 }}>
            {data.shortcuts.map((s) => (
              <button key={s.path} type="button" className={data.dir === s.path ? 'on' : ''} onClick={() => void load(s.path)}>
                {s.label}
              </button>
            ))}
          </div>
        )}

        <form className="row" onSubmit={(e) => { e.preventDefault(); void load(dirInput); }} style={{ marginBottom: 8 }}>
          <button type="button" disabled={!data?.parent} onClick={() => data?.parent && void load(data.parent)} title="Dossier parent">..</button>
          <input className="mono small" style={{ flex: 1 }} value={dirInput} onChange={(e) => setDirInput(e.target.value)} spellCheck={false} aria-label="Dossier courant" />
          <button type="submit">Aller</button>
        </form>

        {err && <p className="note err" role="alert">{err}</p>}

        <ul className="fs-list" role="listbox" aria-label="Contenu du dossier">
          {data?.entries.map((entry) => {
            const isSel = selected === entry.path;
            const fileInDirMode = mode === 'dir' && !entry.isDir;
            return (
              <li key={entry.path}>
                <button
                  type="button"
                  className={`fs-item ${isSel ? 'on' : ''}`}
                  disabled={fileInDirMode}
                  style={fileInDirMode ? { opacity: 0.65, cursor: 'default' } : undefined}
                  onClick={() => onEntryClick(entry)}
                  onDoubleClick={() => { if (!entry.isDir && mode === 'file') { onSelect(entry.path); onClose(); } }}
                >
                  <span className="mono small row" style={{ gap: 6 }}>
                    {entry.isDir ? <><Icon name="folder" size={14} /> {entry.name}/</> : entry.name}
                  </span>
                  {entry.isExec && !fileInDirMode && <span className="chip">exec</span>}
                </button>
              </li>
            );
          })}
          {data && data.entries.length === 0 && (
            <li className="muted small" style={{ padding: '8px 10px' }}>Dossier vide.</li>
          )}
        </ul>

        <div className="row between" style={{ marginTop: 10 }}>
          <span className="muted mono small" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {selected || 'Aucun fichier sélectionné'}
          </span>
          <div className="row">
            <button type="button" onClick={onClose}>Annuler</button>
            <button
              type="button"
              className="primary"
              disabled={!selected}
              onClick={() => { if (selected) { onSelect(selected); onClose(); } }}
            >
              {mode === 'dir' ? 'Choisir ce dossier' : 'Choisir'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

interface PathInputProps {
  id?: string;
  mode: 'file' | 'dir';
  value: string;
  placeholder?: string;
  title?: string;
  onChange: (value: string) => void;
  /** Appelé uniquement lors d'une sélection confirmée dans la modale explorateur. */
  onPick?: (value: string) => void;
}

export function PathPickerInput({ id, mode, value, placeholder, title, onChange, onPick }: PathInputProps) {
  const [open, setOpen] = useState(false);
  return (
    <div className="row path-input">
      <input
        id={id}
        className="mono"
        style={{ flex: 1 }}
        value={value}
        placeholder={placeholder}
        spellCheck={false}
        onClick={() => setOpen(true)}
        onChange={(e) => onChange(e.target.value)}
      />
      <button type="button" onClick={() => setOpen(true)} title="Parcourir…">…</button>
      {open && (
        <FilePickerModal
          mode={mode}
          initialPath={value}
          title={title}
          onSelect={(picked) => { onChange(picked); onPick?.(picked); }}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}
