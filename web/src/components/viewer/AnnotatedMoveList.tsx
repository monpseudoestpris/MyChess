import { useEffect, useRef, type ReactNode } from 'react';
import { formatNag } from '@rcg/shared';
import type { GameTree } from '../../domain/gameTree';
import { Icon } from '../ui/Icon';

interface Props {
  tree: GameTree;
  currentNodeId: string;
  autoPlay: boolean;
  autoPlayMs: number;
  /** Anti-spoiler : masque les coups de la ligne principale au-delà de ce ply (mode Deviner les coups). */
  maxVisibleMainlinePly?: number;
  hideVariations?: boolean;
  onSelectNode: (nodeId: string) => void;
  onFirst: () => void;
  onPrev: () => void;
  onNext: () => void;
  onLast: () => void;
  onToggleAutoPlay: () => void;
  onAutoPlayMsChange: (ms: number) => void;
}

export function AnnotatedMoveList({
  tree,
  currentNodeId,
  autoPlay,
  autoPlayMs,
  maxVisibleMainlinePly,
  hideVariations = false,
  onSelectNode,
  onFirst,
  onPrev,
  onNext,
  onLast,
  onToggleAutoPlay,
  onAutoPlayMsChange,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    containerRef.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [currentNodeId]);

  const renderLine = (firstChildId: string | undefined, forceNum: boolean, depth: number): ReactNode[] => {
    const out: ReactNode[] = [];
    let curId = firstChildId;
    let needNum = forceNum;

    while (curId) {
      const node = tree.nodes[curId];
      if (!node) break;
      if (depth === 0 && maxVisibleMainlinePly !== undefined && node.ply > maxVisibleMainlinePly) {
        out.push(
          <span key="spoiler-mask" className="muted small" style={{ marginLeft: 4 }}>
            (coups suivants masqués…)
          </span>,
        );
        break;
      }

      const parent = node.parentId ? tree.nodes[node.parentId] : undefined;
      const numLabel = node.color === 'w'
        ? `${node.moveNumber}.`
        : needNum
          ? `${node.moveNumber}…`
          : null;
      needNum = false;

      const isCurrent = node.id === currentNodeId;
      const nagText = node.nags.map(formatNag).join('');

      out.push(
        <span key={node.id} className="viewer-move-unit">
          {numLabel && <span className="num mono">{numLabel}</span>}
          <button
            type="button"
            className={`mv mono ${isCurrent ? 'on' : ''}`}
            aria-current={isCurrent ? 'true' : undefined}
            onClick={() => onSelectNode(node.id)}
          >
            {node.san}
            {nagText && <span className="nag-inline">{nagText}</span>}
          </button>
          {node.comment && !hideVariations && (
            <span className="viewer-comment">{node.comment}</span>
          )}
        </span>,
      );

      // Sous-variantes (RAV) branchant au même point que `node`
      if (!hideVariations && parent && parent.children[0] === node.id && parent.children.length > 1) {
        for (let i = 1; i < parent.children.length; i++) {
          const ravId = parent.children[i]!;
          out.push(
            <div key={`rav-${ravId}`} className="viewer-rav" style={{ marginLeft: Math.min(depth + 1, 4) * 10 }}>
              <span className="muted">(</span>
              {renderLine(ravId, true, depth + 1)}
              <span className="muted">)</span>
            </div>,
          );
        }
        needNum = true;
      }

      curId = node.children[0];
    }

    return out;
  };

  const rootComment = tree.nodes.root?.comment;
  const hiddenMode = maxVisibleMainlinePly !== undefined;

  return (
    <section className="panel viewer-moves-panel" aria-label="Feuille de coups annotée">
      <div className="row spread">
        <h2>Feuille de coups</h2>
        <span className="muted small mono">{tree.mainline.length} ½-coups</span>
      </div>

      <div ref={containerRef} className="viewer-moves-flow">
        {rootComment && !hideVariations && <p className="viewer-comment-block">{rootComment}</p>}
        {tree.mainline.length === 0 ? (
          <p className="muted small">Aucun coup dans cette partie.</p>
        ) : (
          renderLine(tree.nodes.root?.children[0], true, 0)
        )}
        {!hiddenMode && tree.result !== '*' && (
          <span className="viewer-result-inline mono">{tree.result}</span>
        )}
      </div>

      {!hiddenMode && (
        <div className="row nav" style={{ gap: 4, flexWrap: 'wrap' }}>
          <button type="button" onClick={onFirst} aria-label="Début"><Icon name="first" size={16} /></button>
          <button type="button" onClick={onPrev} aria-label="Précédent"><Icon name="prev" size={16} /></button>
          <button
            type="button"
            className={autoPlay ? 'primary' : ''}
            onClick={onToggleAutoPlay}
            aria-label={autoPlay ? 'Pause' : 'Lecture automatique'}
            title={autoPlay ? 'Pause' : 'Lecture automatique'}
          >
            <Icon name={autoPlay ? 'pause' : 'play'} size={16} />
          </button>
          <button type="button" onClick={onNext} aria-label="Suivant"><Icon name="next" size={16} /></button>
          <button type="button" onClick={onLast} aria-label="Fin"><Icon name="last" size={16} /></button>
          <select
            className="small"
            aria-label="Vitesse de lecture"
            value={autoPlayMs}
            onChange={(e) => onAutoPlayMsChange(Number(e.target.value))}
            style={{ width: 'auto', minWidth: 68 }}
          >
            <option value={600}>0,6 s</option>
            <option value={1200}>1,2 s</option>
            <option value={2200}>2,2 s</option>
          </select>
        </div>
      )}
    </section>
  );
}
