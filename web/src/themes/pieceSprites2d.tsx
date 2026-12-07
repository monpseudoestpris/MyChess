import { memo } from 'react';
import type { PieceColor, PieceType } from '@rcg/shared';
import { getPieceModel2d } from './pieceModels2d';
import { getPieceStyle } from './pieceStyles';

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
      <filter id={`${idPrefix}pg-shadow-drag`} x="-45%" y="-45%" width="190%" height="190%">
        <feDropShadow dx="0" dy="0.095" stdDeviation="0.055" floodColor="#000" floodOpacity="0.58" />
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
  modelId?: string;
  idPrefix?: string;
}

/** Pièce 2D vectorielle (selon le modèle 2D choisi). Coordonnées (x, y) en unités de case. */
export const PieceSprite2D = memo(function PieceSprite2D({ type, color, x, y, dragging, styleId, modelId, idPrefix = '' }: Props) {
  const geom = getPieceModel2d(modelId).getGeometry(type);
  const pal = getPieceStyle(styleId).palette2d;
  const white = color === 'w';
  const fill = white ? `url(#${idPrefix}pg-w)` : `url(#${idPrefix}pg-b)`;
  const stroke = white ? pal.whiteStroke : pal.blackStroke;
  const accent = white ? pal.whiteAccent : pal.blackAccent;
  const strokeWidth = geom.crispEdges ? Math.min(pal.strokeWidth, 0.012) : pal.strokeWidth;
  const transform = dragging
    ? `translate(${x + 0.5} ${y + 0.5}) scale(1.12) translate(-0.5 -0.5)`
    : `translate(${x} ${y})`;
  const filter = dragging
    ? `url(#${idPrefix}pg-shadow-drag)`
    : pal.shadow
      ? `url(#${idPrefix}pg-shadow)`
      : undefined;
  return (
    <g
      transform={transform}
      filter={filter}
      style={{ pointerEvents: 'none' }}
      strokeLinejoin={geom.crispEdges ? 'miter' : 'round'}
      shapeRendering={geom.crispEdges ? 'crispEdges' : undefined}
    >
      <g fill={fill} stroke={stroke} strokeWidth={strokeWidth}>
        {geom.paths.map((d, i) => <path key={i} d={d} />)}
        {geom.circles?.map((c, i) => <circle key={i} cx={c.cx} cy={c.cy} r={c.r} />)}
      </g>
      {geom.lines?.map((l, i) => (
        <line key={i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke={accent} strokeWidth={l.w} strokeLinecap="round" opacity={0.85} />
      ))}
      {geom.accentPaths?.map((d, i) => (
        <path key={i} d={d} fill={accent} stroke="none" opacity={0.9} />
      ))}
      {geom.accentCircles?.map((c, i) => (
        <circle key={i} cx={c.cx} cy={c.cy} r={c.r} fill={accent} stroke="none" />
      ))}
    </g>
  );
});
