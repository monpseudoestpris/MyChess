import type { OfficialPersonalityMeta, PersonalityDuelRecord } from '@rcg/shared';
import { Icon } from '../ui/Icon';
import { dialectLabel, getLeagueInfo, leagueColorVar } from './PersonalityBadges';
import styles from './PersonalityCard.module.css';

interface Props {
  meta: OfficialPersonalityMeta;
  selected?: boolean;
  duel?: PersonalityDuelRecord;
  compact?: boolean;
  onSelect: (meta: OfficialPersonalityMeta) => void;
}

export function PersonalityCard({ meta, selected = false, duel, compact = false, onSelect }: Props) {
  const league = getLeagueInfo(meta.league);
  const beaten = Boolean(duel && duel.wins > 0);
  const played = duel ? duel.wins + duel.draws + duel.losses : 0;

  return (
    <button
      type="button"
      className={`${styles.card} ${selected ? styles.cardSelected : ''}`}
      onClick={() => onSelect(meta)}
      aria-pressed={selected}
    >
      <div className={styles.media}>
        <img
          className={styles.portrait}
          src={meta.portraitUrl}
          alt={`${meta.name} — ${meta.epithet}`}
          loading="lazy"
        />
        <div className={styles.mediaFade} aria-hidden="true" />
        <div className={styles.topBadges}>
          <span className={styles.engineBadge}>{dialectLabel(meta.dialect)}</span>
          <span className={styles.eloBadge}>{meta.unboundedStrength ? `${meta.elo} MAX` : meta.elo}</span>
        </div>
        <span className={styles.leagueLabel} style={{ color: leagueColorVar(meta.league) }}>
          {meta.collection === 'grandmaster'
            ? 'Grand Maître'
            : meta.collection === 'celebrity'
              ? 'Célébrité'
              : meta.collection === 'fantasy'
                ? 'Fantasy'
                : meta.collection === 'maia'
                  ? 'Réseau Lc0'
                  : meta.collection === 'extreme'
                    ? 'Extrême'
                    : meta.collection === 'beginner'
                      ? 'Débutant'
                      : league.shortLabel}
        </span>
        {beaten && (
          <span className={styles.beatenSeal} title={`Vaincu ${duel!.wins} fois`}>
            <Icon name="check" size={11} />
            Vaincu
          </span>
        )}
      </div>

      <div className={styles.body}>
        <div className={styles.titleBlock}>
          <span className={styles.name}>{meta.name}</span>
          <span className={styles.epithet}>{meta.epithet}</span>
        </div>

        <div className={styles.metaRow}>
          <span className={styles.temperament}>{meta.temperament}</span>
          {played > 0 && (
            <span className={styles.record} title="Bilan (Victoires / Nulles / Défaites)">
              {duel!.wins}V·{duel!.draws}N·{duel!.losses}D
            </span>
          )}
        </div>

        {!compact && (
          <div className={styles.metrics}>
            {(
              [
                ['Attaque', meta.metrics.attack],
                ['Solidité', meta.metrics.solidity],
                ['Complexité', meta.metrics.complexity],
                ['Audace', meta.metrics.audacity],
              ] as const
            ).map(([label, val]) => (
              <div key={label} className={styles.metricItem}>
                <div className={styles.metricHead}>
                  <span>{label}</span>
                  <span>{val}</span>
                </div>
                <div className={styles.metricTrack}>
                  <div className={styles.metricFill} style={{ width: `${val}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </button>
  );
}
