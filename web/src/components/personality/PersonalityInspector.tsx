import { useState } from 'react';
import type { OfficialPersonalityMeta, PersonalityDuelRecord } from '@rcg/shared';
import { Icon } from '../ui/Icon';
import { dialectLabel, getLeagueInfo, leagueColorVar } from './PersonalityBadges';
import styles from './PersonalityInspector.module.css';

interface Props {
  meta: OfficialPersonalityMeta;
  duel?: PersonalityDuelRecord;
  engineAvailable?: boolean;
  onChallenge?: (meta: OfficialPersonalityMeta, playerColor: 'w' | 'b' | 'r') => void;
  onDuplicateToStudio?: (meta: OfficialPersonalityMeta) => void;
}

export function PersonalityInspector({
  meta,
  duel,
  engineAvailable = true,
  onChallenge,
  onDuplicateToStudio,
}: Props) {
  const [side, setSide] = useState<'w' | 'b' | 'r'>('w');
  const league = getLeagueInfo(meta.league);
  const played = duel ? duel.wins + duel.draws + duel.losses : 0;
  const beaten = Boolean(duel && duel.wins > 0);

  return (
    <div className={styles.wrap}>
      <div className={styles.hero}>
        <div className={styles.portraitFrame}>
          <img className={styles.portraitImg} src={meta.portraitUrl} alt={meta.name} />
        </div>
        <div className={styles.heroInfo}>
          <h3 className={styles.heroTitle}>{meta.name}</h3>
          <div className={styles.epithet}>{meta.epithet}</div>
          <div className={styles.origin}>{meta.originLabel}</div>
          <div className={styles.badges}>
            <span className={styles.eloTag}>
              {meta.unboundedStrength ? `${meta.elo} Elo max` : `${meta.elo} Elo fixe`}
            </span>
            <span className="chip" style={{ color: leagueColorVar(meta.league) }}>
              {meta.collection === 'grandmaster'
                ? 'Grand Maître · Élite'
                : meta.collection === 'celebrity'
                  ? `Célébrité · ${league.shortLabel}`
                  : meta.collection === 'fantasy'
                    ? `Fantasy · ${league.shortLabel}`
                    : meta.collection === 'maia'
                      ? `Réseau Lc0 · ${league.shortLabel}`
                      : meta.collection === 'extreme'
                        ? `Extrême · ${league.shortLabel}`
                        : meta.collection === 'beginner'
                          ? 'Débutant · < 800 Elo'
                          : league.label}
            </span>
            <span className="chip">{dialectLabel(meta.dialect)}</span>
            <span className="chip">{meta.temperament}</span>
            {beaten && (
              <span className={styles.beatenBadge}>
                <Icon name="medal" size={13} />
                Vaincu
              </span>
            )}
          </div>
        </div>
      </div>

      <blockquote className={styles.quote}>{meta.quote}</blockquote>

      <div className={styles.section}>
        <div className={styles.sectionLabel}>Portrait & style de jeu</div>
        <p className={styles.bio}>{meta.bio}</p>
      </div>

      <div className={styles.weakness}>
        <div className={styles.weaknessTitle}>
          <Icon name="swords" size={13} />
          Point faible exploitable
        </div>
        <div>{meta.weakness}</div>
      </div>

      <div className={styles.section}>
        <div className={styles.sectionLabel}>Ouvertures favorites</div>
        <div className={styles.openings}>
          {meta.favoriteOpenings.map((op) => (
            <span key={op} className="chip">
              <Icon name="book" size={12} />
              {op}
            </span>
          ))}
        </div>
      </div>

      <div className={styles.gauges}>
        {(
          [
            ['Attaque', meta.metrics.attack],
            ['Solidité', meta.metrics.solidity],
            ['Complexité', meta.metrics.complexity],
            ['Audace', meta.metrics.audacity],
          ] as const
        ).map(([label, val]) => (
          <div key={label} className={styles.gauge}>
            <div className={styles.gaugeHead}>
              <span>{label}</span>
              <strong>{val}/100</strong>
            </div>
            <div className={styles.gaugeTrack}>
              <div className={styles.gaugeFill} style={{ width: `${val}%` }} />
            </div>
          </div>
        ))}
      </div>

      <div className={styles.duelStrip}>
        <span className="muted">Votre bilan face à {meta.name.split(' ')[0]}</span>
        <span className="mono">
          {played > 0 ? `${duel!.wins}V · ${duel!.draws}N · ${duel!.losses}D` : 'Aucun duel enregistré'}
        </span>
      </div>

      {(onChallenge || onDuplicateToStudio) && (
        <div className={styles.actions}>
          {onChallenge && (
            <>
              <div className="row between wrap">
                <span className="muted small">Jouer avec</span>
                <div className="seg" role="group" aria-label="Couleur choisie">
                  {([['w', 'Blancs'], ['r', 'Hasard'], ['b', 'Noirs']] as const).map(([v, label]) => (
                    <button
                      key={v}
                      type="button"
                      className={side === v ? 'on' : ''}
                      aria-pressed={side === v}
                      onClick={() => setSide(v)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className={styles.challengeRow}>
                <button
                  type="button"
                  className={`primary ${styles.challengeBtn}`}
                  disabled={!engineAvailable}
                  onClick={() => onChallenge(meta, side)}
                >
                  <Icon name="play" size={16} />
                  Défier {meta.name}
                </button>
              </div>
              {!engineAvailable && (
                <p className="note err">
                  Aucun moteur {dialectLabel(meta.dialect)} n’est configuré dans « Moteurs ».
                </p>
              )}
            </>
          )}

          {onDuplicateToStudio && (
            <button type="button" onClick={() => onDuplicateToStudio(meta)}>
              <Icon name="copy" size={15} />
              Dupliquer dans l’Atelier Sur-Mesure
            </button>
          )}
        </div>
      )}
    </div>
  );
}
