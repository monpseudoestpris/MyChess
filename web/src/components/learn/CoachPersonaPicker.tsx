import {
  FEATURED_GM_COACH_IDS,
  GM_COACH_PROFILES,
  getCoachPersonaProfile,
  type CoachPersonaProfile,
} from '@rcg/shared';
import { Icon } from '../ui/Icon';
import styles from './CoachPersonaPicker.module.css';

interface Props {
  value: string | null;
  onChange: (id: string | null) => void;
  variant?: 'full' | 'compact';
  hybridActive?: boolean;
}

const FEATURED_SET = new Set<string>(FEATURED_GM_COACH_IDS);
const FEATURED_PROFILES: CoachPersonaProfile[] = FEATURED_GM_COACH_IDS
  .map((id) => getCoachPersonaProfile(id))
  .filter((p): p is CoachPersonaProfile => p !== null);
const OTHER_PROFILES: CoachPersonaProfile[] = GM_COACH_PROFILES.filter((p) => !FEATURED_SET.has(p.id));

export function CoachPersonaPicker({ value, onChange, variant = 'full', hybridActive = false }: Props) {
  const active = getCoachPersonaProfile(value);

  if (variant === 'compact') {
    return (
      <div className={styles.compactWrap}>
        {active && (
          <img
            src={active.portraitUrl}
            alt={active.name}
            className={styles.compactAvatar}
            loading="lazy"
          />
        )}
        <select
          className={styles.compactSelect}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value || null)}
          aria-label="Personnalité du Prof IA"
          title="Choisir la personnalité de Grand Maître du Prof IA"
        >
          <option value="">Prof Classique (Neutre)</option>
          <optgroup label="Grands Maîtres en vedette">
            {FEATURED_PROFILES.map((gm) => (
              <option key={gm.id} value={gm.id}>
                {gm.name}
              </option>
            ))}
          </optgroup>
          <optgroup label={`Autres Grands Maîtres (${OTHER_PROFILES.length})`}>
            {OTHER_PROFILES.map((gm) => (
              <option key={gm.id} value={gm.id}>
                {gm.name} ({gm.dialect === 'rodent5' ? 'R5' : 'R4'})
              </option>
            ))}
          </optgroup>
        </select>
      </div>
    );
  }

  return (
    <div className={styles.picker}>
      <div className={styles.identityRow}>
        {active ? (
          <img
            src={active.portraitUrl}
            alt={active.name}
            className={styles.portrait}
            loading="lazy"
          />
        ) : (
          <div className={styles.neutralBadge} aria-hidden="true">
            <Icon name="learn" size={20} />
          </div>
        )}
        <div className={styles.identityMeta}>
          <div className={styles.nameRow}>
            <span className={styles.masterName}>
              {active ? active.name : 'Coach Classique'}
            </span>
            <span className={`${styles.modeTag} ${active && hybridActive ? styles.modeHybrid : ''}`}>
              {!active
                ? 'Stockfish'
                : hybridActive
                  ? 'Hybride SF + Rodent'
                  : 'Stockfish + Voix GM'}
            </span>
          </div>
          <span className={styles.schoolLine}>
            {active ? `${active.epithet} · ${active.schoolLabel}` : 'Pédagogie neutre et objective'}
          </span>
          {active && <p className={styles.quote}>{active.quote}</p>}
        </div>
      </div>

      <div className={styles.featuredRow} role="group" aria-label="Coachs Grands Maîtres en vedette">
        <button
          type="button"
          className={`${styles.chip} ${value === null ? styles.chipActive : ''}`}
          onClick={() => onChange(null)}
        >
          <Icon name="learn" size={13} />
          <span>Classique</span>
        </button>
        {FEATURED_PROFILES.map((gm) => (
          <button
            key={gm.id}
            type="button"
            className={`${styles.chip} ${value === gm.id ? styles.chipActive : ''}`}
            onClick={() => onChange(gm.id)}
            title={`${gm.name} — ${gm.epithet}`}
          >
            <img src={gm.portraitUrl} alt="" className={styles.chipThumb} loading="lazy" />
            <span>{gm.shortName}</span>
          </button>
        ))}
      </div>

      <div className={styles.selectRow}>
        <span className="small muted">Tous les GM (26)</span>
        <select
          className={styles.selectFull}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value || null)}
          aria-label="Choisir parmi les 26 Grands Maîtres"
        >
          <option value="">Coach Classique (Neutre)</option>
          {GM_COACH_PROFILES.map((gm) => (
            <option key={gm.id} value={gm.id}>
              {gm.name} — {gm.epithet} ({gm.dialect === 'rodent5' ? 'Rodent V' : 'Rodent IV'})
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
