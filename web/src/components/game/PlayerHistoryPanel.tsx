import { useMemo, useState } from 'react';
import type { CompetitionMatchRecord, MatchMode, PlayerProfile } from '@rcg/shared';
import { buildPgnFilename, downloadPgnFile } from '../../domain/pgnExport';
import { Icon } from '../ui/Icon';
import { EloCurveChart } from './EloCurveChart';
import styles from './PlayerHistoryPanel.module.css';

interface Props {
  profile: PlayerProfile | null;
  onReplayPgn: (record: CompetitionMatchRecord) => void;
  onAnalyzePgn?: (record: CompetitionMatchRecord) => void;
}

const MODE_LABELS: Record<MatchMode, string> = {
  standard: 'Partie',
  mystery: 'Mystère',
  competition: 'Compétition',
};

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit' });
}

export function PlayerHistoryPanel({ profile, onReplayPgn, onAnalyzePgn }: Props) {
  const [modeFilter, setModeFilter] = useState<'all' | MatchMode>('all');

  const items = useMemo(() => {
    const all = profile?.history ?? [];
    if (modeFilter === 'all') return all;
    return all.filter((r) => (r.mode ?? 'competition') === modeFilter);
  }, [profile?.history, modeFilter]);

  return (
    <section className={`panel ${styles.wrap}`} aria-label="Classement Elo et historique des parties">
      <div className={styles.headerRow}>
        <h2>Elo & Historique</h2>
        {profile && (
          <span className="chip small" title="Profil actif">
            {profile.name}
          </span>
        )}
      </div>

      <EloCurveChart profile={profile} />

      <div className={styles.filters} role="group" aria-label="Filtrer les parties par mode">
        {([
          ['all', 'Toutes'],
          ['standard', 'Parties'],
          ['mystery', 'Mystère'],
          ['competition', 'Compét.'],
        ] as const).map(([val, label]) => (
          <button
            key={val}
            type="button"
            className={`${styles.filterBtn} ${modeFilter === val ? styles.filterActive : ''}`}
            onClick={() => setModeFilter(val)}
          >
            {label}
          </button>
        ))}
      </div>

      {items.length === 0 ? (
        <div className={styles.empty}>Aucune partie enregistrée dans cette catégorie.</div>
      ) : (
        <ul className={styles.list}>
          {items.map((h) => {
            const mode = h.mode ?? 'competition';
            const deltaText = h.eloDelta > 0 ? `+${h.eloDelta}` : String(h.eloDelta);
            const outcomeClass = h.outcome === 'win' ? styles.win : h.outcome === 'draw' ? styles.draw : styles.loss;
            const outcomeLabel = h.outcome === 'win' ? 'V' : h.outcome === 'draw' ? 'N' : 'D';
            return (
              <li key={h.id} className={styles.item}>
                <div className={styles.itemTop}>
                  <div className={styles.oppBlock}>
                    <span
                      className={`${styles.colorDot} ${h.playerColor === 'w' ? styles.dotWhite : styles.dotBlack}`}
                      title={`Joué avec les ${h.playerColor === 'w' ? 'Blancs' : 'Noirs'}`}
                    />
                    <span className={styles.oppName}>{h.opponentName}</span>
                    <span className={styles.oppElo}>({h.opponentElo})</span>
                  </div>
                  <span className={`${styles.outcomeBadge} ${outcomeClass}`}>
                    {outcomeLabel} · {deltaText}
                  </span>
                </div>

                <div className={styles.itemBottom}>
                  <div className={styles.metaLeft}>
                    <span className={styles.modeTag}>{MODE_LABELS[mode]}</span>
                    {h.openingName && <span className="truncate">{h.openingName}</span>}
                    {h.movesCount !== undefined && <span>{h.movesCount} coups</span>}
                    <span>{formatDate(h.dateIso)}</span>
                  </div>
                  <div className={styles.eloMove}>
                    <span>{h.eloBefore} → {h.eloAfter}</span>
                    {h.pgn && (
                      <>
                        <button
                          type="button"
                          className={styles.replayBtn}
                          onClick={() => onReplayPgn(h)}
                          title="Charger et revoir cette partie coup par coup"
                        >
                          <Icon name="play" size={11} />
                          Revoir
                        </button>
                        {onAnalyzePgn && (
                          <button
                            type="button"
                            className={styles.replayBtn}
                            onClick={() => onAnalyzePgn(h)}
                            title="Analyser cette partie avec Stockfish"
                          >
                            <Icon name="sparkles" size={11} />
                            Analyser
                          </button>
                        )}
                        <button
                          type="button"
                          className={styles.replayBtn}
                          onClick={() => {
                            const player = profile?.name ?? 'Joueur';
                            const filename = buildPgnFilename({
                              date: h.dateIso.slice(0, 10).replace(/-/g, '.'),
                              white: h.playerColor === 'w' ? player : h.opponentName,
                              black: h.playerColor === 'b' ? player : h.opponentName,
                              result: h.result,
                            });
                            downloadPgnFile(h.pgn!, filename);
                          }}
                          title="Télécharger cette partie en fichier .pgn"
                        >
                          <Icon name="download" size={11} />
                          PGN
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
