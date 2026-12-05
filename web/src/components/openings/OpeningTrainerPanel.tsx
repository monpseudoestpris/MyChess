import type { UciScore } from '@rcg/shared';
import { fenAt, pvToSan } from '../../domain/chessGame';
import type { OpeningContinuation, OpeningEntry } from '../../domain/openings';
import {
  isOpeningMastered,
  openingId,
  type OpeningProgress,
  type OpeningProgressFilter,
  type OpeningTrainerSession,
  type TrainerMode,
  type TrainerSide,
} from '../../domain/openingTrainer';
import type { AdvisorHint } from '../../state/useChessApp';
import type { OpeningTrainerFilter } from '../../state/useOpeningTrainer';
import { arrowColor, type ArrowSpec } from '../board/boardTypes';
import { Icon } from '../ui/Icon';

interface Props {
  loading: boolean;
  error: string | null;
  totalOpenings: number;
  progress: OpeningProgress;
  filter: OpeningTrainerFilter;
  onFilterChange: (next: OpeningTrainerFilter) => void;
  side: TrainerSide;
  mode: TrainerMode;
  showVariantArrows: boolean;
  onToggleVariantArrows: (v: boolean) => void;
  session: OpeningTrainerSession | null;
  arrows: readonly ArrowSpec[];
  hintSquare: string | null;
  candidates: readonly OpeningEntry[];
  continuations: readonly OpeningContinuation[];
  engineHint: AdvisorHint | null;
  engineHintLoading: boolean;
  hasAdvisorEngine: boolean;
  onRequestEngineAdvice: () => void;
  onPlayEngineMove: (uci: string) => void;
  onOpenSettings: () => void;
  currentOpeningId: string | null;
  onSelectOpening: (entry: OpeningEntry) => void;
  onSelectContinuation: (cont: OpeningContinuation) => void;
  onGotoPly: (ply: number) => void;
  onRandom: () => void;
  onSideChange: (s: TrainerSide) => void;
  onModeChange: (m: TrainerMode) => void;
  onHint: () => void;
  onReveal: () => void;
  onRetry: () => void;
  onResetProgress: () => void;
  onPlayFromPosition: (pgn: string) => void;
}

function formatScore(score: UciScore | undefined, turn: 'w' | 'b'): string {
  if (!score) return '';
  const sign = turn === 'w' ? 1 : -1;
  const v = score.value * sign;
  if (score.kind === 'mate') return `${v >= 0 ? '+' : '-'}M${Math.abs(v)}`;
  return `${v >= 0 ? '+' : ''}${(v / 100).toFixed(2)}`;
}

const VOLUMES: Array<['all' | 'A' | 'B' | 'C' | 'D' | 'E', string]> = [
  ['all', 'Tous'],
  ['A', 'A (Flancs)'],
  ['B', 'B (Semi-ouv.)'],
  ['C', 'C (Ouvertes)'],
  ['D', 'D (Fermées)'],
  ['E', 'E (Indiennes)'],
];

function formatStepLabel(plyIndex: number, san: string): string {
  const moveNum = Math.floor(plyIndex / 2) + 1;
  return plyIndex % 2 === 0 ? `${moveNum}. ${san}` : `${moveNum}… ${san}`;
}

export function OpeningTrainerPanel(p: Props) {
  const masteredCount = Object.values(p.progress.records).filter(isOpeningMastered).length;
  const s = p.session;
  const isFinished = s?.status === 'completed' || s?.status === 'revealed';
  const canHint = s?.status === 'playing' || s?.status === 'wrong';
  const stepText = s ? `${Math.min(s.moveIndex, s.lineUci.length)} / ${s.lineUci.length} coups` : '';

  const nextUci = s && s.moveIndex < s.lineUci.length ? s.lineUci[s.moveIndex] : null;
  const nextSan = s && s.moveIndex < s.lineSan.length ? s.lineSan[s.moveIndex] : null;
  const expectedAtViewPly = s ? s.lineUci[s.game.ply] : undefined;
  const engineSanLine = s && p.engineHint ? pvToSan(fenAt(s.game), p.engineHint.pv ?? [p.engineHint.move], 5) : [];
  const engineBestSan = engineSanLine[0] ?? p.engineHint?.move ?? null;
  const arrowsByMove = new Map(p.arrows.map((a) => [`${a.from}${a.to}`, a]));
  const engineArrow = p.engineHint && p.engineHint.move.length >= 4
    ? arrowsByMove.get(p.engineHint.move.slice(0, 4))
    : undefined;

  return (
    <>
      <section className="panel">
        <div className="row between" style={{ marginBottom: 8 }}>
          <h2 style={{ marginBottom: 0 }}>Apprentissage</h2>
          <button type="button" className="primary small" disabled={p.loading || p.totalOpenings === 0} onClick={p.onRandom}>
            <Icon name="reset" size={14} />Aléatoire
          </button>
        </div>

        <div className="puzzle-stats">
          <div>
            <span className="muted small">Maîtrisées</span>
            <strong className="mono">{masteredCount}</strong>
          </div>
          <div>
            <span className="muted small">Série</span>
            <strong className="mono">{p.progress.streak} <span className="muted small">(max {p.progress.bestStreak})</span></strong>
          </div>
          <div>
            <span className="muted small">Sans faute</span>
            <strong className="mono">{p.progress.totalPerfect} / {p.progress.totalCompleted}</strong>
          </div>
        </div>

        {p.loading && <p className="muted small" style={{ marginTop: 10 }}>Chargement des ouvertures ECO…</p>}
        {p.error && <p className="note err" role="alert" style={{ marginTop: 10 }}>{p.error}</p>}

        <div className="row wrap between" style={{ marginTop: 10 }}>
          <span className="muted small">Camp</span>
          <div className="seg" role="group" aria-label="Camp entraîné">
            {([['w', 'Blancs'], ['b', 'Noirs'], ['both', 'Les deux']] as const).map(([v, label]) => (
              <button key={v} type="button" className={p.side === v ? 'on' : ''} aria-pressed={p.side === v} onClick={() => p.onSideChange(v)}>
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="row wrap between" style={{ marginTop: 8 }}>
          <span className="muted small">Mode</span>
          <div className="seg" role="group" aria-label="Mode d'apprentissage">
            <button type="button" className={p.mode === 'guided' ? 'on' : ''} aria-pressed={p.mode === 'guided'} onClick={() => p.onModeChange('guided')}>
              Guidé
            </button>
            <button type="button" className={p.mode === 'test' ? 'on' : ''} aria-pressed={p.mode === 'test'} onClick={() => p.onModeChange('test')}>
              Test
            </button>
          </div>
        </div>
      </section>

      {s && (
        <section className="panel" aria-live="polite">
          <div className="row between" style={{ gap: 6 }}>
            <span className="chip mono">{s.opening.eco}</span>
            <span className="muted mono small">{stepText}</span>
          </div>
          <h3 style={{ margin: '6px 0 6px', fontSize: 14 }}>{s.opening.name}</h3>

          {/* Guidage explicite sur les premiers coups en mode Guidé */}
          {s.mode === 'guided' && s.status === 'playing' && nextSan && nextUci && (
            <div className="opp-card" style={{ padding: '8px 10px', gap: 4, marginBottom: 8 }}>
              <div className="row between">
                <span className="small muted">Prochain coup ({s.moveIndex % 2 === 0 ? 'Blancs' : 'Noirs'})</span>
                <span className="chip mono" style={{ color: arrowColor(0), borderColor: `${arrowColor(0)}66`, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: '50%', background: arrowColor(0), flexShrink: 0 }} />
                  {nextUci.slice(0, 2)} → {nextUci.slice(2, 4)}
                </span>
              </div>
              <strong className="mono" style={{ fontSize: 15 }}>
                Jouez {formatStepLabel(s.moveIndex, nextSan)}
              </strong>
              <span className="muted small">Suivez la flèche verte (ligne active) ou une flèche de variante ci-dessous.</span>
            </div>
          )}

          {/* Séquence pas-à-pas des coups de la ligne */}
          <div className="row wrap" style={{ gap: 4, marginBottom: 8 }} aria-label="Progression de la ligne">
            {s.lineSan.map((san, i) => {
              const played = i < s.game.moves.length;
              const isCurrent = i === s.moveIndex && !isFinished;
              const visible = played || s.mode === 'guided' || isFinished;
              return (
                <button
                  key={`${i}-${san}`}
                  type="button"
                  disabled={!played}
                  onClick={() => played && p.onGotoPly(i + 1)}
                  className={`chip mono ${isCurrent ? 'on' : ''}`}
                  style={{
                    minHeight: 22,
                    padding: '1px 7px',
                    cursor: played ? 'pointer' : 'default',
                    opacity: played ? 1 : isCurrent ? 1 : 0.65,
                    borderColor: isCurrent ? 'var(--accent)' : undefined,
                    color: isCurrent ? 'var(--accent-hi)' : undefined,
                  }}
                >
                  {visible ? formatStepLabel(i, san) : `${Math.floor(i / 2) + 1}${i % 2 === 0 ? '.' : '…'} ?`}
                </button>
              );
            })}
          </div>

          {s.status === 'wrong' && (
            <p className="note err" role="status">
              Coup joué : <strong className="mono">{s.lastWrongSan}</strong> — essayez un autre coup.
            </p>
          )}
          {s.mode === 'test' && s.hintLevel === 1 && p.hintSquare && canHint && (
            <p className="note" role="status">
              Indice : déplacez la pièce en <strong className="mono">{p.hintSquare}</strong>.
            </p>
          )}
          {s.status === 'completed' && (
            <p className="note ok" role="status">
              <Icon name="check" size={14} />
              {s.mode === 'guided'
                ? (p.continuations.length > 0
                    ? 'Ligne parcourue ! Choisissez une variante ci-dessous pour approfondir, ou passez en mode Test.'
                    : 'Ligne parcourue ! Passez en mode Test pour la mémoriser.')
                : s.mistakes === 0 && !s.usedHint
                  ? 'Parfait ! Ouverture maîtrisée sans erreur.'
                  : `Ligne terminée (${s.mistakes} erreur${s.mistakes > 1 ? 's' : ''}).`}
            </p>
          )}
          {s.status === 'exploring' && (
            <p className="note ok" role="status">
              Exploration libre (coup {s.game.moves.length}) — continuez aussi loin que vous le souhaitez.
            </p>
          )}
          {s.status === 'revealed' && (
            <p className="note" role="status">Ligne révélée. Relancez-la pour la rejouer de mémoire.</p>
          )}

          {/* Conseil moteur illimité (au-delà du livre ECO ou sur demande en mode Guidé) */}
          {s.mode === 'guided' && (
            <div className="comp-result" style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div className="row between">
                <span className="small muted">Conseil moteur (suite libre)</span>
                {p.hasAdvisorEngine ? (
                  <button type="button" className="small" disabled={p.engineHintLoading} onClick={p.onRequestEngineAdvice}>
                    {p.engineHintLoading ? 'Calcul…' : 'Conseiller'}
                  </button>
                ) : (
                  <button type="button" className="link small" onClick={p.onOpenSettings}>Paramètres</button>
                )}
              </div>
              {p.engineHint && engineBestSan ? (
                <>
                  <div className="row between">
                    <span className="row" style={{ gap: 6 }}>
                      {engineArrow && (
                        <span
                          aria-hidden="true"
                          title="Flèche du conseil moteur"
                          style={{ width: 8, height: 8, borderRadius: '50%', background: arrowColor(engineArrow.rank), flexShrink: 0 }}
                        />
                      )}
                      <strong className="mono">{engineBestSan}</strong>
                    </span>
                    <span className="chip mono">{formatScore(p.engineHint.score, p.engineHint.turn)}</span>
                    <button type="button" className="primary small" onClick={() => p.onPlayEngineMove(p.engineHint!.move)}>
                      Jouer ce coup
                    </button>
                  </div>
                  {engineSanLine.length > 1 && (
                    <span className="muted mono small truncate">{engineSanLine.join(' ')}</span>
                  )}
                </>
              ) : !p.hasAdvisorEngine ? (
                <span className="muted small">Ajoutez un moteur UCI (ex. Stockfish) pour prolonger le conseil au-delà du livre ECO.</span>
              ) : p.engineHintLoading ? (
                <span className="muted small">Analyse de la meilleure suite en cours…</span>
              ) : (
                <span className="muted small">Cliquez « Conseiller » ou sortez du livre ECO pour continuer avec le moteur.</span>
              )}
            </div>
          )}

          <div className="row wrap" style={{ marginTop: 8 }}>
            {canHint && s.mode === 'test' && (
              <button type="button" onClick={p.onHint}>
                {s.hintLevel === 0 ? 'Indice' : 'Montrer le coup'}
              </button>
            )}
            {canHint && (
              <button type="button" onClick={p.onReveal}>Voir la ligne</button>
            )}
            <button type="button" className={isFinished && s.mode === 'test' ? 'primary' : ''} onClick={p.onRetry}>
              <Icon name="reset" size={14} />Recommencer
            </button>
            {(isFinished || s.status === 'exploring') && (
              <button type="button" onClick={() => p.onPlayFromPosition(s.opening.pgn)}>
                <Icon name="play" size={14} />Jouer ici
              </button>
            )}
          </div>
        </section>
      )}

      {/* Panneau dédié aux variantes depuis la position affichée */}
      {s && (
        <section className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="row between">
            <h3 style={{ margin: 0 }}>Variantes ({p.continuations.length})</h3>
            {s.mode === 'guided' && (
              <label className="check small muted">
                <input
                  type="checkbox"
                  checked={p.showVariantArrows}
                  onChange={(e) => p.onToggleVariantArrows(e.target.checked)}
                />
                Flèches
              </label>
            )}
          </div>
          <span className="muted small" style={{ marginTop: -4 }}>
            Suite depuis cette position — cliquez pour bifurquer.
          </span>
          {s.mode === 'guided' && p.arrows.length > 0 && (
            <div className="row wrap" style={{ gap: 6 }} aria-label="Légende des flèches">
              {p.arrows.map((a) => {
                const moveId = `${a.from}${a.to}`;
                const color = arrowColor(a.rank);
                const isMainArrow = expectedAtViewPly?.slice(0, 4) === moveId;
                const matchedCont = p.continuations.find((c) => c.uci.slice(0, 4) === moveId);
                const isEngineArrow = !isMainArrow && !matchedCont && engineArrow?.from === a.from && engineArrow?.to === a.to;
                const role = isMainArrow ? 'Ligne active' : isEngineArrow ? 'Moteur' : 'Variante';
                const tooltip = matchedCont
                  ? `${a.label ?? moveId} (${role}) — ${matchedCont.opening.eco} ${matchedCont.opening.name}`
                  : `${a.label ?? moveId} (${role})`;
                return (
                  <span
                    key={`${moveId}-${a.rank}`}
                    className="chip mono"
                    title={tooltip}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      borderColor: `${color}66`,
                      color,
                    }}
                  >
                    <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: '50%', background: color, flexShrink: 0 }} />
                    <span>{a.label ?? `${a.from}→${a.to}`}</span>
                    <span className="muted" style={{ fontFamily: 'var(--font)', fontSize: 10 }}>{role}</span>
                  </span>
                );
              })}
            </div>
          )}
          {p.continuations.length === 0 ? (
            <p className="muted small" style={{ margin: 0 }}>
              Aucune sous-variante ECO supplémentaire après cette position. Revenez sur un coup précédent pour explorer d'autres branches.
            </p>
          ) : (
            <ul className="fs-list" aria-label="Variantes depuis cette position" style={{ maxHeight: 190 }}>
              {p.continuations.map((c) => {
                const isMain = expectedAtViewPly === c.uci;
                const arrow = s.mode === 'guided' ? arrowsByMove.get(c.uci.slice(0, 4)) : undefined;
                const color = arrow ? arrowColor(arrow.rank) : (isMain ? arrowColor(0) : undefined);
                return (
                  <li key={c.uci}>
                    <button
                      type="button"
                      className={`fs-item ${isMain ? 'on' : ''}`}
                      onClick={() => p.onSelectContinuation(c)}
                      title={`${c.san} — ${c.opening.eco} ${c.opening.name} (${c.openingCount} variantes)${isMain ? ' • Ligne active' : ''}`}
                    >
                      <span className="row" style={{ gap: 6, minWidth: 0, flex: 1 }}>
                        <span
                          className="chip mono"
                          style={color ? {
                            borderColor: `${color}88`,
                            color,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            flexShrink: 0,
                          } : { flexShrink: 0 }}
                        >
                          {color && (
                            <span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: '50%', background: color, flexShrink: 0 }} />
                          )}
                          {c.san}
                        </span>
                        <span className="truncate small">{c.opening.name}</span>
                      </span>
                      <span className="muted mono small" style={{ flexShrink: 0 }}>
                        {c.openingCount > 1 ? `${c.openingCount} var.` : c.opening.eco}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      <section className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="row between">
          <h3 style={{ margin: 0 }}>Catalogue ECO</h3>
          <span className="muted mono small">{p.candidates.length} affichées</span>
        </div>
        <span className="muted small" style={{ marginTop: -4 }}>
          Toutes les ouvertures — démarre une nouvelle ligne au coup 1.
        </span>

        <input
          type="search"
          value={p.filter.query}
          onChange={(e) => p.onFilterChange({ ...p.filter, query: e.target.value })}
          placeholder="Chercher (ex. Sicilian, B90, Caro-Kann)…"
          aria-label="Filtrer les ouvertures"
        />

        <div className="row wrap">
          <select
            aria-label="Volume ECO"
            value={p.filter.volume}
            onChange={(e) => p.onFilterChange({ ...p.filter, volume: e.target.value as OpeningTrainerFilter['volume'] })}
            style={{ flex: 1 }}
          >
            {VOLUMES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <select
            aria-label="Statut de révision"
            value={p.filter.status}
            onChange={(e) => p.onFilterChange({ ...p.filter, status: e.target.value as OpeningProgressFilter })}
            style={{ flex: 1 }}
          >
            <option value="all">Toutes</option>
            <option value="to-review">À réviser</option>
            <option value="mastered">Maîtrisées</option>
          </select>
        </div>

        <ul className="fs-list" role="listbox" aria-label="Ouvertures à apprendre" style={{ maxHeight: 200 }}>
          {p.candidates.map((o) => {
            const id = openingId(o);
            const active = p.currentOpeningId === id;
            const mastered = isOpeningMastered(p.progress.records[id]);
            return (
              <li key={id}>
                <button
                  type="button"
                  className={`fs-item ${active ? 'on' : ''}`}
                  onClick={() => p.onSelectOpening(o)}
                  title={`${o.eco} ${o.name} — ${o.pgn}`}
                >
                  <span className="row" style={{ gap: 6, minWidth: 0, flex: 1 }}>
                    <span className="chip mono">{o.eco}</span>
                    <span className="truncate small">{o.name}</span>
                  </span>
                  {mastered && <Icon name="check" size={14} />}
                </button>
              </li>
            );
          })}
          {p.candidates.length === 0 && (
            <li className="muted small" style={{ padding: '8px 10px' }}>Aucune ouverture dans ce filtre.</li>
          )}
        </ul>

        {p.progress.totalCompleted > 0 && (
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="link small"
              onClick={() => {
                if (window.confirm('Réinitialiser la progression d\'apprentissage des ouvertures ?')) p.onResetProgress();
              }}
            >
              Réinitialiser la progression
            </button>
          </div>
        )}
      </section>
    </>
  );
}
