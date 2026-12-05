import type { PieceColor } from '@rcg/shared';
import { PieceDefs, PieceSprite2D } from "../../themes/pieceSprites2d";

type Promo = 'q' | 'r' | 'b' | 'n';

/** Sélecteur de promotion (HTML, accessible clavier). */
export function PromotionModal({ color, pieceStyleId, pieceModel2dId, onPick, onCancel }: { color: PieceColor; pieceStyleId?: string; pieceModel2dId?: string; onPick: (p: Promo) => void; onCancel: () => void }) {
  const choices: Promo[] = ['q', 'r', 'b', 'n'];
  const names = { q: 'Dame', r: 'Tour', b: 'Fou', n: 'Cavalier' } as const;
  return (
    <div className="promo-backdrop" onClick={onCancel} role="dialog" aria-label="Choisir la pièce de promotion">
      <div className="promo-box" onClick={(e) => e.stopPropagation()}>
        {choices.map((p, i) => (
          <button key={p} className="promo-btn" autoFocus={i === 0} onClick={() => onPick(p)} aria-label={names[p]} title={names[p]}>
            <svg viewBox="0 0 1 1" width="56" height="56">
              <PieceDefs styleId={pieceStyleId} idPrefix={`promo-${p}-`} />
              <PieceSprite2D type={p} color={color} x={0} y={0} styleId={pieceStyleId} modelId={pieceModel2dId} idPrefix={`promo-${p}-`} />
            </svg>
          </button>
        ))}
      </div>
    </div>
  );
}
