import { useMemo, useState } from 'react';
import type { CompetitionMatchRecord, PlayerProfile } from '@rcg/shared';
import styles from './EloCurveChart.module.css';

interface CurvePoint {
  index: number;
  x: number;
  y: number;
  elo: number;
  label: string;
  record?: CompetitionMatchRecord;
}

interface Props {
  profile: PlayerProfile | null;
  compact?: boolean;
}

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
}

export function EloCurveChart({ profile, compact = false }: Props) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const chrono = useMemo(
    () => (profile?.history ? [...profile.history].reverse() : []),
    [profile?.history],
  );

  const stats = useMemo(() => {
    const games = profile?.gamesPlayed ?? 0;
    const wins = profile?.wins ?? 0;
    const draws = profile?.draws ?? 0;
    const losses = profile?.losses ?? 0;
    const current = profile?.elo ?? 1200;
    const peak = chrono.reduce(
      (max, r) => Math.max(max, r.eloAfter, r.eloBefore),
      current,
    );
    const winRate = games > 0 ? Math.round((wins / games) * 100) : 0;
    return { games, wins, draws, losses, current, peak, winRate };
  }, [profile, chrono]);

  const chart = useMemo(() => {
    if (chrono.length === 0) return null;
    const width = 360;
    const height = compact ? 128 : 152;
    const padL = 36;
    const padR = 12;
    const padT = 12;
    const padB = 22;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const firstBefore = chrono[0]?.eloBefore ?? profile?.initialElo ?? 1200;
    const rawValues = [firstBefore, ...chrono.map((r) => r.eloAfter)];
    const minVal = Math.min(...rawValues);
    const maxVal = Math.max(...rawValues);
    const margin = Math.max(25, Math.round((maxVal - minVal) * 0.2));
    const yMin = Math.floor((minVal - margin) / 10) * 10;
    const yMax = Math.ceil((maxVal + margin) / 10) * 10;
    const span = Math.max(20, yMax - yMin);

    const n = rawValues.length;
    const xAt = (i: number) => (n <= 1 ? padL + plotW / 2 : padL + (i / (n - 1)) * plotW);
    const yAt = (v: number) => padT + (1 - (v - yMin) / span) * plotH;

    const points: CurvePoint[] = rawValues.map((v, i) => {
      if (i === 0) {
        return {
          index: 0,
          x: xAt(0),
          y: yAt(v),
          elo: v,
          label: 'Départ',
        };
      }
      const rec = chrono[i - 1]!;
      return {
        index: i,
        x: xAt(i),
        y: yAt(v),
        elo: v,
        label: rec.opponentName,
        record: rec,
      };
    });

    const linePath = points.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ');
    const areaPath = `${linePath} L ${points[points.length - 1]!.x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${points[0]!.x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

    const yMid = Math.round((yMin + yMax) / 2);
    const ticks = [yMax, yMid, yMin].map((v) => ({ value: v, y: yAt(v) }));

    return { width, height, padL, padT, plotH, points, linePath, areaPath, ticks };
  }, [chrono, compact, profile?.initialElo]);

  const activePoint = chart
    ? chart.points[hoveredIdx !== null && hoveredIdx >= 0 && hoveredIdx < chart.points.length ? hoveredIdx : chart.points.length - 1]!
    : null;

  return (
    <div className={styles.wrap}>
      <div className={styles.kpis}>
        <div className={styles.kpi}>
          <span className={styles.kpiLabel}>Elo actuel</span>
          <span className={`${styles.kpiValue} ${styles.kpiAccent}`}>{stats.current}</span>
        </div>
        <div className={styles.kpi}>
          <span className={styles.kpiLabel}>Sommet</span>
          <span className={styles.kpiValue}>{stats.peak}</span>
        </div>
        <div className={styles.kpi}>
          <span className={styles.kpiLabel}>V · N · D</span>
          <span className={styles.kpiValue}>{stats.wins}·{stats.draws}·{stats.losses}</span>
        </div>
        <div className={styles.kpi}>
          <span className={styles.kpiLabel}>Victoires</span>
          <span className={styles.kpiValue}>{stats.winRate}%</span>
        </div>
      </div>

      {!chart ? (
        <div className={styles.empty}>
          Jouez une partie complète contre un moteur ou une personnalité (sans annulation) pour tracer votre courbe Elo fictive.
        </div>
      ) : (
        <div className={styles.chartBox}>
          <div className={styles.chartHead}>
            {activePoint?.record ? (
              <>
                <span className={styles.pointMeta}>
                  <strong>{activePoint.elo}</strong> vs {activePoint.record.opponentName} ({activePoint.record.opponentElo}) · {formatShortDate(activePoint.record.dateIso)}
                </span>
                <span
                  className={
                    activePoint.record.eloDelta > 0
                      ? styles.deltaPos
                      : activePoint.record.eloDelta < 0
                        ? styles.deltaNeg
                        : styles.deltaZero
                  }
                >
                  {activePoint.record.eloDelta > 0 ? `+${activePoint.record.eloDelta}` : activePoint.record.eloDelta}
                </span>
              </>
            ) : (
              <span className={styles.pointMeta}>
                Base initiale : <strong>{activePoint?.elo ?? stats.current} Elo</strong>
              </span>
            )}
          </div>

          <svg
            viewBox={`0 0 ${chart.width} ${chart.height}`}
            className={`${styles.svg} ${compact ? styles.svgCompact : ''}`}
            role="img"
            aria-label={`Évolution du classement Elo sur ${chrono.length} parties`}
            onMouseLeave={() => setHoveredIdx(null)}
          >
            <defs>
              <linearGradient id="elo-area-gold" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#e5c481" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#cfa861" stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {chart.ticks.map((t) => (
              <g key={t.value}>
                <line
                  x1={chart.padL}
                  y1={t.y}
                  x2={chart.width - 10}
                  y2={t.y}
                  stroke="rgba(255,255,255,0.08)"
                  strokeDasharray="3 3"
                />
                <text
                  x={chart.padL - 5}
                  y={t.y + 3}
                  textAnchor="end"
                  fontSize={9.5}
                  fill="#8c92a4"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {t.value}
                </text>
              </g>
            ))}

            <path d={chart.areaPath} fill="url(#elo-area-gold)" />
            <path
              d={chart.linePath}
              fill="none"
              stroke="#e5c481"
              strokeWidth={2.2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />

            {chart.points.map((pt) => {
              const isSelected = activePoint?.index === pt.index;
              const dotColor = pt.record
                ? pt.record.outcome === 'win'
                  ? '#34d399'
                  : pt.record.outcome === 'loss'
                    ? '#f87171'
                    : '#94a3b8'
                : '#e5c481';
              return (
                <g key={pt.index}>
                  {isSelected && (
                    <circle cx={pt.x} cy={pt.y} r={6.5} fill="rgba(229, 196, 129, 0.24)" />
                  )}
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isSelected ? 4.2 : chart.points.length > 35 ? 2 : 3}
                    fill={dotColor}
                    stroke="#0d1016"
                    strokeWidth={1.2}
                  />
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={10}
                    fill="transparent"
                    className={styles.hitPoint}
                    tabIndex={0}
                    aria-label={`${pt.label} : ${pt.elo} Elo`}
                    onMouseEnter={() => setHoveredIdx(pt.index)}
                    onFocus={() => setHoveredIdx(pt.index)}
                  />
                </g>
              );
            })}

            <text
              x={chart.padL}
              y={chart.height - 5}
              fontSize={9.5}
              fill="#7c8296"
            >
              Départ
            </text>
            <text
              x={chart.width - 12}
              y={chart.height - 5}
              fontSize={9.5}
              textAnchor="end"
              fill="#7c8296"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {chrono.length} {chrono.length > 1 ? 'parties' : 'partie'}
            </text>
          </svg>
        </div>
      )}
    </div>
  );
}
