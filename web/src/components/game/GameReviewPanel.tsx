import { useMemo, useState } from 'react';
import {
  REVIEW_PRESETS,
  type EngineConfig,
  type GameReviewReport,
  type MoveClassification,
  type ReviewedMove,
  type ReviewPresetId,
  type SideReviewSummary,
} from '@rcg/shared';
import { fenAt, pvToSan, type GameState } from '../../domain/chessGame';
import { buildPgnFilename, downloadPgnFile, formatAnnotatedPgn, type PgnMetadata } from '../../domain/pgnExport';
import type { ReviewRunStatus } from '../../state/useGameReview';
import { formatScore } from '../board/EvalBar';
import { Icon } from '../ui/Icon';
import { EvalCurveChart } from './EvalCurveChart';
import styles from './GameReviewPanel.module.css';

interface Props {
  engines: readonly EngineConfig[];
  engineId: string | null;
  onEngineChange: (id: string) => void;
  preset: ReviewPresetId;
  onPresetChange: (p: ReviewPresetId) => void;
  status: ReviewRunStatus;
  progress: { completed: number; total: number };
  error: string | null;
  report: GameReviewReport | null;
  movesByPly: ReadonlyMap<number, ReviewedMove>;
  game: GameState;
  pgnMetadata: PgnMetadata;
  whiteName: string;
  blackName: string;
  onStart: () => void;
  onStop: () => void;
  onGotoPly: (ply: number) => void;
  onOpenEngines: () => void;
}

const LABELS: Record<MoveClassification, string> = {
  book: 'Théorie',
  great: 'Coup clé !',
  best: 'Meilleur coup',
  excellent: 'Excellent',
  good: 'Bon coup',
  inaccuracy: 'Imprécision ?!',
  mistake: 'Erreur ?',
  blunder: 'Gaffe ??',
};

const PRESET_ORDER: ReviewPresetId[] = ['fast', 'balanced', 'deep'];

function isErrorMove(m: ReviewedMove): boolean {
  return m.classification === 'inaccuracy' || m.classification === 'mistake' || m.classification === 'blunder';
}

function badgeClass(c: MoveClassification): string {
  if (c === 'great') return styles.badgeGreat ?? '';
  if (c === 'inaccuracy') return styles.badgeInaccuracy ?? '';
  if (c === 'mistake') return styles.badgeMistake ?? '';
  if (c === 'blunder') return styles.badgeBlunder ?? '';
  return styles.badgeGood ?? '';
}

function renderSideSummary(label: string, side: 'w' | 'b', summary: SideReviewSummary) {
  const bestCount = summary.counts.best + summary.counts.excellent + summary.counts.good;
  return (
    <div className={styles.sideBox}>
      <div className={styles.sideHead}>
        <span className="truncate">{label}</span>
        <span className={`${styles.sideDot} ${side === 'w' ? styles.dotW : styles.dotB}`} />
      </div>
      <div className="row between" style={{ alignItems: 'baseline' }}>
        <span className={styles.accuracy}>{summary.accuracy.toFixed(1)}%</span>
        <span className={styles.acpl}>ACPL {summary.acpl}</span>
      </div>
      <div className={styles.countsGrid}>
        <span className={styles.countItem}><span>Coups clés</span><span className={`${styles.countVal} ${styles.cGreat}`}>{summary.counts.great}</span></span>
        <span className={styles.countItem}><span>Solides</span><span className={styles.countVal}>{bestCount}</span></span>
        <span className={styles.countItem}><span>Impréc.</span><span className={`${styles.countVal} ${styles.cWarn}`}>{summary.counts.inaccuracy}</span></span>
        <span className={styles.countItem}><span>Erreurs</span><span className={`${styles.countVal} ${styles.cMistake}`}>{summary.counts.mistake}</span></span>
        <span className={styles.countItem}><span>Gaffes</span><span className={`${styles.countVal} ${styles.cErr}`}>{summary.counts.blunder}</span></span>
        <span className={styles.countItem}><span>Théorie</span><span className={styles.countVal}>{summary.counts.book}</span></span>
      </div>
    </div>
  );
}

export function GameReviewPanel(p: Props) {
  const [errorFilter, setErrorFilter] = useState<'all' | 'w' | 'b'>('all');

  const errorPlies = useMemo(() => {
    if (!p.report) return [];
    return p.report.moves
      .filter((m) => isErrorMove(m) && (errorFilter === 'all' || m.side === errorFilter))
      .map((m) => m.ply);
  }, [p.report, errorFilter]);

  const prevErrorPly = useMemo(() => {
    for (let i = errorPlies.length - 1; i >= 0; i--) {
      if (errorPlies[i]! < p.game.ply) return errorPlies[i]!;
    }
    return null;
  }, [errorPlies, p.game.ply]);

  const nextErrorPly = useMemo(() => {
    for (let i = 0; i < errorPlies.length; i++) {
      if (errorPlies[i]! > p.game.ply) return errorPlies[i]!;
    }
    return null;
  }, [errorPlies, p.game.ply]);

  const currentMove = p.game.ply > 0 ? p.movesByPly.get(p.game.ply) ?? null : null;
  const bestLineSan = useMemo(() => {
    if (!currentMove?.bestPvUci || currentMove.bestPvUci.length === 0) return [];
    return pvToSan(fenAt(p.game, currentMove.ply - 1), currentMove.bestPvUci, 6);
  }, [currentMove, p.game]);

  const refutationSan = useMemo(() => {
    if (!currentMove?.refutationPvUci || currentMove.refutationPvUci.length === 0) return [];
    return pvToSan(fenAt(p.game, currentMove.ply), currentMove.refutationPvUci, 5);
  }, [currentMove, p.game]);

  const pct = p.progress.total > 0 ? Math.min(100, Math.round((p.progress.completed / p.progress.total) * 100)) : 0;
  const isRunning = p.status === 'running';

  const downloadRawPgn = () => {
    const text = formatAnnotatedPgn(p.game, p.pgnMetadata);
    downloadPgnFile(text, buildPgnFilename(p.pgnMetadata));
  };

  const downloadAnnotatedPgn = () => {
    const text = formatAnnotatedPgn(p.game, p.pgnMetadata, p.report);
    const base = buildPgnFilename(p.pgnMetadata).replace(/\.pgn$/, '');
    downloadPgnFile(text, `${base}_analyse.pgn`);
  };

  return (
    <section className={`panel ${styles.wrap}`} aria-label="Bilan Stockfish">
      <div className={styles.headRow}>
        <h2>Bilan Stockfish</h2>
        {p.report && (
          <span className="chip small mono">{p.report.engineName}</span>
        )}
      </div>

      {p.engines.length === 0 ? (
        <div className={styles.empty}>
          <p style={{ margin: '0 0 10px' }}>Aucun moteur UCI configuré pour analyser la partie.</p>
          <button type="button" className="primary" onClick={p.onOpenEngines}>
            <Icon name="engine" size={14} /> Configurer Stockfish
          </button>
        </div>
      ) : p.game.moves.length === 0 ? (
        <div className={styles.empty}>
          Jouez ou chargez une partie (ou ouvrez un PGN) pour lancer l'analyse Stockfish coup par coup.
        </div>
      ) : (
        <>
          <div className={styles.controls}>
            <div className={styles.controlRow}>
              <select
                value={p.engineId ?? ''}
                disabled={isRunning}
                aria-label="Moteur d'analyse"
                onChange={(e) => p.onEngineChange(e.target.value)}
              >
                {p.engines.map((eng) => (
                  <option key={eng.id} value={eng.id}>{eng.name}</option>
                ))}
              </select>
              {isRunning ? (
                <button type="button" onClick={p.onStop}>
                  <Icon name="stop" size={14} /> Arrêter
                </button>
              ) : (
                <button type="button" className="primary" disabled={!p.engineId} onClick={p.onStart}>
                  <Icon name="sparkles" size={14} /> {p.report ? 'Relancer' : 'Analyser'}
                </button>
              )}
            </div>

            <div className={styles.presets} role="radiogroup" aria-label="Profondeur d'analyse">
              {PRESET_ORDER.map((id) => {
                const spec = REVIEW_PRESETS[id];
                const active = p.preset === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={isRunning}
                    className={`${styles.presetBtn} ${active ? styles.presetOn : ''}`}
                    onClick={() => p.onPresetChange(id)}
                    title={`Profondeur ${spec.depth}, MultiPV ${spec.multipv}`}
                  >
                    {spec.label}
                  </button>
                );
              })}
            </div>
          </div>

          {isRunning && (
            <div className={styles.progressWrap} role="status" aria-live="polite">
              <div className="row between small muted tabular">
                <span>Analyse en cours…</span>
                <span>{p.progress.completed} / {p.progress.total} positions ({pct}%)</span>
              </div>
              <div className={styles.progressTrack}>
                <div className={styles.progressFill} style={{ width: `${pct}%` }} />
              </div>
            </div>
          )}

          {p.error && (
            <div className="banner err" role="alert">
              <span>{p.error}</span>
            </div>
          )}

          {p.status === 'cancelled' && p.report && (
            <p className="muted small" style={{ margin: 0 }}>
              Analyse interrompue à {p.progress.completed}/{p.progress.total} positions (bilan partiel affiché).
            </p>
          )}

          {p.report && (
            <>
              <div className={styles.summaryGrid}>
                {renderSideSummary(p.whiteName, 'w', p.report.white)}
                {renderSideSummary(p.blackName, 'b', p.report.black)}
              </div>

              <EvalCurveChart report={p.report} currentPly={p.game.ply} onSelectPly={p.onGotoPly} />

              <div className={styles.navBar}>
                <div className={styles.sideFilter} role="group" aria-label="Filtrer les erreurs par camp">
                  {([['all', 'Tous'], ['w', 'Blancs'], ['b', 'Noirs']] as const).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      className={errorFilter === val ? styles.sideFilterOn : ''}
                      onClick={() => setErrorFilter(val)}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <div className="row" style={{ gap: 6 }}>
                  <button
                    type="button"
                    className="btn-compact"
                    disabled={prevErrorPly === null}
                    onClick={() => prevErrorPly !== null && p.onGotoPly(prevErrorPly)}
                    title="Aller à l'erreur précédente"
                  >
                    <Icon name="prev" size={13} /> Préc.
                  </button>
                  <button
                    type="button"
                    className="btn-compact"
                    disabled={nextErrorPly === null}
                    onClick={() => nextErrorPly !== null && p.onGotoPly(nextErrorPly)}
                    title="Aller à l'erreur suivante"
                  >
                    Suiv. <Icon name="next" size={13} />
                  </button>
                </div>
              </div>

              {currentMove ? (
                <div className={styles.moveBox}>
                  <div className={styles.moveHead}>
                    <span className={styles.moveTitle}>
                      {currentMove.moveNumber}{currentMove.side === 'w' ? '.' : '...'} {currentMove.san}{currentMove.nag}
                    </span>
                    <span className={`${styles.badge} ${badgeClass(currentMove.classification)}`}>
                      {LABELS[currentMove.classification]}
                    </span>
                  </div>

                  <div className={styles.evalLine}>
                    <span>
                      Éval :{' '}
                      <strong className="mono">{formatScore(currentMove.evalBefore, currentMove.evalBeforeTurn)}</strong>
                      {' → '}
                      <strong className="mono">{formatScore(currentMove.evalAfter, currentMove.evalAfterTurn)}</strong>
                    </span>
                    {currentMove.cpLoss > 0 && (
                      <span className="mono muted">−{(currentMove.cpLoss / 100).toFixed(2)} pions</span>
                    )}
                  </div>

                  {currentMove.bestMoveUci && currentMove.bestMoveUci !== currentMove.uci && bestLineSan.length > 0 && (
                    <div className={styles.pvBox}>
                      <div className="row between" style={{ gap: 6 }}>
                        <span>
                          Meilleur : <strong className="mono" style={{ color: 'var(--ok)' }}>{currentMove.bestMoveSan ?? bestLineSan[0]}</strong>
                        </span>
                        <button
                          type="button"
                          className="btn-compact"
                          onClick={() => p.onGotoPly(currentMove.ply - 1)}
                          title="Afficher la position avant le coup et la flèche du meilleur coup"
                        >
                          <Icon name="eye" size={13} /> Voir avant le coup
                        </button>
                      </div>
                      <span className={styles.pvText}>{bestLineSan.join(' ')}</span>
                    </div>
                  )}

                  {isErrorMove(currentMove) && refutationSan.length > 0 && (
                    <div className={styles.pvBox}>
                      <span className="muted">Réfutation adverse :</span>
                      <span className={styles.pvText}>{refutationSan.join(' ')}</span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="muted small">
                  Position initiale ({p.game.moves.length} demi-coups). Cliquez sur la courbe ou un coup pour inspecter l'évaluation.
                </div>
              )}
            </>
          )}

          <div className={styles.footerActions}>
            <button type="button" onClick={downloadRawPgn}>
              <Icon name="download" size={14} /> Sauver PGN
            </button>
            {p.report && p.report.moves.length > 0 && (
              <button type="button" onClick={downloadAnnotatedPgn}>
                <Icon name="pgn" size={14} /> PGN annoté Stockfish
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
