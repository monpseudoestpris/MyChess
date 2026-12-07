import { useId, useMemo } from 'react';
import type { PieceColor } from '@rcg/shared';
import { PieceDefs, PieceSprite2D } from '../../themes/pieceSprites2d';
import { computeCapturedPieces, type CapturedGroup, type CapturedPieceType } from './capturedPieces';
import styles from './CapturedPiecesBar.module.css';

interface Props {
  fen: string;
  pieceStyleId?: string;
  pieceModel2dId?: string;
}

const PIECE_NAMES: Record<CapturedPieceType, string> = {
  q: 'Dame',
  r: 'Tour',
  b: 'Fou',
  n: 'Cavalier',
  p: 'Pion',
};

function formatGroupTitle(group: CapturedGroup, capturedColor: PieceColor): string {
  const feminine = group.type === 'q' || group.type === 'r';
  const plural = group.count > 1;
  const name = PIECE_NAMES[group.type] + (plural ? 's' : '');
  const colorWord = capturedColor === 'w'
    ? (feminine ? 'blanche' : 'blanc')
    : (feminine ? 'noire' : 'noir');
  const adj = colorWord + (plural ? 's' : '');
  return plural ? `${group.count} × ${name} ${adj}` : `${name} ${adj}`;
}

function CapturedSide({
  capturerColor,
  groups,
  advantage,
  pieceStyleId,
  pieceModel2dId,
  idPrefix,
  alignRight,
}: {
  capturerColor: PieceColor;
  groups: CapturedGroup[];
  advantage: number;
  pieceStyleId?: string;
  pieceModel2dId?: string;
  idPrefix: string;
  alignRight?: boolean;
}) {
  const capturedColor: PieceColor = capturerColor === 'w' ? 'b' : 'w';
  const sideLabel = capturerColor === 'w' ? 'Prises Blancs' : 'Prises Noirs';

  return (
    <div
      className={`${styles.side} ${alignRight ? styles.sideRight : ''}`}
      aria-label={sideLabel}
    >
      <span className={`dot ${capturerColor}`} aria-hidden />
      <span className={styles.label}>{capturerColor === 'w' ? 'Blancs' : 'Noirs'}</span>
      <div className={styles.pieces}>
        {groups.length === 0 ? (
          <span className={styles.empty}>—</span>
        ) : (
          groups.map((g) => (
            <span
              key={g.type}
              className={styles.group}
              title={formatGroupTitle(g, capturedColor)}
            >
              {Array.from({ length: g.count }, (_, idx) => (
                <svg
                  key={`${g.type}-${idx}`}
                  viewBox="0 0 1 1"
                  className={styles.piece}
                  aria-hidden="true"
                >
                  <PieceSprite2D
                    type={g.type}
                    color={capturedColor}
                    x={0}
                    y={0}
                    styleId={pieceStyleId}
                    modelId={pieceModel2dId}
                    idPrefix={idPrefix}
                  />
                </svg>
              ))}
            </span>
          ))
        )}
      </div>
      {advantage > 0 && (
        <span className={styles.adv} title={`Avantage matériel : +${advantage}`}>
          +{advantage}
        </span>
      )}
    </div>
  );
}

/** Barre affichant les pièces capturées par chaque camp et l'avantage matériel. */
export function CapturedPiecesBar({ fen, pieceStyleId, pieceModel2dId }: Props) {
  const uid = useId().replace(/:/g, '');
  const idPrefix = `cap-${uid}-`;
  const summary = useMemo(() => computeCapturedPieces(fen), [fen]);

  return (
    <section className={styles.bar} aria-label="Pièces prises">
      <svg className={styles.defs} aria-hidden="true">
        <PieceDefs styleId={pieceStyleId} idPrefix={idPrefix} />
      </svg>
      <CapturedSide
        capturerColor="w"
        groups={summary.byWhite}
        advantage={summary.whiteAdvantage}
        pieceStyleId={pieceStyleId}
        pieceModel2dId={pieceModel2dId}
        idPrefix={idPrefix}
      />
      <span className={styles.divider} aria-hidden="true" />
      <CapturedSide
        capturerColor="b"
        groups={summary.byBlack}
        advantage={summary.blackAdvantage}
        pieceStyleId={pieceStyleId}
        pieceModel2dId={pieceModel2dId}
        idPrefix={idPrefix}
        alignRight
      />
    </section>
  );
}
