import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { getBoardTheme } from '../../themes/boardThemes';
import { PieceDefs, PieceSprite2D } from '../../themes/pieceSprites2d';
import {
  isSquareDark, parseFenPieces, squareToXY, xyToSquare, type BoardMove, type BoardViewProps,
} from '../board/boardTypes';
import {
  createDragOrigin,
  hasExceededDragThreshold,
  isPrimaryPointerEvent,
  resolveDropOutcome,
  type DragOrigin,
} from '../board/boardDrag';
import { computePieceAnimations } from '../board/pieceAnimation';
import { BoardArrowsOverlay } from './BoardArrowsOverlay';
import { PromotionModal } from './PromotionModal';

interface ActiveDragUi {
  from: string;
  hoverSquare: string | null;
}
interface ActiveAnim { el: SVGGElement; dx: number; dy: number; t0: number; dur: number }

const MOVE_ANIM_MS = 210;
const SNAP_BACK_MS = 140;

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
}

export function ChessBoard2D(p: BoardViewProps) {
  const theme = getBoardTheme(p.themeId).palette2d;
  const svgRef = useRef<SVGSVGElement>(null);
  const pieceRefs = useRef(new Map<string, SVGGElement>());
  const dragLayerRef = useRef<SVGGElement>(null);
  const dragOriginRef = useRef<DragOrigin | null>(null);
  const dragPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const pendingSnapBackRef = useRef<{ square: string; dx: number; dy: number } | null>(null);
  const prevFenRef = useRef(p.fen);
  const prevOrientationRef = useRef(p.orientation);
  const justDraggedFromRef = useRef<string | null>(null);
  const activeAnimsRef = useRef<ActiveAnim[]>([]);
  const rafRef = useRef<number | null>(null);

  const [selected, setSelected] = useState<string | null>(null);
  const [dragUi, setDragUi] = useState<ActiveDragUi | null>(null);
  const [hoverPlayable, setHoverPlayable] = useState(false);
  const [promo, setPromo] = useState<{ from: string; to: string } | null>(null);
  const pieces = useMemo(() => parseFenPieces(p.fen), [p.fen]);
  const byPiece = useMemo(() => new Map(pieces.map((pc) => [pc.square, pc])), [pieces]);
  const highlightsBySquare = useMemo(
    () => new Map((p.squareHighlights ?? []).map((h) => [h.square, h])),
    [p.squareHighlights],
  );
  const targets = useMemo(() => new Set(selected ? p.legalTargets(selected) : []), [selected, p]);

  const stopAnimations = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    for (const a of activeAnimsRef.current) a.el.removeAttribute('transform');
    activeAnimsRef.current = [];
  };

  const runAnimations = (list: ActiveAnim[]) => {
    if (list.length === 0) return;
    activeAnimsRef.current = list;
    const step = (ts: number) => {
      const remaining: ActiveAnim[] = [];
      for (const a of activeAnimsRef.current) {
        const k = Math.min(1, (ts - a.t0) / a.dur);
        const ease = 1 - Math.pow(1 - k, 3);
        if (k >= 1) {
          a.el.removeAttribute('transform');
        } else {
          a.el.setAttribute('transform', `translate(${a.dx * (1 - ease)} ${a.dy * (1 - ease)})`);
          remaining.push(a);
        }
      }
      activeAnimsRef.current = remaining;
      if (remaining.length > 0) rafRef.current = requestAnimationFrame(step);
      else rafRef.current = null;
    };
    rafRef.current = requestAnimationFrame(step);
  };

  // Annule un glisser en cours si la position ou l'interactivité change (fin de partie, temps écoulé, etc.)
  useEffect(() => {
    if (!p.interactive) {
      dragOriginRef.current = null;
      setDragUi(null);
      setHoverPlayable(false);
    }
  }, [p.interactive, p.fen]);

  useLayoutEffect(() => {
    stopAnimations();

    const prevFen = prevFenRef.current;
    const prevOrient = prevOrientationRef.current;
    prevFenRef.current = p.fen;
    prevOrientationRef.current = p.orientation;

    if (prevOrient !== p.orientation) {
      justDraggedFromRef.current = null;
      return;
    }
    if (prevFen === p.fen) return;

    const skipFrom = justDraggedFromRef.current;
    justDraggedFromRef.current = null;
    if (prefersReducedMotion()) return;

    const specs = computePieceAnimations(prevFen, p.fen, p.lastMove, skipFrom);
    if (specs.length === 0) return;

    const now = performance.now();
    const list: ActiveAnim[] = [];
    for (const s of specs) {
      const el = pieceRefs.current.get(s.to);
      if (!el) continue;
      const fromXY = squareToXY(s.from, p.orientation);
      const toXY = squareToXY(s.to, p.orientation);
      const dx = fromXY.x - toXY.x;
      const dy = fromXY.y - toXY.y;
      if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) continue;
      el.setAttribute('transform', `translate(${dx} ${dy})`);
      list.push({ el, dx, dy, t0: now, dur: MOVE_ANIM_MS });
    }
    runAnimations(list);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    };
  }, [p.fen, p.orientation, p.lastMove]);

  // Animation de retour fluide (snap-back) lorsque la pièce est relâchée sur une case non légale
  useLayoutEffect(() => {
    if (dragUi !== null) return;
    const snap = pendingSnapBackRef.current;
    if (!snap) return;
    pendingSnapBackRef.current = null;
    if (prefersReducedMotion()) return;
    const el = pieceRefs.current.get(snap.square);
    if (!el) return;
    if (Math.abs(snap.dx) < 0.02 && Math.abs(snap.dy) < 0.02) return;
    stopAnimations();
    el.setAttribute('transform', `translate(${snap.dx} ${snap.dy})`);
    runAnimations([{ el, dx: snap.dx, dy: snap.dy, t0: performance.now(), dur: SNAP_BACK_MS }]);
  }, [dragUi]);

  const toBoardXY = (e: { clientX: number; clientY: number }) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r) return { x: -1, y: -1 };
    return { x: ((e.clientX - r.left) / r.width) * 8.8 - 0.4, y: ((e.clientY - r.top) / r.height) * 8.8 - 0.4 };
  };

  const attempt = (from: string, to: string, wasDrag = false) => {
    setSelected(null);
    if (from === to || !p.legalTargets(from).includes(to)) return;
    if (p.needsPromotion(from, to)) setPromo({ from, to });
    else {
      if (wasDrag) justDraggedFromRef.current = from;
      p.onMove({ from, to });
    }
  };

  const canPick = (sq: string | null) => {
    if (!sq) return false;
    const pc = byPiece.get(sq);
    return p.interactive && !!pc && pc.color === p.humanSide;
  };

  const triggerSnapBack = (from: string) => {
    const origXY = squareToXY(from, p.orientation);
    const cur = dragPosRef.current;
    pendingSnapBackRef.current = {
      square: from,
      dx: cur.x - 0.5 - origXY.x,
      dy: cur.y - 0.5 - origXY.y,
    };
  };

  const cancelActiveDrag = () => {
    const origin = dragOriginRef.current;
    if (!origin) return;
    dragOriginRef.current = null;
    if (origin.moved) triggerSnapBack(origin.from);
    setDragUi(null);
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!p.interactive || promo || !isPrimaryPointerEvent(e)) return;
    const { x, y } = toBoardXY(e);
    const sq = xyToSquare(Math.floor(x), Math.floor(y), p.orientation);
    if (!sq) {
      setSelected(null);
      return;
    }
    if (selected && targets.has(sq)) {
      attempt(selected, sq);
      return;
    }
    if (canPick(sq)) {
      setSelected(sq);
      dragOriginRef.current = createDragOrigin(sq, e.pointerId, e.clientX, e.clientY);
      dragPosRef.current = { x, y };
      e.currentTarget.setPointerCapture(e.pointerId);
    } else {
      setSelected(null);
    }
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const { x, y } = toBoardXY(e);
    const sq = xyToSquare(Math.floor(x), Math.floor(y), p.orientation);
    const origin = dragOriginRef.current;

    if (!origin) {
      const playable = canPick(sq);
      if (playable !== hoverPlayable) setHoverPlayable(playable);
      return;
    }

    dragPosRef.current = { x, y };

    if (!origin.moved) {
      if (!hasExceededDragThreshold(origin, e.clientX, e.clientY)) return;
      origin.moved = true;
      setDragUi({ from: origin.from, hoverSquare: sq });
      return;
    }

    // Mise à jour directe du transform SVG pour un suivi 60-120fps sans re-render par pixel
    dragLayerRef.current?.setAttribute('transform', `translate(${x - 0.5} ${y - 0.5})`);
    setDragUi((cur) => (cur && cur.hoverSquare !== sq ? { ...cur, hoverSquare: sq } : cur));
  };

  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const origin = dragOriginRef.current;
    if (!origin) return;
    dragOriginRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const { x, y } = toBoardXY(e);
    dragPosRef.current = { x, y };
    const sq = xyToSquare(Math.floor(x), Math.floor(y), p.orientation);
    const outcome = resolveDropOutcome(origin, sq, p.legalTargets(origin.from));

    if (outcome.kind === 'move') {
      setDragUi(null);
      attempt(outcome.from, outcome.to, true);
    } else if (outcome.kind === 'snap-back') {
      triggerSnapBack(outcome.from);
      setDragUi(null);
    } else {
      setDragUi(null);
    }
  };

  const onPointerLeave = () => {
    if (!dragOriginRef.current && hoverPlayable) setHoverPlayable(false);
  };

  const finishPromotion = (piece: BoardMove['promotion']) => {
    if (promo && piece) p.onMove({ ...promo, promotion: piece });
    setPromo(null);
  };

  const files = p.orientation === 'w' ? 'abcdefgh' : 'hgfedcba';
  const ranks = p.orientation === 'w' ? '87654321' : '12345678';
  const draggedPiece = dragUi ? byPiece.get(dragUi.from) : undefined;
  const cursor = dragUi ? 'grabbing' : hoverPlayable ? 'grab' : p.interactive ? 'pointer' : 'default';

  return (
    <div className="board2d" style={{ background: theme.frameBg }}>
      <svg
        ref={svgRef}
        viewBox="-0.4 -0.4 8.8 8.8"
        className="board2d-svg"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={cancelActiveDrag}
        onLostPointerCapture={cancelActiveDrag}
        onPointerLeave={onPointerLeave}
        role="img"
        aria-label="Échiquier"
        style={{ touchAction: 'none', cursor }}
      >
        <PieceDefs styleId={p.pieceStyleId} />
        {Array.from({ length: 64 }, (_, i) => {
          const x = i % 8, y = Math.floor(i / 8);
          const sq = xyToSquare(x, y, p.orientation) as string;
          const dark = isSquareDark(sq);
          const hl = p.lastMove && (p.lastMove.from === sq || p.lastMove.to === sq);
          const customHl = highlightsBySquare.get(sq);
          const isHoverTarget = dragUi !== null && dragUi.hoverSquare === sq && sq !== dragUi.from;
          const isLegalHover = isHoverTarget && targets.has(sq);
          return (
            <g key={sq}>
              <rect x={x} y={y} width={1} height={1} fill={dark ? theme.darkSquare : theme.lightSquare} />
              {customHl && (
                <>
                  <rect
                    x={x}
                    y={y}
                    width={1}
                    height={1}
                    fill={customHl.color}
                    fillOpacity={customHl.opacity ?? 0.34}
                    style={{ pointerEvents: 'none' }}
                  />
                  {customHl.badge && (
                    <g style={{ pointerEvents: 'none' }}>
                      <rect
                        x={x + 0.62}
                        y={y + 0.04}
                        width={0.34}
                        height={0.22}
                        rx={0.05}
                        fill="rgba(9, 10, 13, 0.82)"
                        stroke={customHl.color}
                        strokeWidth={0.025}
                      />
                      <text
                        x={x + 0.79}
                        y={y + 0.16}
                        fontSize={0.14}
                        fontWeight={700}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill="#f2ede4"
                      >
                        {customHl.badge}
                      </text>
                    </g>
                  )}
                </>
              )}
              {hl && <rect x={x} y={y} width={1} height={1} fill={theme.lastMoveHighlight} />}
              {p.checkSquare === sq && <rect x={x} y={y} width={1} height={1} fill={theme.checkHighlight} />}
              {selected === sq && <rect x={x} y={y} width={1} height={1} fill={theme.lastMoveHighlight} />}
              {isLegalHover && (
                <rect
                  x={x + 0.04}
                  y={y + 0.04}
                  width={0.92}
                  height={0.92}
                  fill="rgba(207, 168, 97, 0.22)"
                  stroke="#e3c07b"
                  strokeWidth={0.075}
                  rx={0.04}
                  style={{ pointerEvents: 'none' }}
                />
              )}
              {isHoverTarget && !isLegalHover && (
                <rect
                  x={x + 0.04}
                  y={y + 0.04}
                  width={0.92}
                  height={0.92}
                  fill="none"
                  stroke="rgba(255, 255, 255, 0.28)"
                  strokeWidth={0.045}
                  rx={0.04}
                  style={{ pointerEvents: 'none' }}
                />
              )}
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
          const isBeingDragged = dragUi !== null && dragUi.from === pc.square;
          const { x, y } = squareToXY(pc.square, p.orientation);
          return (
            <g
              key={`${pc.square}${pc.type}${pc.color}`}
              opacity={isBeingDragged ? 0.28 : 1}
              ref={(el) => {
                if (el) pieceRefs.current.set(pc.square, el);
                else pieceRefs.current.delete(pc.square);
              }}
            >
              <PieceSprite2D type={pc.type} color={pc.color} x={x} y={y} styleId={p.pieceStyleId} modelId={p.pieceModel2dId} />
            </g>
          );
        })}
        {[...targets].map((sq) => {
          const { x, y } = squareToXY(sq, p.orientation);
          const capture = byPiece.has(sq);
          return capture
            ? <circle key={sq} cx={x + 0.5} cy={y + 0.5} r={0.46} fill="none" stroke={theme.legalMoveDot} strokeWidth={0.08} style={{ pointerEvents: 'none' }} />
            : <circle key={sq} cx={x + 0.5} cy={y + 0.5} r={0.16} fill={theme.legalMoveDot} style={{ pointerEvents: 'none' }} />;
        })}
        <BoardArrowsOverlay arrows={p.arrows} orientation={p.orientation} />
        {dragUi && draggedPiece && (
          <g
            ref={dragLayerRef}
            transform={`translate(${dragPosRef.current.x - 0.5} ${dragPosRef.current.y - 0.5})`}
            style={{ pointerEvents: 'none' }}
          >
            <PieceSprite2D
              type={draggedPiece.type}
              color={draggedPiece.color}
              x={0}
              y={0}
              dragging
              styleId={p.pieceStyleId}
              modelId={p.pieceModel2dId}
            />
          </g>
        )}
      </svg>
      {promo && <PromotionModal color={p.humanSide ?? 'w'} pieceStyleId={p.pieceStyleId} pieceModel2dId={p.pieceModel2dId} onPick={finishPromotion} onCancel={() => setPromo(null)} />}
    </div>
  );
}
