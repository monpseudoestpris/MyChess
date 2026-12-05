import type { PieceColor } from '@rcg/shared';
import { ARROW_PALETTE, arrowColor, squareToXY, type ArrowSpec } from '../board/boardTypes';

/** Flèches d'analyse dans le repère SVG d'un plateau 8x8 (1 unité = 1 case). */
export function BoardArrowsOverlay({ arrows, orientation }: { arrows: ArrowSpec[]; orientation: PieceColor }) {
  return (
    <g style={{ pointerEvents: 'none' }}>
      <defs>
        {ARROW_PALETTE.map((c, i) => (
          <marker key={c} id={`ah${i}`} markerWidth="4" markerHeight="4" refX="2.2" refY="2" orient="auto">
            <path d="M0,0 L4,2 L0,4 z" fill={c} />
          </marker>
        ))}
      </defs>
      {arrows.map((a) => {
        const s = squareToXY(a.from, orientation);
        const e = squareToXY(a.to, orientation);
        const i = Math.min(Math.max(0, a.rank), ARROW_PALETTE.length - 1);
        const color = arrowColor(a.rank);
        const x1 = s.x + 0.5, y1 = s.y + 0.5;
        const dx = e.x - s.x, dy = e.y - s.y;
        const len = Math.hypot(dx, dy) || 1;
        // raccourcit la flèche pour que la pointe tombe au centre de la case cible
        const ex = e.x + 0.5 - (dx / len) * 0.25, ey = e.y + 0.5 - (dy / len) * 0.25;
        const lx = x1 + (ex - x1) * 0.54;
        const ly = y1 + (ey - y1) * 0.54;
        const pillW = a.label ? Math.max(0.46, a.label.length * 0.145 + 0.18) : 0;
        const pillH = 0.3;
        return (
          <g key={`${a.from}${a.to}${a.rank}`}>
            <line
              x1={x1} y1={y1} x2={ex} y2={ey}
              stroke={color} strokeWidth={0.14 - i * 0.02} strokeLinecap="round"
              opacity={a.rank === 0 ? 0.85 : 0.62} markerEnd={`url(#ah${i})`}
            />
            {a.label && (
              <g>
                <rect
                  x={lx - pillW / 2}
                  y={ly - pillH / 2}
                  width={pillW}
                  height={pillH}
                  rx={0.1}
                  fill="rgba(13, 16, 14, 0.9)"
                  stroke={color}
                  strokeWidth={0.04}
                />
                <text
                  x={lx}
                  y={ly}
                  fontSize={0.2}
                  fontWeight={700}
                  fontFamily="var(--mono, monospace)"
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={color}
                >
                  {a.label}
                </text>
              </g>
            )}
          </g>
        );
      })}
    </g>
  );
}
