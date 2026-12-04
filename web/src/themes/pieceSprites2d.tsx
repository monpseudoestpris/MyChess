import type { PieceColor, PieceType } from '@rcg/shared';

const GLYPH: Record<PieceType, string> = { k: '\u265A', q: '\u265B', r: '\u265C', b: '\u265D', n: '\u265E', p: '\u265F' };

interface Props { type: PieceType; color: PieceColor; x: number; y: number; dragging?: boolean }

/** Pièce 2D (glyphe plein forcé en mode texte, contour pour le contraste). Coordonnées en unités de case. */
export function PieceSprite2D({ type, color, x, y, dragging }: Props) {
  const white = color === 'w';
  return (
    <text
      x={x + 0.5}
      y={y + 0.5}
      textAnchor="middle"
      dominantBaseline="central"
      fontSize={0.86}
      fontFamily="'Noto Sans Symbols 2','Segoe UI Symbol','DejaVu Sans',serif"
      fill={white ? '#fbf7ee' : '#1b1612'}
      stroke={white ? '#2a2118' : '#e9e2d4'}
      strokeWidth={0.025}
      paintOrder="stroke"
      style={{ pointerEvents: 'none', filter: dragging ? 'drop-shadow(0 0.08px 0.1px rgba(0,0,0,.6))' : undefined }}
    >
      {GLYPH[type]}{'\uFE0E'}
    </text>
  );
}
