import { memo } from 'react';
import type { PieceColor, PieceType } from '@rcg/shared';
import { sprite2dParts, type Sprite2dParts } from './pieceProfiles';
import { getPieceStyle } from './pieceStyles';

const cache = new Map<PieceType, Sprite2dParts>();
const parts = (t: PieceType): Sprite2dParts => {
  let p = cache.get(t);
  if (!p) { p = sprite2dParts(t); cache.set(t, p); }
  return p;
};

/** Dégradés partagés : à placer une fois dans chaque <svg> qui affiche des pièces. */
export function PieceDefs({ styleId, idPrefix = '' }: { styleId?: string; idPrefix?: string }) {
  const pal = getPieceStyle(styleId).palette2d;
  const [w0, w1, w2] = pal.whiteGradient;
  const [b0, b1, b2] = pal.blackGradient;
  return (
    <defs>
      <linearGradient id={`${idPrefix}pg-w`} x1="0" x2="1" y1="0" y2="0.15">
        <stop offset="0" stopColor={w0} />
        <stop offset="0.42" stopColor={w1} />
        <stop offset="1" stopColor={w2} />
      </linearGradient>
      <linearGradient id={`${idPrefix}pg-b`} x1="0" x2="1" y1="0" y2="0.15">
        <stop offset="0" stopColor={b0} />
        <stop offset="0.4" stopColor={b1} />
        <stop offset="1" stopColor={b2} />
      </linearGradient>
      <filter id={`${idPrefix}pg-shadow`} x="-30%" y="-30%" width="160%" height="160%">
        <feDropShadow dx="0" dy="0.025" stdDeviation="0.02" floodColor="#000" floodOpacity="0.45" />
      </filter>
    </defs>
  );
}

interface Props {
  type: PieceType;
  color: PieceColor;
  x: number;
  y: number;
  dragging?: boolean;
  styleId?: string;
  idPrefix?: string;
}

/** Pièce 2D vectorielle (Staunton). Coordonnées (x, y) en unités de case. */
export const PieceSprite2D = memo(function PieceSprite2D({ type, color, x, y, dragging, styleId, idPrefix = '' }: Props) {
  const p = parts(type);
  const pal = getPieceStyle(styleId).palette2d;
  const white = color === 'w';
  const fill = white ? `url(#${idPrefix}pg-w)` : `url(#${idPrefix}pg-b)`;
  const stroke = white ? pal.whiteStroke : pal.blackStroke;
  const accent = white ? pal.whiteAccent : pal.blackAccent;
  return (
    <g
      transform={`translate(${x} ${y})`}
      filter={dragging || !pal.shadow ? undefined : `url(#${idPrefix}pg-shadow)`}
      style={{ pointerEvents: 'none' }}
      strokeLinejoin="round"
    >
      <g fill={fill} stroke={stroke} strokeWidth={pal.strokeWidth}>
        {p.paths.map((d, i) => <path key={i} d={d} />)}
        {p.circles.map((c, i) => <circle key={i} cx={c.cx} cy={c.cy} r={c.r} />)}
      </g>
      {p.lines.map((l, i) => (
        <line key={i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke={accent} strokeWidth={l.w} strokeLinecap="round" opacity={0.85} />
      ))}
      {type === 'n' && <circle cx={0.54 - 0.108} cy={0.95 - 0.7 * 0.68} r={0.018} fill={accent} stroke="none" />}
    </g>
  );
});
