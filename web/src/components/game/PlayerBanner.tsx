import type { OfficialPersonalityMeta } from '@rcg/shared';
import { formatClock } from '../../domain/clockController';
import { Icon } from '../ui/Icon';
import styles from './PlayerBanner.module.css';

interface Props {
  name: string;
  side: 'w' | 'b';
  kind: 'human' | 'engine';
  active: boolean;
  ms: number;
  showClock: boolean;
  thinking: boolean;
  elo?: number;
  personalityMeta?: OfficialPersonalityMeta;
  mysteryHidden?: boolean;
  onInspectMeta?: (meta: OfficialPersonalityMeta) => void;
}

export function PlayerBanner({
  name,
  side,
  kind,
  active,
  ms,
  showClock,
  thinking,
  elo,
  personalityMeta,
  mysteryHidden = false,
  onInspectMeta,
}: Props) {
  const lowClock = showClock && ms > 0 && ms < 20_000;
  const displayElo = mysteryHidden ? undefined : (personalityMeta?.elo ?? elo);
  const displayEloLabel = displayElo === undefined
    ? undefined
    : (!mysteryHidden && personalityMeta?.unboundedStrength ? `${displayElo} MAX` : String(displayElo));
  const subtitle = mysteryHidden
    ? 'Identité secrète — révélée en fin de partie'
    : personalityMeta
      ? `${personalityMeta.epithet} · ${personalityMeta.temperament}`
      : undefined;

  return (
    <div className={`${styles.banner} ${active ? styles.active : ''} ${lowClock ? styles.low : ''}`}>
      <div className={styles.avatar} aria-hidden="true">
        {mysteryHidden ? (
          <span className={styles.mysteryGlyph}>?</span>
        ) : personalityMeta ? (
          <img className={styles.avatarImg} src={personalityMeta.portraitUrl} alt="" loading="lazy" />
        ) : (
          <Icon name={kind === 'human' ? 'user' : 'engine'} size={18} />
        )}
      </div>

      <div className={styles.identity}>
        <div className={styles.nameRow}>
          <span className={`${styles.sideDot} ${side === 'w' ? styles.sideWhite : styles.sideBlack}`} aria-hidden="true" />
          <span className={styles.name}>{mysteryHidden ? 'Adversaire Mystère' : name}</span>
          {displayEloLabel !== undefined && <span className={styles.eloPill}>{displayEloLabel}</span>}
        </div>
        {(subtitle || thinking) && (
          <div className={styles.subRow}>
            {subtitle && <span className={styles.temperament}>{subtitle}</span>}
            {thinking && <span className={styles.thinking}>réfléchit…</span>}
          </div>
        )}
      </div>

      <div className={styles.actions}>
        {!mysteryHidden && personalityMeta && onInspectMeta && (
          <button
            type="button"
            className={styles.infoBtn}
            onClick={() => onInspectMeta(personalityMeta)}
            title="Consulter la biographie et le style de ce joueur"
          >
            <Icon name="info" size={14} />
            Fiche
          </button>
        )}
        {showClock && (
          <span className={styles.clock} aria-label={`Pendule ${side === 'w' ? 'Blancs' : 'Noirs'}`}>
            {formatClock(ms)}
          </span>
        )}
      </div>
    </div>
  );
}
