import type { PieceColor, PieceType } from '@rcg/shared';

export const ARROW_PALETTE = ['#22c55e', '#38bdf8', '#f59e0b', '#a78bfa'] as const;

export type ArrowTone = 'best' | 'alt' | 'danger' | 'missed';

export const ARROW_TONE_COLORS: Readonly<Record<ArrowTone, string>> = {
  best: '#22c55e',
  alt: '#38bdf8',
  missed: '#f59e0b',
  danger: '#ef4444',
};

export function arrowColor(rank: number): string {
  return ARROW_PALETTE[Math.min(Math.max(0, rank), ARROW_PALETTE.length - 1)] as string;
}

export function arrowSpecColor(a: Pick<ArrowSpec, 'rank' | 'tone'>): string {
  return a.tone ? ARROW_TONE_COLORS[a.tone] : arrowColor(a.rank);
}

export interface ArrowSpec {
  from: string;
  to: string;
  /** 0 = meilleure ligne, plus grand = moins prioritaire */
  rank: number;
  /** Tonalité sémantique optionnelle (prioritaire sur `rank` pour la couleur) */
  tone?: ArrowTone;
  /** Étiquette courte affichée sur la flèche (ex. coup SAN `Nc3`, `f3`) */
  label?: string;
}

export interface BoardMove { from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n' }

export interface SquareHighlight {
  square: string;
  color: string;
  /** Opacité de remplissage (défaut 0.34). */
  opacity?: number;
  /** Étiquette courte affichée en coin haut-droit (ex. "+2", "d4"). */
  badge?: string;
}

/** Contrat commun aux plateaux 2D et 3D. */
export interface BoardViewProps {
  fen: string;
  orientation: PieceColor;
  themeId: string;
  pieceStyleId?: string;
  pieceModel2dId?: string;
  pieceModelId?: string;
  lastMove: { from: string; to: string } | null;
  checkSquare: string | null;
  arrows: ArrowSpec[];
  /** Surlignages pédagogiques de cases (carte de contrôle du centre, avant-postes, etc.). */
  squareHighlights?: readonly SquareHighlight[];
  interactive: boolean;
  /** Cases de destination légales depuis une case (pour surbrillance) */
  legalTargets: (from: string) => string[];
  needsPromotion: (from: string, to: string) => boolean;
  /** Camp autorisé à jouer à la main (null = personne) */
  humanSide: PieceColor | null;
  onMove: (m: BoardMove) => void;
}

export interface BoardPiece { square: string; type: PieceType; color: PieceColor }

const FILES = 'abcdefgh';

export function parseFenPieces(fen: string): BoardPiece[] {
  const rows = (fen.split(' ')[0] ?? '').split('/');
  const out: BoardPiece[] = [];
  rows.forEach((row, r) => {
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) { f += Number(ch); continue; }
      out.push({
        square: `${FILES[f]}${8 - r}`,
        type: ch.toLowerCase() as PieceType,
        color: ch === ch.toUpperCase() ? 'w' : 'b',
      });
      f++;
    }
  });
  return out;
}

export function findKingSquare(fen: string, color: PieceColor): string | null {
  return parseFenPieces(fen).find((p) => p.type === 'k' && p.color === color)?.square ?? null;
}

/** Coordonnées colonne/ligne (0..7) d'une case depuis le point de vue du camp affiché. */
export function squareToXY(square: string, orientation: PieceColor): { x: number; y: number } {
  const f = FILES.indexOf(square[0] as string);
  const r = Number(square[1]) - 1;
  return orientation === 'w' ? { x: f, y: 7 - r } : { x: 7 - f, y: r };
}

export function xyToSquare(x: number, y: number, orientation: PieceColor): string | null {
  if (x < 0 || x > 7 || y < 0 || y > 7) return null;
  const f = orientation === 'w' ? x : 7 - x;
  const r = orientation === 'w' ? 7 - y : y;
  return `${FILES[f]}${r + 1}`;
}

export const isSquareDark = (square: string): boolean =>
  (FILES.indexOf(square[0] as string) + Number(square[1])) % 2 === 1;

export const GAME_ARROWS_STORAGE_KEY = 'mychess.gameArrows.v1';

/** Charge la préférence d'affichage des flèches en partie (désactivé par défaut). */
export function loadGameArrowsEnabled(storage?: Pick<Storage, 'getItem'>): boolean {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    return store?.getItem(GAME_ARROWS_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/** Enregistre la préférence d'affichage des flèches en partie. */
export function saveGameArrowsEnabled(enabled: boolean, storage?: Pick<Storage, 'setItem'>): void {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    store?.setItem(GAME_ARROWS_STORAGE_KEY, enabled ? '1' : '0');
  } catch { /* sandbox / CSP */ }
}
