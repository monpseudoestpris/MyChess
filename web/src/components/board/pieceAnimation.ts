import type { PieceColor, PieceType } from '@rcg/shared';
import { parseFenPieces, type BoardMove } from './boardTypes';

export interface PieceAnimationSpec {
  from: string;
  to: string;
  pieceCode: string;
}

interface ParsedPiece {
  square: string;
  type: PieceType;
  color: PieceColor;
  code: string;
}

function toCode(type: PieceType, color: PieceColor): string {
  return color === 'w' ? type.toUpperCase() : type.toLowerCase();
}

function squareCoords(sq: string): [number, number] {
  return [sq.charCodeAt(0) - 97, Number(sq[1]) - 1];
}

function squareDist(a: string, b: string): number {
  const [af, ar] = squareCoords(a);
  const [bf, br] = squareCoords(b);
  return Math.abs(af - bf) + Math.abs(ar - br);
}

function isPromotionPair(from: ParsedPiece, to: ParsedPiece): boolean {
  if (from.color !== to.color) return false;
  const [ff, fr] = squareCoords(from.square);
  const [tf, tr] = squareCoords(to.square);
  if (Math.abs(ff - tf) > 1) return false;
  if (from.type === 'p' && to.type !== 'p') {
    return (from.color === 'w' && fr === 6 && tr === 7) || (from.color === 'b' && fr === 1 && tr === 0);
  }
  if (to.type === 'p' && from.type !== 'p') {
    return (to.color === 'w' && fr === 7 && tr === 6) || (to.color === 'b' && fr === 0 && tr === 1);
  }
  return false;
}

/**
 * Déduit les translations de pièces entre deux FEN consécutifs (coup normal, roque,
 * prise en passant, promotion ou retour arrière en relecture PGN/SCID).
 * Renvoie une liste vide si la position est réinitialisée (> 6 cases modifiées).
 */
export function computePieceAnimations(
  prevFen: string | null | undefined,
  nextFen: string,
  lastMove: BoardMove | null,
  skipFromSquare?: string | null,
): PieceAnimationSpec[] {
  if (!prevFen || prevFen === nextFen) return [];

  const prevList: ParsedPiece[] = parseFenPieces(prevFen).map((p) => ({
    ...p,
    code: toCode(p.type, p.color),
  }));
  const nextList: ParsedPiece[] = parseFenPieces(nextFen).map((p) => ({
    ...p,
    code: toCode(p.type, p.color),
  }));
  if (prevList.length === 0 || nextList.length === 0) return [];

  const prevMap = new Map(prevList.map((p) => [p.square, p]));
  const nextMap = new Map(nextList.map((p) => [p.square, p]));

  const disappeared = prevList.filter((p) => nextMap.get(p.square)?.code !== p.code);
  const appeared = nextList.filter((p) => prevMap.get(p.square)?.code !== p.code);

  if (disappeared.length === 0 || appeared.length === 0 || disappeared.length + appeared.length > 6) {
    return [];
  }

  const usedFrom = new Set<string>();
  const usedTo = new Set<string>();
  const out: PieceAnimationSpec[] = [];

  const pair = (from: ParsedPiece, to: ParsedPiece) => {
    usedFrom.add(from.square);
    usedTo.add(to.square);
    out.push({ from: from.square, to: to.square, pieceCode: to.code });
  };

  // 1. Priorité au couple explicite de `lastMove` s'il correspond à une vraie transition
  if (lastMove) {
    const lf = disappeared.find((p) => p.square === lastMove.from);
    const lt = appeared.find((p) => p.square === lastMove.to);
    if (lf && lt && (lf.code === lt.code || isPromotionPair(lf, lt))) {
      pair(lf, lt);
    }
  }

  // 2. Appariement exact par type+couleur (ex: tour du roque ou retour arrière)
  for (const dst of appeared) {
    if (usedTo.has(dst.square)) continue;
    let best: ParsedPiece | null = null;
    let bestDist = Infinity;
    for (const src of disappeared) {
      if (usedFrom.has(src.square) || src.code !== dst.code) continue;
      const d = squareDist(src.square, dst.square);
      if (d < bestDist) {
        best = src;
        bestDist = d;
      }
    }
    if (best) pair(best, dst);
  }

  // 3. Repli pour promotion / dé-promotion (utile lors de la navigation arrière en relecture)
  for (const dst of appeared) {
    if (usedTo.has(dst.square)) continue;
    const promoSrc = disappeared.find((src) => !usedFrom.has(src.square) && isPromotionPair(src, dst));
    if (promoSrc) pair(promoSrc, dst);
  }

  const trimmed = out.slice(0, 2);
  if (!skipFromSquare) return trimmed;
  return trimmed.filter((a) => a.from !== skipFromSquare);
}
