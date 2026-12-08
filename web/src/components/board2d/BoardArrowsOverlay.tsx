import type { PieceColor } from '@rcg/shared';
import { ARROW_PALETTE, arrowSpecColor, squareToXY, type ArrowSpec, type ArrowTone } from '../board/boardTypes';

const ARROW_SHADING: Array<{ hi: string; mid: string; lo: string }> = [
  { hi: '#86efac', mid: '#34d399', lo: '#047857' },
  { hi: '#bfdbfe', mid: '#60a5fa', lo: '#1d4ed8' },
  { hi: '#fbcfe8', mid: '#f472b6', lo: '#be185d' },
  { hi: '#fde68a', mid: '#fbbf24', lo: '#b45309' },
];

const TONE_SHADING: Record<ArrowTone, { hi: string; mid: string; lo: string }> = {
  best: { hi: '#86efac', mid: '#34d399', lo: '#047857' },
  alt: { hi: '#bfdbfe', mid: '#60a5fa', lo: '#1d4ed8' },
  missed: { hi: '#fde68a', mid: '#fbbf24', lo: '#b45309' },
  danger: { hi: '#fca5a5', mid: '#ef4444', lo: '#991b1b' },
};

const TONE_LIST: ArrowTone[] = ['best', 'alt', 'missed', 'danger'];

/** Flèches d'analyse en relief (ombrage 3D, biseau spéculaire et contour) dans le repère 8x8. */
export function BoardArrowsOverlay({ arrows, orientation }: { arrows: ArrowSpec[]; orientation: PieceColor }) {
  return (
    <g style={{ pointerEvents: 'none' }}>
      <defs>
        <filter id="arrow-relief-shadow" x="-35%" y="-35%" width="170%" height="170%">
          <feDropShadow dx="0.028" dy="0.052" stdDeviation="0.036" floodColor="#040507" floodOpacity="0.68" />
        </filter>
        <filter id="pill-relief-shadow" x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="0.03" stdDeviation="0.025" floodColor="#040507" floodOpacity="0.72" />
        </filter>
        {ARROW_PALETTE.map((_, i) => {
          const shade = ARROW_SHADING[i] ?? ARROW_SHADING[0]!;
          return (
            <linearGradient key={i} id={`arrow-grad-${i}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={shade.hi} />
              <stop offset="48%" stopColor={shade.mid} />
              <stop offset="100%" stopColor={shade.lo} />
            </linearGradient>
          );
        })}
        {TONE_LIST.map((tone) => {
          const shade = TONE_SHADING[tone];
          return (
            <linearGradient key={tone} id={`arrow-grad-tone-${tone}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={shade.hi} />
              <stop offset="48%" stopColor={shade.mid} />
              <stop offset="100%" stopColor={shade.lo} />
            </linearGradient>
          );
        })}
      </defs>
      {arrows.map((a) => {
        const s = squareToXY(a.from, orientation);
        const e = squareToXY(a.to, orientation);
        const i = Math.min(Math.max(0, a.rank), ARROW_PALETTE.length - 1);
        const color = arrowSpecColor(a);
        const shade = a.tone ? TONE_SHADING[a.tone] : (ARROW_SHADING[i] ?? ARROW_SHADING[0]!);
        const gradId = a.tone ? `arrow-grad-tone-${a.tone}` : `arrow-grad-${i}`;
        const x1 = s.x + 0.5;
        const y1 = s.y + 0.5;
        const dx = e.x - s.x;
        const dy = e.y - s.y;
        const len = Math.hypot(dx, dy);
        if (len < 0.01) return null;

        const ux = dx / len;
        const uy = dy / len;
        // Vecteur orthogonal (orienté vers le "haut-gauche" visuel pour l'arête spéculaire)
        const px = -uy;
        const py = ux;

        const baseRadius = 0.12 - i * 0.012;
        const shaftHalf = 0.068 - i * 0.008;
        const headHalf = shaftHalf * 2.4;
        const headLen = Math.min(len * 0.44, 0.3 - i * 0.018);

        const startDist = 0.06;
        const tipDist = Math.max(startDist + headLen + 0.06, len - 0.12);
        const neckDist = tipDist - headLen;

        const sx = x1 + ux * startDist;
        const sy = y1 + uy * startDist;
        const nx = x1 + ux * neckDist;
        const ny = y1 + uy * neckDist;
        const tx = x1 + ux * tipDist;
        const ty = y1 + uy * tipDist;

        const bodyPath = [
          `M ${(sx + px * shaftHalf).toFixed(4)} ${(sy + py * shaftHalf).toFixed(4)}`,
          `L ${(nx + px * shaftHalf).toFixed(4)} ${(ny + py * shaftHalf).toFixed(4)}`,
          `L ${(nx + px * headHalf).toFixed(4)} ${(ny + py * headHalf).toFixed(4)}`,
          `L ${tx.toFixed(4)} ${ty.toFixed(4)}`,
          `L ${(nx - px * headHalf).toFixed(4)} ${(ny - py * headHalf).toFixed(4)}`,
          `L ${(nx - px * shaftHalf).toFixed(4)} ${(ny - py * shaftHalf).toFixed(4)}`,
          `L ${(sx - px * shaftHalf).toFixed(4)} ${(sy - py * shaftHalf).toFixed(4)}`,
          'Z',
        ].join(' ');

        const specOffset = shaftHalf * 0.36;
        const specPath = `M ${(sx + px * specOffset).toFixed(4)} ${(sy + py * specOffset).toFixed(4)} L ${(nx + px * specOffset).toFixed(4)} ${(ny + py * specOffset).toFixed(4)}`;

        const lx = x1 + ux * ((tipDist + startDist) * 0.52);
        const ly = y1 + uy * ((tipDist + startDist) * 0.52);
        const pillW = a.label ? Math.max(0.48, a.label.length * 0.145 + 0.18) : 0;
        const pillH = 0.31;
        const groupOpacity = a.rank === 0 ? 0.94 : Math.max(0.58, 0.82 - i * 0.1);

        return (
          <g key={`${a.from}${a.to}${a.rank}${a.tone ?? ''}`} opacity={groupOpacity}>
            <g filter="url(#arrow-relief-shadow)">
              <circle
                cx={x1}
                cy={y1}
                r={baseRadius}
                fill={`url(#${gradId})`}
                stroke="rgba(6, 8, 12, 0.72)"
                strokeWidth={0.028}
              />
              <path
                d={bodyPath}
                fill={`url(#${gradId})`}
                stroke="rgba(6, 8, 12, 0.72)"
                strokeWidth={0.03}
                strokeLinejoin="round"
              />
              <path
                d={specPath}
                stroke={shade.hi}
                strokeWidth={shaftHalf * 0.42}
                strokeLinecap="round"
                opacity={0.72}
              />
            </g>
            {a.label && (
              <g filter="url(#pill-relief-shadow)">
                <rect
                  x={lx - pillW / 2}
                  y={ly - pillH / 2}
                  width={pillW}
                  height={pillH}
                  rx={0.1}
                  fill="rgba(12, 14, 19, 0.94)"
                  stroke={color}
                  strokeWidth={0.038}
                />
                <text
                  x={lx}
                  y={ly}
                  fontSize={0.19}
                  fontWeight={700}
                  fontFamily="var(--mono, monospace)"
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={shade.hi}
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
