import { useEffect, useMemo, useState } from 'react';
import {
  MAX_REVIEW_MULTIPV,
  MAX_REVIEW_TIME_MS,
  MIN_REVIEW_MULTIPV,
  MIN_REVIEW_TIME_MS,
  REVIEW_TIME_PRESETS,
  type AiCoachRequest,
  type AiCoachResponse,
  type EngineConfig,
  type GameReviewReport,
  type MoveClassification,
  type ReviewedMove,
  type SideReviewSummary,
} from '@rcg/shared';
import { fenAt, type GameState } from '../../domain/chessGame';
import { buildPgnFilename, downloadPgnFile, formatAnnotatedPgn, type PgnMetadata } from '../../domain/pgnExport';
import { analyzePositionDangers, type SideDanger } from '../../domain/tacticalThreats';
import type { ReviewRunStatus } from '../../state/useGameReview';
import type { AiSpeakingState } from '../../state/useAiCoach';
import type { PvPreviewRequest, PvPreviewState } from '../../state/usePvPreview';
import { formatScore } from '../board/EvalBar';
import { Icon } from '../ui/Icon';
import { EvalCurveChart } from './EvalCurveChart';
import { PvLinePlayer } from './PvLinePlayer';
import { AiTutorCard } from '../ai/AiTutorCard';
import styles from './GameReviewPanel.module.css';

interface Props {
  engines: readonly EngineConfig[];
  engineId: string | null;
  onEngineChange: (id: string) => void;
  timePerPlyMs: number;
  onTimePerPlyChange: (ms: number) => void;
  multipv: number;
  onMultipvChange: (n: number) => void;
  status: ReviewRunStatus;
  progress: { completed: number; total: number };
  error: string | null;
  report: GameReviewReport | null;
  movesByPly: ReadonlyMap<number, ReviewedMove>;
  game: GameState;
  pgnMetadata: PgnMetadata;
  whiteName: string;
  blackName: string;
  activePreview: PvPreviewState | null;
  onOpenPreview: (req: PvPreviewRequest) => void;
  onGotoPreviewStep: (stepIndex: number) => void;
  onTogglePreviewAutoPlay: () => void;
  onClosePreview: () => void;
  onStart: () => void;
  onStop: () => void;
  onGotoPly: (ply: number) => void;
  onOpenEngines: () => void;
  srsCandidateCount?: number;
  srsNotice?: string | null;
  onImportToSrs?: () => void;
  onOpenSrsHub?: () => void;
  aiAvailable?: boolean;
  aiVoiceAvailable?: boolean;
  aiAutoSpeak?: boolean;
  aiSpeaking?: AiSpeakingState;
  coachPersonaId?: string | null;
  coachPersonaName?: string | null;
  onSpeakAi?: (text: string, sourceId: string) => void | Promise<void>;
  onStopAiSpeaking?: () => void;
  onAskAiCoach?: (req: AiCoachRequest, signal?: AbortSignal) => Promise<AiCoachResponse>;
}

type NavCategory = 'errors' | 'missed' | 'dangers';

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

function isErrorMove(m: ReviewedMove): boolean {
  return m.classification === 'inaccuracy' || m.classification === 'mistake' || m.classification === 'blunder';
}

function hasMoveDanger(m: ReviewedMove): boolean {
  if (isErrorMove(m)) return true;
  const topOpp = m.opponentLines?.[0];
  if (!topOpp) return false;
  if (topOpp.score.kind === 'mate' && topOpp.score.value > 0) return true;
  return topOpp.score.kind === 'cp' && topOpp.score.value >= 180;
}

function badgeClass(c: MoveClassification): string {
  if (c === 'great') return styles.badgeGreat ?? '';
  if (c === 'inaccuracy') return styles.badgeInaccuracy ?? '';
  if (c === 'mistake') return styles.badgeMistake ?? '';
  if (c === 'blunder') return styles.badgeBlunder ?? '';
  return styles.badgeGood ?? '';
}

function formatSec(ms: number): string {
  const s = ms / 1000;
  return s < 1 ? `${s.toFixed(1).replace('.', ',')}s` : Number.isInteger(s) ? `${s}s` : `${s.toFixed(1).replace('.', ',')}s`;
}

function formatTotalEstimate(totalPlies: number, timePerPlyMs: number): string {
  const totalSec = Math.max(1, Math.round((totalPlies * timePerPlyMs) / 1000));
  if (totalSec < 60) return `~${totalSec} s`;
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return s > 0 ? `~${m} min ${s} s` : `~${m} min`;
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
        <span className={styles.countItem}><span>Ratées</span><span className={`${styles.countVal} ${styles.cWarn}`}>{summary.missedOpportunities}</span></span>
      </div>
    </div>
  );
}

export function GameReviewPanel(p: Props) {
  const [navCategory, setNavCategory] = useState<NavCategory>('errors');
  const [sideFilter, setSideFilter] = useState<'all' | 'w' | 'b'>('all');
  const [replaying, setReplaying] = useState(false);

  // Stoppe le rejeu auto si une variante PV est ouverte ou si la fin est atteinte
  useEffect(() => {
    if (p.activePreview && replaying) {
      setReplaying(false);
    }
  }, [p.activePreview, replaying]);

  useEffect(() => {
    if (!replaying) return;
    if (p.game.ply >= p.game.moves.length) {
      setReplaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      p.onGotoPly(p.game.ply + 1);
    }, 1100);
    return () => window.clearTimeout(timer);
  }, [replaying, p.game.ply, p.game.moves.length, p.onGotoPly]);

  const matchingPlies = useMemo(() => {
    if (!p.report) return [];
    return p.report.moves
      .filter((m) => {
        if (sideFilter !== 'all' && m.side !== sideFilter) return false;
        if (navCategory === 'errors') return isErrorMove(m);
        if (navCategory === 'missed') return Boolean(m.missedOpportunity);
        return hasMoveDanger(m);
      })
      .map((m) => m.ply);
  }, [p.report, navCategory, sideFilter]);

  const prevMatchPly = useMemo(() => {
    for (let i = matchingPlies.length - 1; i >= 0; i--) {
      if (matchingPlies[i]! < p.game.ply) return matchingPlies[i]!;
    }
    return null;
  }, [matchingPlies, p.game.ply]);

  const nextMatchPly = useMemo(() => {
    for (let i = 0; i < matchingPlies.length; i++) {
      if (matchingPlies[i]! > p.game.ply) return matchingPlies[i]!;
    }
    return null;
  }, [matchingPlies, p.game.ply]);

  const currentMove = p.game.ply > 0 ? p.movesByPly.get(p.game.ply) ?? null : null;
  const currentFen = fenAt(p.game, p.game.ply);
  const currentPlyEval = p.report?.plies[p.game.ply] ?? null;

  const dangers = useMemo(
    () => analyzePositionDangers({ fen: currentFen, plyEval: currentPlyEval, currentMove }),
    [currentFen, currentPlyEval, currentMove],
  );

  // Lignes candidates : avant le coup courant (si ply > 0), sinon depuis la position initiale
  const candidateBasePly = currentMove ? currentMove.ply - 1 : 0;
  const candidateBaseFen = fenAt(p.game, candidateBasePly);
  const candidateTurn = currentMove ? currentMove.evalBeforeTurn : (currentPlyEval?.turn ?? 'w');
  const candidateLines = useMemo(() => {
    if (currentMove?.candidateLines && currentMove.candidateLines.length > 0) {
      return currentMove.candidateLines;
    }
    if (!currentMove && currentPlyEval?.lines && currentPlyEval.lines.length > 0) {
      return currentPlyEval.lines;
    }
    return [];
  }, [currentMove, currentPlyEval]);

  const pct = p.progress.total > 0 ? Math.min(100, Math.round((p.progress.completed / p.progress.total) * 100)) : 0;
  const isRunning = p.status === 'running';
  const totalPliesCount = p.game.moves.length + 1;

  const downloadRawPgn = () => {
    const text = formatAnnotatedPgn(p.game, p.pgnMetadata);
    downloadPgnFile(text, buildPgnFilename(p.pgnMetadata));
  };

  const downloadAnnotatedPgn = () => {
    const text = formatAnnotatedPgn(p.game, p.pgnMetadata, p.report);
    const base = buildPgnFilename(p.pgnMetadata).replace(/\.pgn$/, '');
    downloadPgnFile(text, `${base}_analyse.pgn`);
  };

  const toggleReplay = () => {
    if (replaying) {
      setReplaying(false);
      return;
    }
    if (p.activePreview) p.onClosePreview();
    if (p.game.ply >= p.game.moves.length) p.onGotoPly(0);
    setReplaying(true);
  };

  const renderDangerItem = (d: SideDanger) => (
    <div key={d.id} className={styles.dangerItem}>
      <div className={styles.dangerRow}>
        <span className={`${styles.sevDot} ${styles[`sev_${d.severity}`] ?? ''}`} aria-hidden />
        <span className={styles.dangerTitle}>{d.title}</span>
      </div>
      {d.detail && <span className={styles.dangerDetail}>{d.detail}</span>}
      {d.pvUci && d.pvUci.length > 0 && d.baseFen && (
        <PvLinePlayer
          lineId={`danger-${p.game.ply}-${d.id}`}
          title={d.title}
          kind="danger"
          basePly={p.game.ply}
          baseFen={d.baseFen}
          pvUci={d.pvUci}
          {...(d.score && d.scoreTurn ? { scoreLabel: formatScore(d.score, d.scoreTurn) } : {})}
          activePreview={p.activePreview}
          onOpenPreview={p.onOpenPreview}
          onGotoStep={p.onGotoPreviewStep}
          onToggleAutoPlay={p.onTogglePreviewAutoPlay}
          onClosePreview={p.onClosePreview}
        />
      )}
    </div>
  );

  return (
    <section className={`panel ${styles.wrap}`} aria-label="Bilan Stockfish">
      <div className={styles.headRow}>
        <h2>Bilan & Analyse</h2>
        {p.report && (
          <span className="chip small mono">
            {p.report.engineName}
            {p.report.timePerPlyMs ? ` · ${formatSec(p.report.timePerPlyMs)}/coup` : ''}
          </span>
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

            <div className={styles.timeBlock}>
              <div className={styles.timeHead}>
                <span className={styles.timeLabel}>Temps / coup</span>
                <span className={styles.timeEstimate}>
                  {formatSec(p.timePerPlyMs)} · {formatTotalEstimate(totalPliesCount, p.timePerPlyMs)} ({totalPliesCount} pos.)
                </span>
              </div>

              <div className={styles.timePresets} role="radiogroup" aria-label="Temps de réflexion par coup">
                {REVIEW_TIME_PRESETS.map((ms) => {
                  const active = p.timePerPlyMs === ms;
                  return (
                    <button
                      key={ms}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      disabled={isRunning}
                      className={`${styles.presetBtn} ${active ? styles.presetOn : ''}`}
                      onClick={() => p.onTimePerPlyChange(ms)}
                    >
                      {formatSec(ms)}
                    </button>
                  );
                })}
              </div>

              <div className={styles.fineRow}>
                <input
                  type="range"
                  min={MIN_REVIEW_TIME_MS}
                  max={Math.min(MAX_REVIEW_TIME_MS, 10_000)}
                  step={100}
                  disabled={isRunning}
                  value={Math.min(10_000, p.timePerPlyMs)}
                  aria-label="Curseur temps de réflexion en millisecondes"
                  onChange={(e) => p.onTimePerPlyChange(Number(e.target.value))}
                />
                <label className={styles.secInputWrap} title="Temps précis par coup en secondes (0,1 à 30 s)">
                  <input
                    type="number"
                    min={MIN_REVIEW_TIME_MS / 1000}
                    max={MAX_REVIEW_TIME_MS / 1000}
                    step={0.1}
                    disabled={isRunning}
                    value={Number((p.timePerPlyMs / 1000).toFixed(1))}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val) && val > 0) p.onTimePerPlyChange(val * 1000);
                    }}
                  />
                  <span>s</span>
                </label>
                <label className={styles.linesSelect} title="Nombre de meilleures lignes calculées par coup">
                  <span>Lignes</span>
                  <select
                    disabled={isRunning}
                    value={p.multipv}
                    onChange={(e) => p.onMultipvChange(Number(e.target.value))}
                  >
                    {Array.from({ length: MAX_REVIEW_MULTIPV - MIN_REVIEW_MULTIPV + 1 }, (_, i) => MIN_REVIEW_MULTIPV + i).map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                </label>
              </div>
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

          {/* Barre de rejeu de la partie */}
          <div className={styles.replayBar} role="group" aria-label="Rejeu de la partie">
            <button type="button" className="btn-compact" disabled={p.game.ply <= 0} onClick={() => { setReplaying(false); p.onGotoPly(0); }} title="Début">
              <Icon name="first" size={14} />
            </button>
            <button type="button" className="btn-compact" disabled={p.game.ply <= 0} onClick={() => { setReplaying(false); p.onGotoPly(p.game.ply - 1); }} title="Coup précédent">
              <Icon name="prev" size={14} />
            </button>
            <button type="button" className={`btn-compact ${replaying ? 'primary' : ''}`} onClick={toggleReplay} title={replaying ? 'Mettre en pause le rejeu' : 'Rejouer la partie automatiquement'}>
              <Icon name={replaying ? 'pause' : 'play'} size={13} />
              <span>{replaying ? 'Pause' : 'Rejouer'}</span>
            </button>
            <button type="button" className="btn-compact" disabled={p.game.ply >= p.game.moves.length} onClick={() => { setReplaying(false); p.onGotoPly(p.game.ply + 1); }} title="Coup suivant">
              <Icon name="next" size={14} />
            </button>
            <button type="button" className="btn-compact" disabled={p.game.ply >= p.game.moves.length} onClick={() => { setReplaying(false); p.onGotoPly(p.game.moves.length); }} title="Fin">
              <Icon name="last" size={14} />
            </button>
            <span className={styles.plyCounter}>
              {p.game.ply}/{p.game.moves.length}
            </span>
          </div>

          {p.report && (
            <>
              <div className={styles.summaryGrid}>
                {renderSideSummary(p.whiteName, 'w', p.report.white)}
                {renderSideSummary(p.blackName, 'b', p.report.black)}
              </div>

              {p.status === 'done' && p.aiAvailable && p.onAskAiCoach && (
                <AiTutorCard
                  available={p.aiAvailable}
                  contextKey={`review-summary-${p.report.moves.length}-${p.report.white.accuracy}-${p.report.black.accuracy}-${p.coachPersonaId ?? 'neutral'}`}
                  title={p.coachPersonaName ? `Synthèse de ${p.coachPersonaName} (IA)` : 'Synthèse pédagogique du Prof IA'}
                  buttonLabel={p.coachPersonaName ? `Bilan par ${p.coachPersonaName} (IA)` : 'Résumer la partie (IA)'}
                  onAsk={p.onAskAiCoach}
                  voiceAvailable={p.aiVoiceAvailable}
                  autoSpeak={p.aiAutoSpeak}
                  speaking={p.aiSpeaking}
                  onSpeak={p.onSpeakAi}
                  onStopSpeaking={p.onStopAiSpeaking}
                  buildRequest={() => {
                    const rep = p.report!;
                    const turning = rep.moves
                      .filter(
                        (m) =>
                          m.classification === 'blunder' ||
                          m.classification === 'mistake' ||
                          Boolean(m.missedOpportunity),
                      )
                      .slice(0, 10)
                      .map((m) => ({
                        moveLabel: `${m.moveNumber}${m.side === 'w' ? '.' : '...'}`,
                        playedSan: m.san,
                        bestSan: m.bestMoveSan,
                        classification: LABELS[m.classification],
                        evalText: formatScore(m.evalAfter, m.evalAfterTurn),
                        cpLoss: m.cpLoss,
                      }));
                    return {
                      kind: 'review-summary',
                      context: {
                        whiteName: p.whiteName,
                        blackName: p.blackName,
                        result: p.pgnMetadata.result,
                        openingName: p.pgnMetadata.opening,
                        openingEco: p.pgnMetadata.eco,
                        totalPlies: rep.moves.length,
                        whiteAccuracy: rep.white.accuracy,
                        blackAccuracy: rep.black.accuracy,
                        whiteAcpl: rep.white.acpl,
                        blackAcpl: rep.black.acpl,
                        counts: {
                          blunders: rep.white.counts.blunder + rep.black.counts.blunder,
                          mistakes: rep.white.counts.mistake + rep.black.counts.mistake,
                          inaccuracies: rep.white.counts.inaccuracy + rep.black.counts.inaccuracy,
                          missedOpportunities: rep.white.missedOpportunities + rep.black.missedOpportunities,
                        },
                        turningPoints: turning,
                      },
                    };
                  }}
                />
              )}

              {p.status === 'done' && p.onImportToSrs && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    flexWrap: 'wrap',
                    padding: '8px 10px',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border)',
                    background: 'var(--well)',
                  }}
                >
                  <span className="small muted">
                    {p.srsNotice
                      ? p.srsNotice
                      : (p.srsCandidateCount ?? 0) > 0
                        ? `${p.srsCandidateCount} erreur${(p.srsCandidateCount ?? 0) > 1 ? 's' : ''} convertible${(p.srsCandidateCount ?? 0) > 1 ? 's' : ''} en Flashcards SRS (J+1, J+3, J+7)`
                        : 'Aucune erreur majeure à convertir en flashcard sur votre camp.'}
                  </span>
                  <div className="row" style={{ gap: 6 }}>
                    {(p.srsCandidateCount ?? 0) > 0 && (
                      <button type="button" className="primary small" onClick={p.onImportToSrs}>
                        <Icon name="plus" size={13} /> Mémoriser ({p.srsCandidateCount})
                      </button>
                    )}
                    {p.onOpenSrsHub && (
                      <button type="button" className="small" onClick={p.onOpenSrsHub}>
                        <Icon name="reset" size={13} /> Révisions SRS
                      </button>
                    )}
                  </div>
                </div>
              )}

              <EvalCurveChart report={p.report} currentPly={p.game.ply} onSelectPly={p.onGotoPly} />

              <div className={styles.navBar}>
                <div className={styles.sideFilter} role="group" aria-label="Type de moment clé">
                  {([
                    ['errors', 'Erreurs'],
                    ['missed', 'Ratées'],
                    ['dangers', 'Dangers'],
                  ] as const).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      className={navCategory === val ? styles.sideFilterOn : ''}
                      onClick={() => setNavCategory(val)}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <div className={styles.sideFilter} role="group" aria-label="Filtrer par camp">
                  {([['all', 'Tous'], ['w', 'Blancs'], ['b', 'Noirs']] as const).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      className={sideFilter === val ? styles.sideFilterOn : ''}
                      onClick={() => setSideFilter(val)}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <div className="row" style={{ gap: 4 }}>
                  <button
                    type="button"
                    className="btn-compact"
                    disabled={prevMatchPly === null}
                    onClick={() => prevMatchPly !== null && p.onGotoPly(prevMatchPly)}
                    title="Moment précédent"
                  >
                    <Icon name="prev" size={13} /> Préc.
                  </button>
                  <button
                    type="button"
                    className="btn-compact"
                    disabled={nextMatchPly === null}
                    onClick={() => nextMatchPly !== null && p.onGotoPly(nextMatchPly)}
                    title="Moment suivant"
                  >
                    Suiv. <Icon name="next" size={13} />
                  </button>
                </div>
              </div>
            </>
          )}

          {/* Fiche détaillée du coup courant */}
          <div className={styles.moveBox}>
            {currentMove ? (
              <>
                <div className={styles.moveHead}>
                  <span className={styles.moveTitle}>
                    {currentMove.moveNumber}{currentMove.side === 'w' ? '.' : '...'} {currentMove.san}{currentMove.nag}
                  </span>
                  <div className="row" style={{ gap: 4 }}>
                    {currentMove.missedOpportunity && (
                      <span className={`${styles.badge} ${styles.badgeMissed}`}>Occasion ratée</span>
                    )}
                    <span className={`${styles.badge} ${badgeClass(currentMove.classification)}`}>
                      {LABELS[currentMove.classification]}
                    </span>
                  </div>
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

                {p.aiAvailable && p.onAskAiCoach && (
                  <AiTutorCard
                    available={p.aiAvailable}
                    contextKey={`review-ply-${currentMove.ply}-${currentMove.san}-${p.coachPersonaId ?? 'neutral'}`}
                    title={p.coachPersonaName ? `L’avis de ${p.coachPersonaName} (IA)` : 'Explication du coup (Prof IA)'}
                    buttonLabel="Expliquer ce coup (IA)"
                    compact
                    onAsk={p.onAskAiCoach}
                    voiceAvailable={p.aiVoiceAvailable}
                    autoSpeak={p.aiAutoSpeak}
                    speaking={p.aiSpeaking}
                    onSpeak={p.onSpeakAi}
                    onStopSpeaking={p.onStopAiSpeaking}
                    buildRequest={() => ({
                      kind: 'explain-move',
                      context: {
                        fen: fenAt(p.game, currentMove.ply),
                        fenBefore: fenAt(p.game, Math.max(0, currentMove.ply - 1)),
                        playerColor: currentMove.side,
                        moveNumber: currentMove.moveNumber,
                        playedSan: currentMove.san,
                        bestSan: currentMove.bestMoveSan,
                        classification: LABELS[currentMove.classification],
                        evalBeforeText: formatScore(currentMove.evalBefore, currentMove.evalBeforeTurn),
                        evalAfterText: formatScore(currentMove.evalAfter, currentMove.evalAfterTurn),
                        cpLoss: currentMove.cpLoss,
                        winLoss: currentMove.winLoss,
                        openingName: p.pgnMetadata.opening,
                        openingEco: p.pgnMetadata.eco,
                        alternatives: currentMove.candidateLines?.slice(0, 3).map((l) => ({
                          san: l.pv[0] ?? '',
                          evalText: formatScore(l.score, currentMove.evalBeforeTurn),
                        })),
                      },
                    })}
                  />
                )}
              </>
            ) : (
              <div className="muted small">
                Position initiale ({p.game.moves.length} demi-coups). Utilisez la barre de rejeu ou cliquez sur un coup pour inspecter chaque position.
              </div>
            )}

            {/* Occasion ratée */}
            {currentMove?.missedOpportunity && (
              <div className={styles.sectionBlock}>
                <div className={styles.sectionHead}>
                  <span className={styles.sectionTitleWarn}>
                    {currentMove.missedOpportunity.label}
                    {currentMove.missedOpportunity.bestMoveSan ? ` · ${currentMove.missedOpportunity.bestMoveSan}` : ''}
                  </span>
                  <button
                    type="button"
                    className="btn-compact"
                    onClick={() => p.onGotoPly(currentMove.ply - 1)}
                    title="Revenir juste avant ce coup"
                  >
                    <Icon name="eye" size={12} /> Avant le coup
                  </button>
                </div>
                <PvLinePlayer
                  lineId={`missed-${currentMove.ply}`}
                  title={currentMove.missedOpportunity.label}
                  kind="missed"
                  basePly={currentMove.ply - 1}
                  baseFen={fenAt(p.game, currentMove.ply - 1)}
                  pvUci={currentMove.missedOpportunity.bestPvUci}
                  scoreLabel={formatScore(currentMove.missedOpportunity.evalBefore, currentMove.missedOpportunity.evalBeforeTurn)}
                  activePreview={p.activePreview}
                  onOpenPreview={p.onOpenPreview}
                  onGotoStep={p.onGotoPreviewStep}
                  onToggleAutoPlay={p.onTogglePreviewAutoPlay}
                  onClosePreview={p.onClosePreview}
                />
              </div>
            )}

            {/* Meilleurs coups du moteur (PV complètes cliquables jusqu'au bout) */}
            {candidateLines.length > 0 && (
              <div className={styles.sectionBlock}>
                <div className={styles.sectionHead}>
                  <span className={styles.sectionTitle}>
                    {currentMove
                      ? `Meilleurs coups possibles (${candidateLines.length})`
                      : `Meilleures suites (${candidateLines.length})`}
                  </span>
                  {currentMove && (
                    <button
                      type="button"
                      className="btn-compact"
                      onClick={() => p.onGotoPly(currentMove.ply - 1)}
                      title="Afficher la position avant le coup"
                    >
                      <Icon name="eye" size={12} /> Position avant
                    </button>
                  )}
                </div>
                <div className={styles.linesStack}>
                  {candidateLines.map((line) => (
                    <PvLinePlayer
                      key={`${candidateBasePly}-rank-${line.rank}`}
                      lineId={`cand-${candidateBasePly}-${line.rank}`}
                      title={line.rank === 1 ? 'Meilleure ligne moteur' : `Alternative #${line.rank}`}
                      kind={line.rank === 1 ? 'best' : 'alt'}
                      basePly={candidateBasePly}
                      baseFen={candidateBaseFen}
                      pvUci={line.pv}
                      scoreLabel={formatScore(line.score, candidateTurn)}
                      {...(line.depth !== undefined ? { depth: line.depth } : {})}
                      activePreview={p.activePreview}
                      onOpenPreview={p.onOpenPreview}
                      onGotoStep={p.onGotoPreviewStep}
                      onToggleAutoPlay={p.onTogglePreviewAutoPlay}
                      onClosePreview={p.onClosePreview}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Dangers sur ce coup — des 2 côtés (Blancs & Noirs) */}
            <div className={styles.sectionBlock}>
              <div className={styles.sectionHead}>
                <span className={styles.sectionTitle}>Dangers sur cette position (2 côtés)</span>
              </div>
              <div className={styles.dangersGrid}>
                <div className={styles.dangerCol}>
                  <div className={styles.dangerColHead}>
                    <span className={`${styles.sideDot} ${styles.dotW}`} />
                    <span>Dangers Blancs</span>
                    <span className={styles.dangerCount}>{dangers.white.length}</span>
                  </div>
                  {dangers.white.length === 0 ? (
                    <span className={styles.dangerNone}>Aucun danger immédiat</span>
                  ) : (
                    dangers.white.map(renderDangerItem)
                  )}
                </div>

                <div className={styles.dangerCol}>
                  <div className={styles.dangerColHead}>
                    <span className={`${styles.sideDot} ${styles.dotB}`} />
                    <span>Dangers Noirs</span>
                    <span className={styles.dangerCount}>{dangers.black.length}</span>
                  </div>
                  {dangers.black.length === 0 ? (
                    <span className={styles.dangerNone}>Aucun danger immédiat</span>
                  ) : (
                    dangers.black.map(renderDangerItem)
                  )}
                </div>
              </div>
            </div>
          </div>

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
