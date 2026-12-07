import { useEffect } from 'react';
import type { OfficialPersonalityMeta, PersonalityDuelRecord } from '@rcg/shared';
import { Icon } from '../ui/Icon';
import { PersonalityInspector } from './PersonalityInspector';

interface Props {
  meta: OfficialPersonalityMeta;
  duel?: PersonalityDuelRecord;
  title?: string;
  onClose: () => void;
  onChallenge?: (meta: OfficialPersonalityMeta, side: 'w' | 'b' | 'r') => void;
}

export function PersonalityCardModal({ meta, duel, title, onClose, onChallenge }: Props) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-label={title ?? `Fiche de ${meta.name}`}>
        <div className="modal-head">
          <h2>{title ?? 'Fiche du joueur'}</h2>
          <button type="button" className="icon" onClick={onClose} aria-label="Fermer">
            <Icon name="close" size={17} />
          </button>
        </div>
        <PersonalityInspector meta={meta} duel={duel} onChallenge={onChallenge} />
      </div>
    </div>
  );
}
