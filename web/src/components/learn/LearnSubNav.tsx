import { Icon, type IconName } from '../ui/Icon';
import styles from './LearnHub.module.css';

export type LearnTab =
  | 'coach'
  | 'articles'
  | 'mates'
  | 'center'
  | 'judge'
  | 'tactics'
  | 'openings'
  | 'endgames';

interface LearnTabDef {
  id: LearnTab;
  label: string;
  icon: IconName;
}

export const LEARN_TABS: readonly LearnTabDef[] = [
  { id: 'coach', label: 'Coach', icon: 'sparkles' },
  { id: 'articles', label: 'Articles', icon: 'learn' },
  { id: 'mates', label: 'Figures de mat', icon: 'crown' },
  { id: 'center', label: 'Centre', icon: 'target' },
  { id: 'judge', label: 'Juger', icon: 'scale' },
  { id: 'tactics', label: 'Tactique & Stratégie', icon: 'swords' },
  { id: 'openings', label: 'Ouvertures', icon: 'book' },
  { id: 'endgames', label: 'Finales', icon: 'endgame' },
];

interface Props {
  active: LearnTab;
  onChange: (tab: LearnTab) => void;
}

export function LearnSubNav({ active, onChange }: Props) {
  return (
    <div className={styles.subnav} role="tablist" aria-label="Ateliers d’apprentissage">
      {LEARN_TABS.map((t) => {
        const isOn = active === t.id;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={isOn}
            className={`${styles.tabBtn} ${isOn ? styles.tabActive : ''}`}
            onClick={() => onChange(t.id)}
          >
            <Icon name={t.icon} size={14} />
            <span>{t.label}</span>
          </button>
        );
      })}
    </div>
  );
}
