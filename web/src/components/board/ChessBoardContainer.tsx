import { useEffect, useRef, useState } from 'react';
import { countFenPieces, isSoundMuted, playMoveSound, setSoundMuted } from './moveSound';
import { DEFAULT_PIECE_STYLE_ID } from '../../themes/pieceStyles';
import { DEFAULT_PIECE_MODEL_2D_ID } from '../../themes/pieceModels2d';
import { DEFAULT_PIECE_MODEL_ID } from '../../themes/pieceModelRegistry';
import { ChessBoard2D } from '../board2d/ChessBoard2D';
import { ChessBoard3D, type Board3DHandle } from '../board3d/ChessBoard3D';
import { CapturedPiecesBar } from './CapturedPiecesBar';
import { BoardAppearancePopover } from './BoardAppearancePopover';
import type { BoardViewProps } from './boardTypes';
import { Icon } from '../ui/Icon';

export type ViewMode = '2d' | '3d';

interface Props extends Omit<BoardViewProps, 'themeId' | 'pieceStyleId' | 'pieceModel2dId' | 'pieceModelId'> {
  mode: ViewMode;
  onModeChange: (m: ViewMode) => void;
  themeId: string;
  onThemeChange: (id: string) => void;
  pieceStyleId?: string;
  onPieceStyleChange: (id: string) => void;
  pieceModel2dId?: string;
  onPieceModel2dChange?: (id: string) => void;
  pieceModelId?: string;
  onPieceModelChange?: (id: string) => void;
  arrowsEnabled?: boolean;
  onToggleArrows?: () => void;
  scanActive?: boolean;
  onToggleScan?: () => void;
  onFlip: () => void;
}

export function ChessBoardContainer({
  mode, onModeChange, themeId, onThemeChange,
  pieceStyleId = DEFAULT_PIECE_STYLE_ID, onPieceStyleChange,
  pieceModel2dId = DEFAULT_PIECE_MODEL_2D_ID, onPieceModel2dChange,
  pieceModelId = DEFAULT_PIECE_MODEL_ID, onPieceModelChange,
  arrowsEnabled, onToggleArrows, scanActive, onToggleScan, onFlip, ...view
}: Props) {
  const handle = useRef<Board3DHandle | null>(null);
  const [, force] = useState(0);
  const [muted, setMuted] = useState(isSoundMuted);
  const prev = useRef({ fen: view.fen, move: view.lastMove });
  useEffect(() => {
    const before = prev.current;
    prev.current = { fen: view.fen, move: view.lastMove };
    const m = view.lastMove;
    // son uniquement quand un nouveau coup apparaît (pas au chargement ni à l'annulation)
    if (!m || (before.move && before.move.from === m.from && before.move.to === m.to && before.fen === view.fen)) return;
    if (before.fen === view.fen) return;
    if (view.checkSquare) playMoveSound('check');
    else playMoveSound(countFenPieces(view.fen) < countFenPieces(before.fen) ? 'capture' : 'move');
  }, [view.fen, view.lastMove, view.checkSquare]);
  const toggleMute = () => { setSoundMuted(!muted); setMuted(!muted); };
  const boardProps = { ...view, themeId, pieceStyleId, pieceModel2dId, pieceModelId };
  return (
    <div className="board-container">
      <div className="board-toolbar" role="toolbar" aria-label="Options du plateau">
        <div className="board-toolbar-group">
          <div className="seg" role="group" aria-label="Mode d'affichage">
            <button type="button" className={mode === '2d' ? 'on' : ''} aria-pressed={mode === '2d'} onClick={() => onModeChange('2d')}>
              <Icon name="board" size={15} /> 2D
            </button>
            <button type="button" className={mode === '3d' ? 'on' : ''} aria-pressed={mode === '3d'} onClick={() => { onModeChange('3d'); force((n) => n + 1); }}>
              <Icon name="cube" size={15} /> 3D
            </button>
          </div>
          <BoardAppearancePopover
            mode={mode}
            themeId={themeId}
            onThemeChange={onThemeChange}
            pieceStyleId={pieceStyleId}
            onPieceStyleChange={onPieceStyleChange}
            pieceModel2dId={pieceModel2dId}
            onPieceModel2dChange={onPieceModel2dChange}
            pieceModelId={pieceModelId}
            onPieceModelChange={onPieceModelChange}
          />
          {mode === '3d' && (
            <div className="seg" role="group" aria-label="Vues caméra">
              {(['white', 'black', 'iso', 'top'] as const).map((p) => (
                <button key={p} type="button" onClick={() => handle.current?.setPreset(p)}>
                  {{ white: 'Blancs', black: 'Noirs', iso: 'Iso', top: 'Dessus' }[p]}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="board-toolbar-group">
          {onToggleScan && (
            <button
              type="button"
              className={scanActive ? 'on' : ''}
              onClick={onToggleScan}
              aria-pressed={Boolean(scanActive)}
              title="Surligner les pièces non défendues et en prise (maintenir Alt ou cliquer)"
            >
              <Icon name="eye" size={15} />
              {scanActive ? 'Scan ON' : 'Scan (Alt)'}
            </button>
          )}
          {onToggleArrows && (
            <button
              type="button"
              className={arrowsEnabled ? 'on' : ''}
              onClick={onToggleArrows}
              aria-pressed={Boolean(arrowsEnabled)}
              title={arrowsEnabled ? 'Masquer les flèches sur l’échiquier' : 'Afficher les flèches sur l’échiquier'}
            >
              <Icon name="arrows" size={15} />
              {arrowsEnabled ? 'Flèches ON' : 'Flèches OFF'}
            </button>
          )}
          <button
            type="button"
            onClick={toggleMute}
            aria-pressed={!muted}
            title={muted ? 'Activer le son des coups' : 'Couper le son des coups'}
          >
            <Icon name={muted ? 'mute' : 'volume'} size={15} />
            {muted ? 'Muet' : 'Son'}
          </button>
          <button type="button" onClick={onFlip} title="Retourner le plateau (F)">
            <Icon name="flip" size={15} /> Retourner
          </button>
        </div>
      </div>
      <div className="board-stage">
        {mode === '2d'
          ? <ChessBoard2D {...boardProps} />
          : <ChessBoard3D {...boardProps} onReady={(h) => { handle.current = h; }} />}
      </div>
      <CapturedPiecesBar fen={view.fen} pieceStyleId={pieceStyleId} pieceModel2dId={pieceModel2dId} />
    </div>
  );
}
