import { useEffect, useMemo, useState } from 'react';
import type {
  HumanOpeningPositionNode,
  OpeningBranchNote,
  OpeningBranchVerdict,
  OpeningStudy,
  OpeningStudyListItem,
} from '@rcg/shared';
import {
  mergeOpeningVariations,
  parseCustomOpeningPgn,
} from '../../domain/openingStudy';
import type { OpeningContinuation, OpeningEntry, OpeningIndex } from '../../domain/openings';
import type { OpeningStudyPhase } from '../../state/useOpeningStudy';
import { Icon } from '../ui/Icon';
import s from './OpeningStudyPanel.module.css';

interface Props {
  opening: OpeningEntry | null;
  openingIndex: OpeningIndex | null;
  trainerMode: 'guided' | 'test';
  currentPly: number;
  maxPly: number;
  currentFen: string;
  continuations: readonly OpeningContinuation[];
  humanNode: HumanOpeningPositionNode | null;
  phase: OpeningStudyPhase;
  progressDone: number;
  progressTotal: number;
  study: OpeningStudy | null;
  savedList: readonly OpeningStudyListItem[];
  activeBranch: OpeningBranchNote | null;
  error: string | null;
  infoBanner: string | null;
  hasStockfish: boolean;
  aiAvailable: boolean;
  customRecording: boolean;
  customMovesSan: readonly string[];
  probeDeviationMode: boolean;
  onAnalyzeLine: (regenerate?: boolean) => void;
  onAnalyzeBranch: (ply: number, uci: string) => void;
  onCancel: () => void;
  onGotoPly: (ply: number) => void;
  onClearActiveBranch: () => void;
  onLoadSavedStudy: (id: string) => void;
  onDeleteSavedStudy: (id: string) => void;
  onLoadCustomOpening: (entry: OpeningEntry) => void;
  onToggleCustomRecording: () => void;
  onUndoCustomMove: () => void;
  onCommitCustomLine: () => void;
  onToggleProbeDeviation: () => void;
  onOpenSettings: () => void;
}

function formatMoveLabel(ply1Based: number, san: string): string {
  const num = Math.floor((ply1Based - 1) / 2) + 1;
  return ply1Based % 2 === 1 ? `${num}. ${san}` : `${num}… ${san}`;
}

function verdictMeta(verdict: OpeningBranchVerdict): { label: string; cls: string } {
  switch (verdict) {
    case 'solid':
      return { label: 'Solide', cls: s.verdictSolid ?? '' };
    case 'dubious':
      return { label: 'Douteux', cls: s.verdictDubious ?? '' };
    case 'mistake':
      return { label: 'Erreur', cls: s.verdictMistake ?? '' };
    case 'transposition':
      return { label: 'Transposition', cls: s.verdictTransposition ?? '' };
  }
}

export function OpeningStudyPanel(p: Props) {
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [showSavedList, setShowSavedList] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<'current' | 'all' | 'summary'>('current');
  const [pgnText, setPgnText] = useState('');
  const [pgnError, setPgnError] = useState<string | null>(null);

  const busy = p.phase !== 'idle';
  const effectiveMaxPly = Math.max(p.maxPly, p.study?.moves.length ?? 0);
  const visibleMoves = useMemo(() => {
    if (!p.study) return [];
    if (p.trainerMode === 'test') {
      return p.study.moves.filter((m) => m.ply <= p.currentPly);
    }
    return p.study.moves;
  }, [p.study, p.trainerMode, p.currentPly]);

  // Coup affiché dans la vue "Coup courant" : coup actuel, ou 1er coup à jouer si on est au pli 0 en mode Guidé
  const focusedMoveNote = useMemo(() => {
    if (!p.study) return null;
    if (p.currentPly > 0) {
      return p.study.moves.find((m) => m.ply === p.currentPly) ?? null;
    }
    if (p.trainerMode === 'guided') {
      return p.study.moves[0] ?? null;
    }
    return null;
  }, [p.study, p.currentPly, p.trainerMode]);

  const currentMoveNote = useMemo(() => {
    if (!p.study || p.currentPly <= 0) return null;
    return p.study.moves.find((m) => m.ply === p.currentPly) ?? null;
  }, [p.study, p.currentPly]);

  // Fermer la fenêtre flottante via Échap
  useEffect(() => {
    if (!modalOpen) return;
    const onEscape = (ev: KeyboardEvent) => {
      if (ev.code === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [modalOpen]);

  const savedBranchesAtPly = useMemo(() => {
    if (!p.study) return [];
    return Object.entries(p.study.branches)
      .map(([, note]) => note)
      .filter((note) => note.ply === p.currentPly);
  }, [p.study, p.currentPly]);

  const mergedVariations = useMemo(() => {
    const expectedUci = p.opening?.uci[p.currentPly];
    const sfReplies = p.currentPly > 0 ? currentMoveNote?.topReplies : undefined;
    return mergeOpeningVariations({
      expectedUci,
      ecoContinuations: p.continuations,
      humanNode: p.humanNode,
      stockfishTopReplies: sfReplies,
      savedBranchesAtPly,
    });
  }, [p.opening, p.currentPly, currentMoveNote, p.continuations, p.humanNode, savedBranchesAtPly]);

  const handleLoadPgn = () => {
    const res = parseCustomOpeningPgn(pgnText, p.openingIndex);
    if (!res.ok) {
      setPgnError(res.error);
      return;
    }
    setPgnError(null);
    setShowCustomInput(false);
    p.onLoadCustomOpening(res.entry);
  };

  const progressPct = p.progressTotal > 0 ? Math.min(100, Math.round((p.progressDone / p.progressTotal) * 100)) : 0;

  return (
    <section className={`panel ${s.studyRoot}`} aria-label="Étude commentée Stockfish et IA">
      <div className={s.headerRow}>
        <h3 className={s.title}>Étude commentée</h3>
        <div className={s.toolbar}>
          <button
            type="button"
            className={`small ${showCustomInput || p.customRecording ? 'on' : ''}`}
            onClick={() => {
              setShowCustomInput((v) => !v);
              setShowSavedList(false);
            }}
          >
            Saisie libre / PGN
          </button>
          <button
            type="button"
            className={`small ${showSavedList ? 'on' : ''}`}
            onClick={() => {
              setShowSavedList((v) => !v);
              setShowCustomInput(false);
            }}
          >
            Mes études ({p.savedList.length})
          </button>
        </div>
      </div>

      {/* Bloc Saisie libre sur le plateau ou collage PGN/SAN */}
      {(showCustomInput || p.customRecording) && (
        <div className={s.dividerBlock}>
          <div className="row between wrap" style={{ gap: 6 }}>
            <span className="small muted">Jouer sur le plateau ou coller un PGN/SAN (max 24 demi-coups)</span>
            <button
              type="button"
              className={`small ${p.customRecording ? 'primary' : ''}`}
              onClick={p.onToggleCustomRecording}
            >
              {p.customRecording ? 'Arrêter la saisie' : 'Saisir sur le plateau'}
            </button>
          </div>

          {p.customRecording && (
            <div className="row wrap" style={{ gap: 6, alignItems: 'center' }}>
              <span className="small mono muted">
                {p.customMovesSan.length > 0
                  ? p.customMovesSan.map((m, i) => formatMoveLabel(i + 1, m)).join(' ')
                  : 'Jouez le 1er coup sur l’échiquier…'}
              </span>
              {p.customMovesSan.length > 0 && (
                <>
                  <button type="button" className="small" onClick={p.onUndoCustomMove}>Annuler coup</button>
                  <button
                    type="button"
                    className="primary small"
                    onClick={() => {
                      p.onCommitCustomLine();
                      setShowCustomInput(false);
                    }}
                  >
                    Valider la ligne
                  </button>
                </>
              )}
            </div>
          )}

          {!p.customRecording && (
            <>
              <textarea
                className={s.pgnInput}
                value={pgnText}
                onChange={(e) => {
                  setPgnText(e.target.value);
                  if (pgnError) setPgnError(null);
                }}
                placeholder="Ex. 1. e4 c5 2. Cf3 d6 3. d4 cxd4 4. Cxd4 Cf6 5. Cc3 a6"
                aria-label="Coller une ligne PGN ou SAN"
              />
              {pgnError && <p className="note err" role="alert" style={{ margin: 0 }}>{pgnError}</p>}
              <div className="row" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="primary small" onClick={handleLoadPgn}>
                  Charger la ligne
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Liste Mes études sauvegardées */}
      {showSavedList && (
        <div className={s.dividerBlock}>
          {p.savedList.length === 0 ? (
            <p className="muted small" style={{ margin: 0 }}>
              Aucune étude sauvegardée. Analysez une ligne pour la retrouver ici instantanément.
            </p>
          ) : (
            <ul className={s.savedList} aria-label="Mes études sauvegardées">
              {p.savedList.map((item) => (
                <li key={item.id} className={s.savedRow}>
                  <button
                    type="button"
                    className={s.savedItemBtn}
                    onClick={() => {
                      p.onLoadSavedStudy(item.id);
                      setShowSavedList(false);
                    }}
                  >
                    <span className="row" style={{ gap: 6, minWidth: 0, flex: 1 }}>
                      {item.eco && <span className="chip mono">{item.eco}</span>}
                      <span className="truncate small">{item.title}</span>
                      {item.builtin && <span className="chip small">Intégrée</span>}
                    </span>
                    <span className={s.varMeta}>
                      {item.plyCount}c{item.branchCount > 0 ? ` · ${item.branchCount}v` : ''}
                    </span>
                  </button>
                  {!item.builtin && (
                    <button
                      type="button"
                      className="small"
                      title="Supprimer cette étude"
                      aria-label={`Supprimer ${item.title}`}
                      onClick={() => p.onDeleteSavedStudy(item.id)}
                    >
                      <Icon name="close" size={12} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Action principale Stockfish + IA */}
      {!p.customRecording && (
        <div className="row wrap between" style={{ gap: 6 }}>
          {!busy ? (
            <>
              <button
                type="button"
                className={p.study ? 'small' : 'primary small'}
                disabled={!p.opening || !p.hasStockfish}
                onClick={() => p.onAnalyzeLine(Boolean(p.study))}
              >
                {p.study ? 'Régénérer l’étude' : 'Analyser & commenter la ligne'}
              </button>
              {!p.hasStockfish && (
                <button type="button" className="link small" onClick={p.onOpenSettings}>
                  Configurer Stockfish
                </button>
              )}
              {p.hasStockfish && !p.aiAvailable && (
                <button type="button" className="link small" onClick={p.onOpenSettings}>
                  Activer Prof IA
                </button>
              )}
            </>
          ) : (
            <div className={s.progressBox} style={{ width: '100%' }}>
              <div className="row between">
                <span className="small">
                  {p.phase === 'stockfish'
                    ? `Stockfish MultiPV 3 (${p.progressDone} / ${p.progressTotal})…`
                    : p.phase === 'ai'
                      ? 'Rédaction structurée par le Prof IA…'
                      : 'Analyse Stockfish + IA de la déviation…'}
                </span>
                <button type="button" className="small" onClick={p.onCancel}>
                  Annuler
                </button>
              </div>
              {p.phase === 'stockfish' && (
                <div className={s.progressTrack}>
                  <div className={s.progressFill} style={{ width: `${progressPct}%` }} />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {p.error && <p className="note err" role="alert" style={{ margin: 0 }}>{p.error}</p>}
      {p.infoBanner && <p className="note" role="status" style={{ margin: 0 }}>{p.infoBanner}</p>}

      {/* Bloc compact dans la barre latérale + bouton vers la fenêtre flottante discrète */}
      {p.study && !p.customRecording && (
        <div className={s.dividerBlock}>
          <div className={s.moveHeader}>
            <div className="row" style={{ gap: 6 }}>
              <button
                type="button"
                className={modalOpen ? 'small on' : 'primary small'}
                onClick={() => setModalOpen((v) => !v)}
              >
                {modalOpen ? 'Masquer les explications' : 'Lire les explications'}
              </button>
            </div>
            <div className={s.moveNav}>
              <button
                type="button"
                className="small"
                disabled={p.currentPly <= 0}
                onClick={() => p.onGotoPly(Math.max(0, p.currentPly - 1))}
                aria-label="Coup précédent"
              >
                ‹
              </button>
              <span className="mono small muted">{p.currentPly}/{effectiveMaxPly}</span>
              <button
                type="button"
                className="small"
                disabled={p.trainerMode === 'test' ? p.currentPly >= p.maxPly : p.currentPly >= effectiveMaxPly}
                onClick={() => p.onGotoPly(Math.min(effectiveMaxPly, p.currentPly + 1))}
                aria-label="Coup suivant"
              >
                ›
              </button>
            </div>
          </div>

          {visibleMoves.length > 0 && (
            <div className={s.compactMoves} aria-label="Coups commentés de la ligne">
              {visibleMoves.map((m) => (
                <button
                  key={`${m.ply}-${m.uci}`}
                  type="button"
                  className={`${s.moveChip} ${m.ply === p.currentPly ? s.moveChipActive : ''}`}
                  onClick={() => {
                    p.onGotoPly(m.ply);
                    setModalOpen(true);
                  }}
                  title={`${formatMoveLabel(m.ply, m.san)} (${m.evalText}) — cliquer pour lire l’explication`}
                >
                  <span>{formatMoveLabel(m.ply, m.san)}</span>
                </button>
              ))}
            </div>
          )}

          {focusedMoveNote && (
            <p className={s.inlinePreview}>
              <strong className="mono" style={{ color: 'var(--text)' }}>
                {formatMoveLabel(focusedMoveNote.ply, focusedMoveNote.san)}
              </strong>{' '}
              — {focusedMoveNote.idea}
            </p>
          )}
        </div>
      )}

      {/* Variantes & déviations combinées (ECO + .si5 + Stockfish MultiPV + coup libre plateau) */}
      {p.opening && !p.customRecording && (
        <div className={s.dividerBlock}>
          <div className="row between wrap" style={{ gap: 6 }}>
            <span className="small muted">Variantes & déviations au pli {p.currentPly}</span>
            <button
              type="button"
              className={`small ${p.probeDeviationMode ? 'primary' : ''}`}
              disabled={busy || !p.hasStockfish}
              onClick={p.onToggleProbeDeviation}
              title="Jouez n’importe quel coup légal sur le plateau pour que Stockfish + l’IA l’analysent"
            >
              {p.probeDeviationMode ? 'Jouez un coup sur le plateau…' : 'Tester un coup libre'}
            </button>
          </div>

          {mergedVariations.length > 0 ? (
            <ul className={s.varList} aria-label="Variantes et déviations commentables">
              {mergedVariations.map((v) => {
                const isSelected = p.activeBranch?.ply === p.currentPly && p.activeBranch?.uci === v.uci;
                return (
                  <li key={v.uci}>
                    <button
                      type="button"
                      className={`${s.varBtn} ${isSelected ? s.varBtnActive : ''}`}
                      disabled={busy || !p.hasStockfish}
                      onClick={() => p.onAnalyzeBranch(p.currentPly, v.uci)}
                    >
                      <span className="row" style={{ gap: 6, minWidth: 0, flex: 1 }}>
                        <strong className="mono">{v.san}</strong>
                        {v.isMainLine && <span className="chip small">Ligne</span>}
                        {v.savedNote && <span className="chip small">Commenté</span>}
                        {v.ecoName && <span className="truncate small muted">{v.ecoName}</span>}
                      </span>
                      <span className={s.varMeta}>
                        {v.humanPct !== undefined && <span>{v.humanPct}% ({v.humanGames})</span>}
                        {v.stockfishEval && <span>SF {v.stockfishEval}</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="muted small" style={{ margin: 0 }}>
              Cliquez « Tester un coup libre » pour jouer une déviation sur l’échiquier et obtenir l’avis Stockfish + IA.
            </p>
          )}

          {p.activeBranch && p.activeBranch.ply === p.currentPly && (
            <div className={s.dividerBlock}>
              <div className="row between">
                <div className="row" style={{ gap: 6 }}>
                  <strong className="mono">Déviation : {p.activeBranch.san}</strong>
                  <span className={`${s.evalBadge} ${verdictMeta(p.activeBranch.verdict).cls}`}>
                    {verdictMeta(p.activeBranch.verdict).label}
                  </span>
                  <span className={s.evalBadge}>{p.activeBranch.evalText}</span>
                </div>
                <button type="button" className="link small" onClick={p.onClearActiveBranch}>
                  Fermer
                </button>
              </div>
              <div className={s.fieldList}>
                <div className={s.fieldItem}>
                  <span className={s.fieldLabel}>Intention</span>
                  <p className={s.fieldText}>{p.activeBranch.idea}</p>
                </div>
                <div className={s.fieldItem}>
                  <span className={s.fieldLabel}>Réfutation ou plan</span>
                  <p className={s.fieldText}>{p.activeBranch.refutationOrPlan}</p>
                </div>
                {p.activeBranch.pvSan && p.activeBranch.pvSan.length > 0 && (
                  <div className={s.fieldItem}>
                    <span className={s.fieldLabel}>Suite Stockfish</span>
                    <p className={`${s.fieldText} mono`}>{p.activeBranch.pvSan.join(' ')}</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
      {/* Fenêtre flottante discrète d'explications (non bloquante) */}
      {modalOpen && p.study && !p.customRecording && (
        <aside className={s.floatingModal} role="dialog" aria-label="Explications de l’ouverture">
          <div className={s.modalHeader}>
            <div className={s.modalTitleWrap}>
              {p.study.eco && <span className="chip mono">{p.study.eco}</span>}
              <h4 className={s.modalTitle} title={p.study.title}>{p.study.title}</h4>
            </div>
            <div className={s.moveNav}>
              <button
                type="button"
                className="small"
                disabled={p.currentPly <= 0}
                onClick={() => p.onGotoPly(Math.max(0, p.currentPly - 1))}
                aria-label="Coup précédent"
              >
                ‹
              </button>
              <span className="mono small muted">{p.currentPly}/{effectiveMaxPly}</span>
              <button
                type="button"
                className="small"
                disabled={p.trainerMode === 'test' ? p.currentPly >= p.maxPly : p.currentPly >= effectiveMaxPly}
                onClick={() => p.onGotoPly(Math.min(effectiveMaxPly, p.currentPly + 1))}
                aria-label="Coup suivant"
              >
                ›
              </button>
              <button
                type="button"
                className="small"
                onClick={() => setModalOpen(false)}
                aria-label="Fermer les explications"
                title="Fermer (Échap)"
              >
                <Icon name="close" size={13} />
              </button>
            </div>
          </div>

          <div className={s.modalTabs}>
            <div className="seg" role="tablist" aria-label="Vue des explications">
              <button
                type="button"
                role="tab"
                aria-selected={modalTab === 'current'}
                className={modalTab === 'current' ? 'on' : ''}
                onClick={() => setModalTab('current')}
              >
                Coup courant
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={modalTab === 'all'}
                className={modalTab === 'all' ? 'on' : ''}
                onClick={() => setModalTab('all')}
              >
                Toute la ligne ({visibleMoves.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={modalTab === 'summary'}
                className={modalTab === 'summary' ? 'on' : ''}
                onClick={() => setModalTab('summary')}
              >
                Synthèse
              </button>
            </div>
          </div>

          <div className={s.modalBody}>
            {modalTab === 'current' && (
              <>
                {visibleMoves.length > 0 && (
                  <div className={s.compactMoves}>
                    {visibleMoves.map((m) => (
                      <button
                        key={`m-${m.ply}-${m.uci}`}
                        type="button"
                        className={`${s.moveChip} ${m.ply === (focusedMoveNote?.ply ?? -1) ? s.moveChipActive : ''}`}
                        onClick={() => p.onGotoPly(m.ply)}
                      >
                        {formatMoveLabel(m.ply, m.san)}
                      </button>
                    ))}
                  </div>
                )}

                {focusedMoveNote ? (
                  <div className={s.fieldList}>
                    <div className={s.modalMoveHead}>
                      <span className="row" style={{ gap: 6 }}>
                        <strong className="mono" style={{ fontSize: 15 }}>
                          {formatMoveLabel(focusedMoveNote.ply, focusedMoveNote.san)}
                        </strong>
                        {p.currentPly === focusedMoveNote.ply ? (
                          <span className="chip small">Position actuelle</span>
                        ) : (
                          <span className="chip small">Prochain coup</span>
                        )}
                      </span>
                      <span className={s.evalBadge}>SF {focusedMoveNote.evalText}</span>
                    </div>
                    <div className={s.fieldItem}>
                      <span className={s.fieldLabel}>Logique du coup</span>
                      <p className={s.modalText}>{focusedMoveNote.idea}</p>
                    </div>
                    <div className={s.fieldItem}>
                      <span className={s.fieldLabel}>Plan de milieu de jeu</span>
                      <p className={s.modalText}>{focusedMoveNote.plan}</p>
                    </div>
                    <div className={s.fieldItem}>
                      <span className={s.fieldLabel}>Pièges & vigilance</span>
                      <p className={s.modalText}>{focusedMoveNote.threatsOrTraps}</p>
                    </div>
                  </div>
                ) : (
                  <p className={s.modalTextMuted}>
                    Jouez le premier coup en mode Test pour débloquer son explication sans spoiler.
                  </p>
                )}
              </>
            )}

            {modalTab === 'all' && (
              <ul className={s.modalMoveList}>
                {visibleMoves.map((m) => {
                  const isActive = m.ply === p.currentPly;
                  return (
                    <li
                      key={`all-${m.ply}-${m.uci}`}
                      className={`${s.modalMoveRow} ${isActive ? s.modalMoveRowActive : ''}`}
                      onClick={() => p.onGotoPly(m.ply)}
                    >
                      <div className={s.modalMoveHead}>
                        <span className="row" style={{ gap: 6 }}>
                          <strong className="mono" style={{ fontSize: 13.5 }}>
                            {formatMoveLabel(m.ply, m.san)}
                          </strong>
                          {isActive && <span className="chip small">Position</span>}
                        </span>
                        <span className={s.evalBadge}>{m.evalText}</span>
                      </div>
                      <p className={s.modalText}>
                        <span className={s.fieldLabel}>Logique : </span>
                        {m.idea}
                      </p>
                      <p className={s.modalTextMuted}>
                        <span className={s.fieldLabel}>Plan : </span>
                        {m.plan}
                      </p>
                      <p className={s.modalTextMuted}>
                        <span className={s.fieldLabel}>Pièges : </span>
                        {m.threatsOrTraps}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}

            {modalTab === 'summary' && (
              <div className={s.fieldList}>
                <div className={s.fieldItem}>
                  <span className={s.fieldLabel}>Esprit de la ligne</span>
                  <p className={s.modalText}>{p.study.summary.overview}</p>
                </div>
                <div className={s.fieldItem}>
                  <span className={s.fieldLabel}>Structure de pions</span>
                  <p className={s.modalText}>{p.study.summary.pawnStructure}</p>
                </div>
                <div className={s.fieldItem}>
                  <span className={s.fieldLabel}>Plan des Blancs</span>
                  <p className={s.modalText}>{p.study.summary.whitePlan}</p>
                </div>
                <div className={s.fieldItem}>
                  <span className={s.fieldLabel}>Plan des Noirs</span>
                  <p className={s.modalText}>{p.study.summary.blackPlan}</p>
                </div>
              </div>
            )}
          </div>
        </aside>
      )}
    </section>
  );
}
