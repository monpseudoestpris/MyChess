import type { PieceColor } from '@rcg/shared';
import { squareToXY, type ArrowSpec } from '../board/boardTypes';

const COLORS = ['#22c55e', '#38bdf8', '#f59e0b', '#a78bfa'];

/** Flèches d'analyse dans le repère SVG d'un plateau 8x8 (1 unité = 1 case). */
export function BoardArrowsOverlay({ arrows, orientation }: { arrows: ArrowSpec[]; orientation: PieceColor }) {
  return (
    <g style={{ pointerEvents: 'none' }}>
      <defs>
        {COLORS.map((c, i) => (
          <marker key={c} id={`ah${i}`} markerWidth="4" markerHeight="4" refX="2.2" refY="2" orient="auto">
            <path d="M0,0 L4,2 L0,4 z" fill={c} />
          </marker>
        ))}
      </defs>
      {arrows.map((a) => {
        const s = squareToXY(a.from, orientation);
        const e = squareToXY(a.to, orientation);
        const i = Math.min(a.rank, COLORS.length - 1);
        const dx = e.x - s.x, dy = e.y - s.y;
        const len = Math.hypot(dx, dy) || 1;
        // raccourcit la flèche pour que la pointe tombe au centre de la case cible
        const ex = e.x + 0.5 - (dx / len) * 0.25, ey = e.y + 0.5 - (dy / len) * 0.25;
        return (
          <line
            key={`${a.from}${a.to}${a.rank}`}
            x1={s.x + 0.5} y1={s.y + 0.5} x2={ex} y2={ey}
            stroke={COLORS[i]} strokeWidth={0.14 - i * 0.02} strokeLinecap="round"
            opacity={a.rank === 0 ? 0.85 : 0.55} markerEnd={`url(#ah${i})`}
          />
        );
      })}
    </g>
  );
}
