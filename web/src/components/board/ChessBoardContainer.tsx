import { useRef, useState } from 'react';
import { listBoardThemes } from '../../themes/boardThemes';
import { DEFAULT_PIECE_STYLE_ID, listPieceStyles } from '../../themes/pieceStyles';
import { DEFAULT_PIECE_MODEL_2D_ID, listPieceModels2d } from '../../themes/pieceModels2d';
import { DEFAULT_PIECE_MODEL_ID, listPieceModels } from '../../themes/pieceModelRegistry';
import { ChessBoard2D } from '../board2d/ChessBoard2D';
import { ChessBoard3D, type Board3DHandle } from '../board3d/ChessBoard3D';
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
  onFlip: () => void;
}

export function ChessBoardContainer({
  mode, onModeChange, themeId, onThemeChange,
  pieceStyleId = DEFAULT_PIECE_STYLE_ID, onPieceStyleChange,
  pieceModel2dId = DEFAULT_PIECE_MODEL_2D_ID, onPieceModel2dChange,
  pieceModelId = DEFAULT_PIECE_MODEL_ID, onPieceModelChange, onFlip, ...view
}: Props) {
  const handle = useRef<Board3DHandle | null>(null);
  const [, force] = useState(0);
  const boardProps = { ...view, themeId, pieceStyleId, pieceModel2dId, pieceModelId };
  return (
    <div className="board-container">
      <div className="board-toolbar" role="toolbar" aria-label="Options du plateau">
        <div className="seg" role="group" aria-label="Mode d'affichage">
          <button className={mode === '2d' ? 'on' : ''} aria-pressed={mode === '2d'} onClick={() => onModeChange('2d')}><Icon name="board" size={15} /> 2D</button>
          <button className={mode === '3d' ? 'on' : ''} aria-pressed={mode === '3d'} onClick={() => { onModeChange('3d'); force((n) => n + 1); }}><Icon name="cube" size={15} /> 3D</button>
        </div>
        <label className="field-inline">
          <span>Plateau</span>
          <select value={themeId} onChange={(e) => onThemeChange(e.target.value)}>
            {listBoardThemes().map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <label className="field-inline">
          <span>Pièces</span>
          <select value={pieceStyleId} onChange={(e) => onPieceStyleChange(e.target.value)}>
            {listPieceStyles().map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        {mode === '2d' && onPieceModel2dChange && (
          <label className="field-inline">
            <span>Modèle 2D</span>
            <select value={pieceModel2dId} onChange={(e) => onPieceModel2dChange(e.target.value)}>
              {listPieceModels2d().map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </label>
        )}
        {mode === '3d' && onPieceModelChange && (
          <label className="field-inline">
            <span>Modèle 3D</span>
            <select value={pieceModelId} onChange={(e) => onPieceModelChange(e.target.value)}>
              {listPieceModels().map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </label>
        )}
        <button onClick={onFlip} title="Retourner le plateau (F)"><Icon name="flip" size={16} /> Retourner</button>
        {mode === '3d' && (
          <div className="seg" role="group" aria-label="Vues caméra">
            {(['white', 'black', 'iso', 'top'] as const).map((p) => (
              <button key={p} onClick={() => handle.current?.setPreset(p)}>{{ white: 'Blancs', black: 'Noirs', iso: 'Iso', top: 'Dessus' }[p]}</button>
            ))}
          </div>
        )}
      </div>
      <div className="board-stage">
        {mode === '2d'
          ? <ChessBoard2D {...boardProps} />
          : <ChessBoard3D {...boardProps} onReady={(h) => { handle.current = h; }} />}
      </div>
    </div>
  );
}
