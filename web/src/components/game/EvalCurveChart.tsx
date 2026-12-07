import { useMemo, useState, type MouseEvent } from 'react';
import { scoreToWinPercent, type GameReviewReport, type MoveClassification, type ReviewedMove } from '@rcg/shared';
import { formatScore } from '../board/EvalBar';
import styles from './EvalCurveChart.module.css';

interface Props {
  report: GameReviewReport;
  currentPly: number;
  onSelectPly: (ply: number) => void;
}

interface ChartPoint {
  ply: number;
  x: number;
  y: number;
  winW: number;
  scoreText: string;
  move?: ReviewedMove;
}

const MARKER_COLORS: Partial<Record<MoveClassification, string>> = {
  great: '#6fd18e',
  inaccuracy: '#e8b85a',
  mistake: '#e59254',
  blunder: '#e7786a',
};

export function EvalCurveChart({ report, currentPly, onSelectPly }: Props) {
  const [hoveredPly, setHoveredPly] = useState<number | null>(null);

  const moveByPly = useMemo(() => {
    const map = new Map<number, ReviewedMove>();
    for (const m of report.moves) map.set(m.ply, m);
    return map;
  }, [report.moves]);

  const chart = useMemo(() => {
    const width = 360;
    const height = 112;
    const padL = 8;
    const padR = 8;
    const padT = 10;
    const padB = 10;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const total = Math.max(2, report.totalPlies);
    const xAt = (ply: number) => padL + (ply / (total - 1)) * plotW;
    const yAt = (winW: number) => padT + (1 - winW / 100) * plotH;
    const midY = yAt(50);

    const points: ChartPoint[] = [];
    for (let ply = 0; ply < report.plies.length; ply++) {
      const p = report.plies[ply];
      if (!p?.score) continue;
      const winW = scoreToWinPercent(p.score, p.turn, 'w');
      points.push({
        ply,
        x: xAt(ply),
        y: yAt(winW),
        winW,
        scoreText: formatScore(p.score, p.turn),
        move: moveByPly.get(ply),
      });
    }

    if (points.length === 0) return null;
    const linePath = points
      .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
      .join(' ');
    const first = points[0]!;
    const last = points[points.length - 1]!;
    const areaPath = `${linePath} L ${last.x.toFixed(1)} ${midY.toFixed(1)} L ${first.x.toFixed(1)} ${midY.toFixed(1)} Z`;

    return { width, height, padL, padR, padT, plotW, plotH, midY, total, xAt, points, linePath, areaPath };
  }, [report.plies, report.totalPlies, moveByPly]);

  if (!chart) return null;

  const inspectPly = hoveredPly !== null ? hoveredPly : currentPly;
  const activePoint = chart.points.find((pt) => pt.ply === inspectPly) ?? chart.points[chart.points.length - 1]!;
  const currentPoint = chart.points.find((pt) => pt.ply === currentPly);

  const handleSvgClick = (e: MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * chart.width;
    const ratio = Math.max(0, Math.min(1, (svgX - chart.padL) / chart.plotW));
    const nearestPly = Math.round(ratio * (chart.total - 1));
    onSelectPly(nearestPly);
  };

  const headLabel = activePoint.move
    ? `${activePoint.move.moveNumber}${activePoint.move.side === 'w' ? '.' : '...'} ${activePoint.move.san}${activePoint.move.nag}`
    : activePoint.ply === 0
      ? 'Position initiale'
      : `Demi-coup ${activePoint.ply}`;

  return (
    <div className={styles.box}>
      <div className={styles.head}>
        <span className={styles.meta}>{headLabel}</span>
        <span className={styles.score}>{activePoint.scoreText}</span>
      </div>
      <svg
        viewBox={`0 0 ${chart.width} ${chart.height}`}
        className={styles.svg}
        role="img"
        aria-label="Courbe d'évaluation de la partie"
        onClick={handleSvgClick}
        onMouseLeave={() => setHoveredPly(null)}
      >
        <defs>
          <clipPath id="eval-above-mid">
            <rect x={chart.padL} y={chart.padT} width={chart.plotW} height={chart.midY - chart.padT} />
          </clipPath>
          <clipPath id="eval-below-mid">
            <rect x={chart.padL} y={chart.midY} width={chart.plotW} height={chart.padT + chart.plotH - chart.midY} />
          </clipPath>
        </defs>

        <line
          x1={chart.padL}
          y1={chart.midY}
          x2={chart.width - chart.padR}
          y2={chart.midY}
          stroke="rgba(255, 255, 255, 0.16)"
          strokeDasharray="3 3"
        />

        <path d={chart.areaPath} fill="rgba(242, 237, 228, 0.16)" clipPath="url(#eval-above-mid)" />
        <path d={chart.areaPath} fill="rgba(148, 163, 184, 0.14)" clipPath="url(#eval-below-mid)" />

        <path
          d={chart.linePath}
          fill="none"
          stroke="#cfa861"
          strokeWidth={1.9}
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {currentPly >= 0 && currentPly < chart.total && (
          <line
            x1={chart.xAt(currentPly)}
            y1={chart.padT}
            x2={chart.xAt(currentPly)}
            y2={chart.padT + chart.plotH}
            stroke="rgba(229, 196, 129, 0.55)"
            strokeWidth={1.2}
          />
        )}

        {currentPoint && (
          <circle
            cx={currentPoint.x}
            cy={currentPoint.y}
            r={4.2}
            fill="#e5c481"
            stroke="#0a0c10"
            strokeWidth={1.4}
          />
        )}

        {chart.points.map((pt) => {
          const color = pt.move ? MARKER_COLORS[pt.move.classification] : undefined;
          if (!color) return null;
          return (
            <g key={pt.ply}>
              <circle cx={pt.x} cy={pt.y} r={3.4} fill={color} stroke="#0a0c10" strokeWidth={1.1} />
              <circle
                cx={pt.x}
                cy={pt.y}
                r={9}
                fill="transparent"
                className={styles.hit}
                onMouseEnter={() => setHoveredPly(pt.ply)}
                onClick={(ev) => {
                  ev.stopPropagation();
                  onSelectPly(pt.ply);
                }}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
