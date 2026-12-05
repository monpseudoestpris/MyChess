import { useMemo, useRef, useState } from 'react';
import { getBoardTheme } from '../../themes/boardThemes';
import { PieceDefs, PieceSprite2D } from "../../themes/pieceSprites2d";
import {
  isSquareDark, parseFenPieces, squareToXY, xyToSquare, type BoardMove, type BoardViewProps,
} from '../board/boardTypes';
import { BoardArrowsOverlay } from './BoardArrowsOverlay';
import { PromotionModal } from './PromotionModal';

interface Drag { from: string; x: number; y: number; moved: boolean }

export function ChessBoard2D(p: BoardViewProps) {
  const theme = getBoardTheme(p.themeId).palette2d;
  const svgRef = useRef<SVGSVGElement>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [promo, setPromo] = useState<{ from: string; to: string } | null>(null);
  const pieces = useMemo(() => parseFenPieces(p.fen), [p.fen]);
  const byPiece = useMemo(() => new Map(pieces.map((pc) => [pc.square, pc])), [pieces]);
  const targets = useMemo(() => new Set(selected ? p.legalTargets(selected) : []), [selected, p]);

  const toBoardXY = (e: { clientX: number; clientY: number }) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r) return { x: -1, y: -1 };
    return { x: ((e.clientX - r.left) / r.width) * 8.8 - 0.4, y: ((e.clientY - r.top) / r.height) * 8.8 - 0.4 };
  };

  const attempt = (from: string, to: string) => {
    setSelected(null);
    if (from === to || !p.legalTargets(from).includes(to)) return;
    if (p.needsPromotion(from, to)) setPromo({ from, to });
    else p.onMove({ from, to });
  };

  const canPick = (sq: string) => {
    const pc = byPiece.get(sq);
    return p.interactive && !!pc && pc.color === p.humanSide;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (!p.interactive || promo) return;
    const { x, y } = toBoardXY(e);
    const sq = xyToSquare(Math.floor(x), Math.floor(y), p.orientation);
    if (!sq) return;
    if (selected && targets.has(sq)) { attempt(selected, sq); return; }
    if (canPick(sq)) {
      setSelected(sq);
      setDrag({ from: sq, x, y, moved: false });
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    } else setSelected(null);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag) return;
    const { x, y } = toBoardXY(e);
    setDrag({ ...drag, x, y, moved: drag.moved || Math.hypot(x - drag.x, y - drag.y) > 0.1 });
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (!drag) return;
    const { x, y } = toBoardXY(e);
    const sq = xyToSquare(Math.floor(x), Math.floor(y), p.orientation);
    const wasDrag = drag.moved;
    setDrag(null);
    if (wasDrag && sq) attempt(drag.from, sq);
  };

  const finishPromotion = (piece: BoardMove['promotion']) => {
    if (promo && piece) p.onMove({ ...promo, promotion: piece });
    setPromo(null);
  };

  const files = p.orientation === 'w' ? 'abcdefgh' : 'hgfedcba';
  const ranks = p.orientation === 'w' ? '87654321' : '12345678';

  return (
    <div className="board2d" style={{ background: theme.frameBg }}>
      <svg
        ref={svgRef}
        viewBox="-0.4 -0.4 8.8 8.8"
        className="board2d-svg"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        role="img"
        aria-label="Échiquier"
        style={{ touchAction: 'none', cursor: p.interactive ? 'pointer' : 'default' }}
      >
        <PieceDefs styleId={p.pieceStyleId} />
        {Array.from({ length: 64 }, (_, i) => {
          const x = i % 8, y = Math.floor(i / 8);
          const sq = xyToSquare(x, y, p.orientation) as string;
          const dark = isSquareDark(sq);
          const hl = p.lastMove && (p.lastMove.from === sq || p.lastMove.to === sq);
          return (
            <g key={sq}>
              <rect x={x} y={y} width={1} height={1} fill={dark ? theme.darkSquare : theme.lightSquare} />
              {hl && <rect x={x} y={y} width={1} height={1} fill={theme.lastMoveHighlight} />}
              {p.checkSquare === sq && <rect x={x} y={y} width={1} height={1} fill={theme.checkHighlight} />}
              {selected === sq && <rect x={x} y={y} width={1} height={1} fill={theme.lastMoveHighlight} />}
            </g>
          );
        })}
        {/* coordonnées dans la marge, hors des cases (jamais cachées par les pièces) */}
        {files.split('').map((f, i) => (
          <text key={`f${f}`} x={i + 0.5} y={8.26} fontSize={0.22} fontWeight={600} textAnchor="middle" fill="#d8cfbd" opacity={0.8} style={{ pointerEvents: 'none' }}>{f}</text>
        ))}
        {ranks.split('').map((r, i) => (
          <text key={`r${r}`} x={-0.2} y={i + 0.5} fontSize={0.22} fontWeight={600} textAnchor="middle" dominantBaseline="central" fill="#d8cfbd" opacity={0.8} style={{ pointerEvents: 'none' }}>{r}</text>
        ))}
        {pieces.map((pc) => {
          if (drag?.moved && drag.from === pc.square) return null;
          const { x, y } = squareToXY(pc.square, p.orientation);
          return <PieceSprite2D key={`${pc.square}${pc.type}${pc.color}`} type={pc.type} color={pc.color} x={x} y={y} styleId={p.pieceStyleId} modelId={p.pieceModel2dId} />;
        })}
        {[...targets].map((sq) => {
          const { x, y } = squareToXY(sq, p.orientation);
          const capture = byPiece.has(sq);
          return capture
            ? <circle key={sq} cx={x + 0.5} cy={y + 0.5} r={0.46} fill="none" stroke={theme.legalMoveDot} strokeWidth={0.08} style={{ pointerEvents: 'none' }} />
            : <circle key={sq} cx={x + 0.5} cy={y + 0.5} r={0.16} fill={theme.legalMoveDot} style={{ pointerEvents: 'none' }} />;
        })}
        <BoardArrowsOverlay arrows={p.arrows} orientation={p.orientation} />
        {drag?.moved && byPiece.get(drag.from) && (
          <PieceSprite2D type={(byPiece.get(drag.from) as { type: 'p' }).type} color={(byPiece.get(drag.from) as { color: 'w' }).color} x={drag.x - 0.5} y={drag.y - 0.5} dragging styleId={p.pieceStyleId} modelId={p.pieceModel2dId} />
        )}
      </svg>
      {promo && <PromotionModal color={p.humanSide ?? 'w'} pieceStyleId={p.pieceStyleId} pieceModel2dId={p.pieceModel2dId} onPick={finishPromotion} onCancel={() => setPromo(null)} />}
    </div>
  );
}
