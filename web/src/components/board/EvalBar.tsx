import type { PieceColor, UciScore } from '@rcg/shared';

/** Convertit un score UCI (point de vue du camp au trait) en fraction 0..1 favorable aux Blancs. */
export function whiteShare(score: UciScore | null, turn: PieceColor): number {
  if (!score) return 0.5;
  const sign = turn === 'w' ? 1 : -1;
  if (score.kind === 'mate') return score.value * sign > 0 ? 1 : 0;
  const cp = score.value * sign;
  return 1 / (1 + Math.exp(-cp / 220));
}

export function formatScore(score: UciScore | null, turn: PieceColor): string {
  if (!score) return '–';
  const sign = turn === 'w' ? 1 : -1;
  const v = score.value * sign;
  if (score.kind === 'mate') return `${v > 0 ? '+' : '-'}M${Math.abs(v)}`;
  return `${v >= 0 ? '+' : ''}${(v / 100).toFixed(2)}`;
}

export function EvalBar({ score, turn, orientation }: { score: UciScore | null; turn: PieceColor; orientation: PieceColor }) {
  const share = whiteShare(score, turn);
  const whiteOnBottom = orientation === 'w';
  return (
    <div className="evalbar" role="meter" aria-label="Évaluation" aria-valuenow={Math.round(share * 100)} aria-valuemin={0} aria-valuemax={100}
         style={{ flexDirection: whiteOnBottom ? 'column-reverse' : 'column' }}>
      <div className="evalbar-white" style={{ height: `${share * 100}%` }} />
      <div className="evalbar-black" style={{ flex: 1 }} />
      {score && <span className="evalbar-label mono" style={{ [whiteOnBottom ? 'bottom' : 'top']: 4 }}>{formatScore(score, turn)}</span>}
    </div>
  );
}
