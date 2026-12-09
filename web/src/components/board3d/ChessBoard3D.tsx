import { useEffect, useRef, useState } from 'react';
import { getBoardTheme } from '../../themes/boardThemes';
import { getPieceStyle } from '../../themes/pieceStyles';
import { DEFAULT_PIECE_MODEL_ID } from '../../themes/pieceModelRegistry';
import type { BoardViewProps } from '../board/boardTypes';
import { PromotionModal } from '../board2d/PromotionModal';
import { ChessScene3D, type CameraPreset } from './ChessScene3D';

export interface Board3DHandle { setPreset: (p: CameraPreset) => void }

interface Props extends BoardViewProps { onReady?: (h: Board3DHandle) => void }

export function ChessBoard3D(props: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<ChessScene3D | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const [promo, setPromo] = useState<{ from: string; to: string } | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const scene = new ChessScene3D(host, {
      onMove: (m) => propsRef.current.onMove(m),
      legalTargets: (f) => propsRef.current.legalTargets(f),
      needsPromotion: (f, t) => propsRef.current.needsPromotion(f, t),
      getHumanSide: () => propsRef.current.humanSide,
      isInteractive: () => propsRef.current.interactive,
      requestPromotion: (from, to) => setPromo({ from, to }),
    });
    sceneRef.current = scene;
    scene.setTheme(getBoardTheme(propsRef.current.themeId));
    scene.setPieceStyle(getPieceStyle(propsRef.current.pieceStyleId));
    void scene.setPieceModel(propsRef.current.pieceModelId ?? DEFAULT_PIECE_MODEL_ID);
    scene.setPosition(propsRef.current.fen, propsRef.current.lastMove);
    scene.setCameraPreset(propsRef.current.orientation === 'w' ? 'white' : 'black');
    propsRef.current.onReady?.({ setPreset: (p) => scene.setCameraPreset(p) });
    return () => { scene.dispose(); sceneRef.current = null; };
  }, []);

  useEffect(() => { sceneRef.current?.setTheme(getBoardTheme(props.themeId)); }, [props.themeId]);
  useEffect(() => { sceneRef.current?.setPieceStyle(getPieceStyle(props.pieceStyleId)); }, [props.pieceStyleId]);
  useEffect(() => { void sceneRef.current?.setPieceModel(props.pieceModelId ?? DEFAULT_PIECE_MODEL_ID); }, [props.pieceModelId]);
  useEffect(() => { sceneRef.current?.setPosition(props.fen, props.lastMove); }, [props.fen, props.lastMove]);
  useEffect(() => {
    sceneRef.current?.setHighlights(props.checkSquare, props.arrows, props.squareHighlights);
  }, [props.checkSquare, props.arrows, props.squareHighlights]);
  useEffect(() => { sceneRef.current?.setCameraPreset(props.orientation === 'w' ? 'white' : 'black'); }, [props.orientation]);

  return (
    <div className="board3d" ref={hostRef}>
      {promo && (
        <PromotionModal
          color={props.humanSide ?? 'w'}
          pieceStyleId={props.pieceStyleId}
          pieceModel2dId={props.pieceModel2dId}
          onCancel={() => setPromo(null)}
          onPick={(p) => { props.onMove({ ...promo, promotion: p }); setPromo(null); }}
        />
      )}
    </div>
  );
}
