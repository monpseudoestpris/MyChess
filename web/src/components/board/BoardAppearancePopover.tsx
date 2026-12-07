import { useEffect, useRef, useState } from 'react';
import { listBoardThemes } from '../../themes/boardThemes';
import { listPieceStyles } from '../../themes/pieceStyles';
import { listPieceModels2d } from '../../themes/pieceModels2d';
import { listPieceModels } from '../../themes/pieceModelRegistry';
import { Icon } from '../ui/Icon';
import styles from './BoardAppearancePopover.module.css';

interface Props {
  mode: '2d' | '3d';
  themeId: string;
  onThemeChange: (id: string) => void;
  pieceStyleId: string;
  onPieceStyleChange: (id: string) => void;
  pieceModel2dId?: string;
  onPieceModel2dChange?: (id: string) => void;
  pieceModelId?: string;
  onPieceModelChange?: (id: string) => void;
}

export function BoardAppearancePopover({
  mode,
  themeId,
  onThemeChange,
  pieceStyleId,
  onPieceStyleChange,
  pieceModel2dId,
  onPieceModel2dChange,
  pieceModelId,
  onPieceModelChange,
}: Props) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const themes = listBoardThemes();
  const pieceStyles = listPieceStyles();
  const models2d = listPieceModels2d();
  const models3d = listPieceModels();

  return (
    <div className={styles.wrap} ref={wrapRef}>
      <button
        type="button"
        className={open ? 'on' : ''}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Icon name="palette" size={15} />
        Apparence
      </button>

      {open && (
        <div className={styles.popover} role="dialog" aria-label="Apparence du plateau et des pièces">
          <div className={styles.section}>
            <div className={styles.sectionTitle}>Échiquier ({themes.length})</div>
            <div className={styles.swatches}>
              {themes.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`${styles.swatchBtn} ${t.id === themeId ? styles.swatchBtnActive : ''}`}
                  onClick={() => onThemeChange(t.id)}
                  title={t.description}
                >
                  <span className={styles.swatchSquares} aria-hidden="true">
                    <span style={{ background: t.palette2d.lightSquare }} />
                    <span style={{ background: t.palette2d.darkSquare }} />
                    <span style={{ background: t.palette2d.darkSquare }} />
                    <span style={{ background: t.palette2d.lightSquare }} />
                  </span>
                  <span className={styles.labelText}>{t.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div className={styles.section}>
            <div className={styles.sectionTitle}>Couleurs des pièces ({pieceStyles.length})</div>
            <div className={styles.swatches}>
              {pieceStyles.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`${styles.swatchBtn} ${s.id === pieceStyleId ? styles.swatchBtnActive : ''}`}
                  onClick={() => onPieceStyleChange(s.id)}
                  title={s.description}
                >
                  <span className={styles.pieceDots} aria-hidden="true">
                    <span className={styles.pieceDot} style={{ background: s.palette2d.whiteGradient[1] }} />
                    <span className={styles.pieceDot} style={{ background: s.palette2d.blackGradient[1] }} />
                  </span>
                  <span className={styles.labelText}>{s.name}</span>
                </button>
              ))}
            </div>
          </div>

          {mode === '2d' && onPieceModel2dChange && (
            <div className={styles.section}>
              <div className={styles.sectionTitle}>Modèle de pièces 2D ({models2d.length})</div>
              <div className={styles.swatches}>
                {models2d.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`${styles.swatchBtn} ${m.id === pieceModel2dId ? styles.swatchBtnActive : ''}`}
                    onClick={() => onPieceModel2dChange(m.id)}
                    title={m.description}
                  >
                    <span className={styles.labelText}>{m.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {mode === '3d' && onPieceModelChange && (
            <div className={styles.section}>
              <div className={styles.sectionTitle}>Modèle de pièces 3D ({models3d.length})</div>
              <div className={styles.swatches}>
                {models3d.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`${styles.swatchBtn} ${m.id === pieceModelId ? styles.swatchBtnActive : ''}`}
                    onClick={() => onPieceModelChange(m.id)}
                    title={m.description}
                  >
                    <span className={styles.labelText}>{m.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
