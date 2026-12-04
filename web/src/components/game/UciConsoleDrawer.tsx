import { useEffect, useRef } from 'react';
import type { LogLine } from '../../state/useChessApp';

export function UciConsoleDrawer({ log, open, onToggle }: { log: LogLine[]; open: boolean; onToggle: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open && ref.current) ref.current.scrollTop = ref.current.scrollHeight; }, [log, open]);
  return (
    <aside className={`console ${open ? 'open' : ''}`} aria-label="Console UCI">
      <button className="console-toggle" onClick={onToggle} aria-expanded={open}>Console UCI {open ? '▾' : '▴'} <span className="muted">({log.length})</span></button>
      {open && (
        <div className="console-body mono small" ref={ref}>
          {log.map((l, i) => <div key={i} className={l.direction}><span className="muted">{l.role[0]}{l.direction === 'in' ? '◂' : '▸'}</span> {l.line}</div>)}
        </div>
      )}
    </aside>
  );
}
