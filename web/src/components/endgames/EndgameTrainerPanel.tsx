import { useState } from 'react';
import type { EngineConfig, UciScore } from '@rcg/shared';
import { pvToSan } from '../../domain/chessGame';
import {
  createCustomPreset,
  ENDGAME_GROUPS,
  ENDGAME_PRESETS,
  type EndgameGroupId,
  type EndgamePieceCode,
  type EndgamePreset,
  type MaterialSpec,
} from '../../domain/endgameCatalog';
import type {
  EndgameAssistMode,
  EndgameBlunder,
  EndgameProgress,
} from '../../domain/endgameSession';
import type {
  EndgameHint,
  EndgameSession,
  EndgameStrength,
} from '../../state/useEndgameTrainer';
import { Icon } from '../ui/Icon';
import styles from './EndgameTrainerPanel.module.css';

interface Props {
  engines: readonly EngineConfig[];
  group: EndgameGroupId;
  presetId: string;
  activePreset: EndgamePreset;
  customMaterial: MaterialSpec;
  defend: boolean;
  assistMode: EndgameAssistMode;
  blunderAlerts: boolean;
  strictSurvival?: boolean;
  dbMaxPieces?: 5 | 7;
  hasSyzygyConfigured?: boolean;
  strength: EndgameStrength;
  engineId: string | null;
  progress: EndgameProgress;
  session: EndgameSession | null;
  generating: boolean;
  opponentThinking: boolean;
  hintLoading: boolean;
  activeHint: EndgameHint | null;
  blunder: EndgameBlunder | null;
  claimState: { available: boolean; label: string };
  halfMoveClock: number;
  error: string | null;
  onDismissError: () => void;
  onSelectGroup: (g: EndgameGroupId) => void;
  onSelectPreset: (id: string) => void;
  onChangeCustomMaterial: (m: MaterialSpec) => void;
  onGenerateCustom: (preset: EndgamePreset) => void;
  onNewPosition: () => void;
  onChangeDefend: (v: boolean) => void;
  onChangeAssistMode: (m: EndgameAssistMode) => void;
  onChangeBlunderAlerts: (v: boolean) => void;
  onChangeStrictSurvival?: (v: boolean) => void;
  onChangeDbMaxPieces?: (n: 5 | 7) => void;
  onDrawFromDatabase?: (maxPieces: 5 | 7) => void;
  onChangeStrength: (s: EndgameStrength) => void;
  onChangeEngine: (id: string) => void;
  onRequestHint: () => void;
  onPlayMoveUci: (uci: string) => void;
  onUndo: () => void;
  onRetry: () => void;
  onClaimObjective: () => void;
  onResetProgress: () => void;
  onOpenEngines: () => void;
  onAnalyzeFen: (fen: string) => void;
}

const PIECE_TYPES: readonly { code: EndgamePieceCode; label: string; max: number }[] = [
  { code: 'q', label: 'D', max: 2 },
  { code: 'r', label: 'T', max: 2 },
  { code: 'b', label: 'F', max: 2 },
  { code: 'n', label: 'C', max: 2 },
  { code: 'p', label: 'P', max: 4 },
];

const STRENGTHS: readonly { value: EndgameStrength; label: string }[] = [
  { value: 'max', label: 'Force max' },
  { value: 2200, label: '2200 Elo' },
  { value: 1800, label: '1800 Elo' },
  { value: 1400, label: '1400 Elo' },
  { value: 1000, label: '1000 Elo' },
];

function formatScore(score: UciScore | undefined, turn: 'w' | 'b'): string {
  if (!score) return '';
  const sign = turn === 'w' ? 1 : -1;
  const v = score.value * sign;
  if (score.kind === 'mate') return `${v >= 0 ? '+' : '-'}M${Math.abs(v)}`;
  return `${v >= 0 ? '+' : ''}${(v / 100).toFixed(2)}`;
}

function adjustMaterial(
  spec: MaterialSpec,
  side: 'white' | 'black',
  piece: EndgamePieceCode,
  delta: 1 | -1,
  max: number,
): MaterialSpec {
  const list = [...spec[side]];
  const count = list.filter((p) => p === piece).length;
  if (delta === 1 && count < max) {
    list.push(piece);
  } else if (delta === -1 && count > 0) {
    const idx = list.lastIndexOf(piece);
    if (idx >= 0) list.splice(idx, 1);
  }
  return { ...spec, [side]: list };
}

export function EndgameTrainerPanel(p: Props) {
  const [guideOpen, setGuideOpen] = useState(true);
  const groupPresets = ENDGAME_PRESETS.filter((item) => item.group === p.group);
  const catRecord = p.progress.categories[p.activePreset.id];
  const s = p.session;
  const isFinished = Boolean(s && s.outcome !== 'in-progress');
  const fullMoves50 = Math.floor(p.halfMoveClock / 2);
  const hintLine = s && p.activeHint
    ? pvToSan(p.activeHint.fen, [...(p.activeHint.pv ?? [p.activeHint.move])], 4)
    : [];

  return (
    <>
      <section className="panel">
        <div className="row between" style={{ marginBottom: 8 }}>
          <div className="row" style={{ gap: 8, alignItems: 'center' }}>
            <h2 style={{ marginBottom: 0 }}>Finales</h2>
            {p.hasSyzygyConfigured ? (
              <span className="chip small mono" title="Tablebases Syzygy branchées sur Stockfish">
                Syzygy actif
              </span>
            ) : (
              <button
                type="button"
                className="small"
                onClick={p.onOpenEngines}
                title="Installer ou lier les tablebases Syzygy 3–5 pièces dans Moteurs"
              >
                Syzygy 3–5p…
              </button>
            )}
          </div>
          <button
            type="button"
            className="primary small"
            disabled={p.generating}
            onClick={p.onNewPosition}
          >
            <Icon name="reset" size={14} />
            {p.generating ? 'Tirage…' : 'Nouvelle position'}
          </button>
        </div>

        {p.onDrawFromDatabase && (
          <div className="row wrap" style={{ gap: 6, marginBottom: 8 }}>
            <button
              type="button"
              className="small"
              disabled={p.generating}
              onClick={() => p.onDrawFromDatabase!(p.dbMaxPieces ?? 5)}
              title="Extraire une finale réelle issue de la base .si5/.si4/.pgn ouverte"
            >
              <Icon name="database" size={13} /> Tirer une finale réelle (.si5)
            </button>
            {p.onChangeDbMaxPieces && (
              <select
                className="small"
                aria-label="Nombre maximal de pièces pour le tirage .si5"
                value={String(p.dbMaxPieces ?? 5)}
                onChange={(e) => p.onChangeDbMaxPieces!(Number(e.target.value) === 7 ? 7 : 5)}
              >
                <option value="5">3–5 pièces (Syzygy exact)</option>
                <option value="7">5–7 pièces (Pratique)</option>
              </select>
            )}
          </div>
        )}

        <div className="puzzle-stats">
          <div>
            <span className="muted small">Réussies</span>
            <strong className="mono">{p.progress.totalSolved}</strong>
          </div>
          <div>
            <span className="muted small">Sans aide</span>
            <strong className="mono">{p.progress.totalSolvedNoHelp}</strong>
          </div>
          <div>
            <span className="muted small">Série</span>
            <strong className="mono">
              {p.progress.streak} <span className="muted small">(max {p.progress.bestStreak})</span>
            </strong>
          </div>
        </div>

        {p.error && (
          <div className="note err" role="alert" style={{ marginTop: 8, display: 'flex', justifyContent: 'space-between', gap: 8 }}>
            <span>{p.error}</span>
            <button type="button" className="small" onClick={p.onDismissError} aria-label="Fermer">
              <Icon name="close" size={13} />
            </button>
          </div>
        )}

        {p.engines.length === 0 && (
          <div className="note" style={{ marginTop: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span className="small">Aucun moteur UCI configuré : jeu libre manuel (ajoutez un moteur pour l’adversaire et les conseils).</span>
            <button type="button" className="small" onClick={p.onOpenEngines}>Moteurs</button>
          </div>
        )}

        <div className={styles.groupTabs} style={{ marginTop: 10 }} role="tablist" aria-label="Catégories de finales">
          {ENDGAME_GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              role="tab"
              aria-selected={p.group === g.id}
              className={`${styles.groupTab} ${p.group === g.id ? styles.groupTabActive : ''}`}
              onClick={() => p.onSelectGroup(g.id)}
            >
              {g.label}
            </button>
          ))}
        </div>

        {p.group !== 'custom' ? (
          <div className={styles.presetGrid}>
            {groupPresets.map((item) => {
              const rec = p.progress.categories[item.id];
              const isSelected = p.presetId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`${styles.presetBtn} ${isSelected ? styles.presetBtnActive : ''}`}
                  onClick={() => p.onSelectPreset(item.id)}
                >
                  <span className={styles.presetTitle}>{item.name}</span>
                  <span className={styles.presetMeta}>
                    <span>{item.shortLabel}</span>
                    <span>{rec ? <span className="row" style={{ gap: 3 }}>{rec.solved} <Icon name="check" size={12} /></span> : '—'}</span>
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className={styles.customBuilder}>
            {(['white', 'black'] as const).map((side) => (
              <div key={side} className={styles.customRow}>
                <span className="small muted">{side === 'white' ? 'Blancs (R+)' : 'Noirs (R+)'}</span>
                <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
                  {PIECE_TYPES.map((pt) => {
                    const cnt = p.customMaterial[side].filter((c) => c === pt.code).length;
                    return (
                      <span key={pt.code} className={styles.pieceCounter}>
                        <span className="mono">{pt.label}</span>
                        <button
                          type="button"
                          disabled={cnt === 0}
                          aria-label={`Retirer ${pt.label} ${side === 'white' ? 'Blancs' : 'Noirs'}`}
                          onClick={() => p.onChangeCustomMaterial(adjustMaterial(p.customMaterial, side, pt.code, -1, pt.max))}
                        >
                          −
                        </button>
                        <span className="mono">{cnt}</span>
                        <button
                          type="button"
                          disabled={cnt >= pt.max}
                          aria-label={`Ajouter ${pt.label} ${side === 'white' ? 'Blancs' : 'Noirs'}`}
                          onClick={() => p.onChangeCustomMaterial(adjustMaterial(p.customMaterial, side, pt.code, 1, pt.max))}
                        >
                          +
                        </button>
                      </span>
                    );
                  })}
                </div>
              </div>
            ))}
            <button
              type="button"
              className="primary small"
              disabled={p.generating || (p.customMaterial.white.length === 0 && p.customMaterial.black.length === 0)}
              onClick={() => p.onGenerateCustom(createCustomPreset(p.customMaterial))}
            >
              Générer cette finale au hasard
            </button>
          </div>
        )}

        <div className={styles.controlStack}>
          {p.activePreset.canDefend && (
            <div>
              <span className="muted small" style={{ display: 'block', marginBottom: 4 }}>Rôle</span>
              <div className={styles.segmentedTwo}>
                <button
                  type="button"
                  className={`${styles.segBtn} ${!p.defend ? styles.segBtnActive : ''}`}
                  onClick={() => p.onChangeDefend(false)}
                >
                  Attaque (gagner)
                </button>
                <button
                  type="button"
                  className={`${styles.segBtn} ${p.defend ? styles.segBtnActive : ''}`}
                  onClick={() => p.onChangeDefend(true)}
                >
                  Défense (tenir la nulle)
                </button>
              </div>
            </div>
          )}

          <div>
            <span className="muted small" style={{ display: 'block', marginBottom: 4 }}>Conseils du programme</span>
            <div className={styles.segmented}>
              {([
                ['none', 'Sans aide'],
                ['on-demand', 'À la demande'],
                ['guided', 'Guidé'],
              ] as const).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  className={`${styles.segBtn} ${p.assistMode === val ? styles.segBtnActive : ''}`}
                  onClick={() => p.onChangeAssistMode(val)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {p.engines.length > 0 && (
            <div className="row" style={{ gap: 6 }}>
              <label style={{ flex: 1, minWidth: 0 }}>
                <span className="muted small">Moteur</span>
                <select
                  value={p.engineId ?? ''}
                  onChange={(e) => p.onChangeEngine(e.target.value)}
                >
                  {p.engines.map((eng) => (
                    <option key={eng.id} value={eng.id}>{eng.name}</option>
                  ))}
                </select>
              </label>
              <label style={{ flex: 1, minWidth: 0 }}>
                <span className="muted small">Niveau adverse</span>
                <select
                  value={String(p.strength)}
                  onChange={(e) => {
                    const v = e.target.value;
                    p.onChangeStrength(v === 'max' ? 'max' : (Number(v) as EndgameStrength));
                  }}
                >
                  {STRENGTHS.map((st) => (
                    <option key={String(st.value)} value={String(st.value)}>{st.label}</option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {p.engines.length > 0 && (
            <>
              <label className={styles.inlineCheck}>
                <input
                  type="checkbox"
                  checked={p.blunderAlerts}
                  onChange={(e) => p.onChangeBlunderAlerts(e.target.checked)}
                />
                <span>Alerte si un coup lâche le gain ou la nulle</span>
              </label>
              {p.onChangeStrictSurvival && (
                <label className={styles.inlineCheck}>
                  <input
                    type="checkbox"
                    checked={Boolean(p.strictSurvival)}
                    onChange={(e) => p.onChangeStrictSurvival!(e.target.checked)}
                  />
                  <span>Mode survie Syzygy / WDL (retour immédiat au coup fautif)</span>
                </label>
              )}
            </>
          )}
        </div>
      </section>

      {s && (
        <section className="panel">
          <div className="row between">
            <h2 style={{ marginBottom: 0 }}>{s.preset.name}</h2>
            <span className="chip">{s.goal === 'win' ? 'Objectif : Gain' : 'Objectif : Nulle'}</span>
          </div>

          <div className={styles.metricsRow}>
            <span>Coups joués : <strong className="mono">{s.playerMoves}</strong></span>
            <span>Règle 50 coups : <strong className="mono">{fullMoves50} / 50</strong></span>
            <span>
              {s.source === 'database'
                ? 'Base .si5'
                : s.source === 'classic'
                  ? 'Classique'
                  : 'Aléatoire'}
            </span>
          </div>

          {catRecord && (
            <div className={styles.metricsRow}>
              <span>Catégorie : <strong className="mono">{catRecord.solved}/{catRecord.attempts}</strong> ({catRecord.solvedNoHelp} sans aide)</span>
              {catRecord.bestMoves !== null && <span>Record : <strong className="mono">{catRecord.bestMoves} coups</strong></span>}
            </div>
          )}

          {p.blunder && !isFinished && (
            <div className={styles.blunderBox} role="status">
              <div className="row between">
                <strong>
                  {p.blunder.autoRewound
                    ? `Coup fautif annulé (${p.blunder.playedSan})`
                    : `Attention : ${p.blunder.playedSan}`}
                </strong>
                {!p.blunder.autoRewound && (
                  <button type="button" className="small" onClick={p.onUndo}>
                    <Icon name="undo" size={13} />Annuler et réessayer
                  </button>
                )}
              </div>
              <span className="small">
                {p.blunder.reason}
                {p.blunder.autoRewound
                  ? ' — position réinitialisée au coup fautif : trouvez la suite qui maintient le verdict théorique.'
                  : ''}
              </span>
              {p.assistMode !== 'none' && p.blunder.bestSan && (
                <span className="small muted">Meilleur coup : <strong className="mono">{p.blunder.bestSan}</strong></span>
              )}
            </div>
          )}

          {p.claimState.available && !isFinished && (
            <div className={styles.claimBox} role="status">
              <span className="small"><strong>{p.claimState.label}</strong> — continuer ou valider ?</span>
              <button type="button" className="primary small" onClick={p.onClaimObjective}>
                <Icon name="check" size={13} />Objectif atteint
              </button>
            </div>
          )}

          {isFinished && (
            <div
              className={`${styles.outcomeBox} ${
                s.outcome === 'won' || s.outcome === 'claimed'
                  ? styles.outcomeWon
                  : s.outcome === 'lost'
                    ? styles.outcomeLost
                    : ''
              }`}
              role="status"
            >
              <strong>
                {s.outcome === 'won' && (s.goal === 'win' ? 'Finale réussie !' : 'Nulle défensive réussie !')}
                {s.outcome === 'claimed' && 'Objectif atteint !'}
                {s.outcome === 'drawn' && 'Partie nulle (gain manqué)'}
                {s.outcome === 'lost' && 'Finale perdue'}
              </strong>
              <span className="small muted">
                Résolue en {s.playerMoves} coup{s.playerMoves > 1 ? 's' : ''}{s.usedHelp ? ' (avec aide)' : ' (sans aide)'}.
              </span>
              <div className="row" style={{ gap: 6, marginTop: 2 }}>
                <button type="button" className="primary small" onClick={p.onNewPosition}>
                  Position suivante
                </button>
                <button type="button" className="small" onClick={p.onRetry}>
                  Rejouer celle-ci
                </button>
              </div>
            </div>
          )}

          {p.assistMode !== 'none' && p.activeHint && !isFinished && (
            <div className={styles.hintCard}>
              <div className="row between">
                <span className="small">
                  Conseil : <strong className="mono">{p.activeHint.san}</strong>
                  {p.activeHint.score && (
                    <span className="muted mono" style={{ marginLeft: 6 }}>
                      ({formatScore(p.activeHint.score, p.activeHint.turn)})
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  className="small"
                  onClick={() => p.onPlayMoveUci(p.activeHint!.move)}
                >
                  Jouer ce coup
                </button>
              </div>
              {hintLine.length > 1 && (
                <span className="muted small mono">{hintLine.join(' ')}</span>
              )}
            </div>
          )}

          <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
            {p.assistMode === 'on-demand' && p.engines.length > 0 && !isFinished && (
              <button
                type="button"
                className="small"
                disabled={p.hintLoading || p.opponentThinking}
                onClick={p.onRequestHint}
              >
                <Icon name="arrows" size={14} />
                {p.hintLoading ? 'Calcul…' : 'Indice'}
              </button>
            )}
            <button
              type="button"
              className="small"
              disabled={s.game.moves.length === 0}
              onClick={p.onUndo}
            >
              <Icon name="undo" size={14} />Annuler
            </button>
            <button type="button" className="small" onClick={p.onRetry}>
              <Icon name="reset" size={14} />Recommencer
            </button>
            <button type="button" className="small" onClick={() => p.onAnalyzeFen(s.startFen)}>
              Ouvrir en Partie
            </button>
          </div>
        </section>
      )}

      <section className="panel">
        <div className="row between">
          <h2 style={{ marginBottom: 0 }}>Fiche méthode</h2>
          <button
            type="button"
            className="small"
            onClick={() => setGuideOpen((o) => !o)}
            aria-expanded={guideOpen}
          >
            <Icon name={guideOpen ? 'chevronUp' : 'chevronDown'} size={14} />
            {guideOpen ? 'Masquer' : 'Afficher'}
          </button>
        </div>

        {guideOpen && (
          <div style={{ marginTop: 8 }}>
            <p className="small" style={{ margin: 0 }}>{p.activePreset.guide.summary}</p>
            <h3 style={{ marginTop: 10 }}>Principes clés</h3>
            <ul className={styles.guideList}>
              {p.activePreset.guide.principles.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
            <h3 style={{ marginTop: 10 }}>Pièges à éviter</h3>
            <ul className={styles.guideList}>
              {p.activePreset.guide.pitfalls.map((pit) => (
                <li key={pit}>{pit}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="row between" style={{ marginTop: 12 }}>
          <span className="muted small">Progression sauvegardée localement</span>
          <button type="button" className="small" onClick={p.onResetProgress}>Réinitialiser</button>
        </div>
      </section>
    </>
  );
}
