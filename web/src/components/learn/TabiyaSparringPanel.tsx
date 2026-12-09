import type {
  EngineConfig,
  HumanCriticalNode,
  HumanOpeningMoveStat,
  HumanOpeningPositionNode,
  HumanOpeningTreeResponse,
  PieceColor,
} from '@rcg/shared';
import type { GameState, GameStatus } from '../../domain/chessGame';
import { TABIYA_CATALOG, type TabiyaDefinition } from '../../domain/learn/tabiyaCatalog';
import {
  ELO_BAND_RANGES,
  type EloBandPreset,
  type SparringStrength,
  type SparringSubMode,
} from '../../state/useTabiyaSparring';
import { Icon } from '../ui/Icon';
import styles from './LearnHub.module.css';

const STRENGTH_OPTIONS: readonly { value: SparringStrength; label: string }[] = [
  { value: 1200, label: '1200 Elo' },
  { value: 1500, label: '1500 Elo' },
  { value: 1800, label: '1800 Elo' },
  { value: 2100, label: '2100 Elo' },
  { value: 'max', label: 'Max' },
];

const ELO_BAND_IDS: readonly EloBandPreset[] = ['1200-1600', '1400-1900', '1800-2200', '2200+'];

interface Props {
  engines: readonly EngineConfig[];
  subMode: SparringSubMode;
  onSubModeChange: (m: SparringSubMode) => void;
  activeTabiya: TabiyaDefinition;
  playerColor: PieceColor;
  strength: SparringStrength;
  onStrengthChange: (s: SparringStrength) => void;
  engineId: string | null;
  onEngineChange: (id: string) => void;
  showStructureHighlights: boolean;
  onShowStructureHighlightsChange: (v: boolean) => void;
  game: GameState;
  status: GameStatus;
  engineThinking: boolean;
  sideSwap: { plyBeforeSwap: number; originalColor: PieceColor; remainingMoves: number } | null;
  error: string | null;
  drawingFromDb: boolean;
  dbSourceNote: string | null;
  eloBand: EloBandPreset;
  onEloBandChange: (b: EloBandPreset) => void;
  ecoFilter: string;
  onEcoFilterChange: (v: string) => void;
  compilingTree: boolean;
  humanTree: HumanOpeningTreeResponse | null;
  currentHumanNode: HumanOpeningPositionNode | null;
  lastHumanMoveInfo: HumanOpeningMoveStat | null;
  outOfTheoryMove: number | null;
  onSelectTabiya: (id: string, side?: PieceColor) => void;
  onStartNewSide: (side: PieceColor) => void;
  onDrawRealTabiyaFromDb: () => void;
  onCompileHumanTree: (side: PieceColor) => void;
  onJumpToCriticalNode: (node: HumanCriticalNode) => void;
  onStartSideSwap: () => void;
  onResumeOriginalSide: () => void;
  onRewindBeforeSideSwap: () => void;
  onDismissError: () => void;
  onOpenDatabases: () => void;
  onOpenEngines: () => void;
}

export function TabiyaSparringPanel({
  engines,
  subMode,
  onSubModeChange,
  activeTabiya,
  playerColor,
  strength,
  onStrengthChange,
  engineId,
  onEngineChange,
  showStructureHighlights,
  onShowStructureHighlightsChange,
  game,
  status,
  engineThinking,
  sideSwap,
  error,
  drawingFromDb,
  dbSourceNote,
  eloBand,
  onEloBandChange,
  ecoFilter,
  onEcoFilterChange,
  compilingTree,
  humanTree,
  currentHumanNode,
  lastHumanMoveInfo,
  outOfTheoryMove,
  onSelectTabiya,
  onStartNewSide,
  onDrawRealTabiyaFromDb,
  onCompileHumanTree,
  onJumpToCriticalNode,
  onStartSideSwap,
  onResumeOriginalSide,
  onRewindBeforeSideSwap,
  onDismissError,
  onOpenDatabases,
  onOpenEngines,
}: Props) {
  return (
    <section className={`panel ${styles.card}`} aria-label="Tabiyas et théorie humaine">
      <div className={styles.headerRow}>
        <h2>Tabiyas &amp; Bases Vivantes</h2>
        <div className="seg" role="tablist" aria-label="Sous-atelier Tabiyas">
          <button
            type="button"
            role="tab"
            aria-selected={subMode === 'tabiya'}
            className={subMode === 'tabiya' ? 'on' : ''}
            onClick={() => onSubModeChange('tabiya')}
          >
            Structures (12)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subMode === 'human-theory'}
            className={subMode === 'human-theory' ? 'on' : ''}
            onClick={() => onSubModeChange('human-theory')}
          >
            Théorie humaine (.si5)
          </button>
        </div>
      </div>

      {error && (
        <div className="note err row spread" role="alert">
          <span className="small">{error}</span>
          <div className="row" style={{ gap: 6 }}>
            <button type="button" className="small" onClick={onOpenDatabases}>
              Ouvrir Bases
            </button>
            <button type="button" onClick={onDismissError} aria-label="Fermer">
              <Icon name="close" size={14} />
            </button>
          </div>
        </div>
      )}

      {engines.length === 0 && (
        <div className="note row spread">
          <span className="small">Configurez un moteur UCI pour jouer le sparring après l’ouverture.</span>
          <button type="button" className="small primary" onClick={onOpenEngines}>
            Moteurs
          </button>
        </div>
      )}

      {/* Réglages adversaire communs */}
      <div className="row wrap" style={{ gap: 6 }}>
        <select
          className="small"
          aria-label="Moteur de sparring"
          value={engineId ?? ''}
          onChange={(e) => onEngineChange(e.target.value)}
          style={{ flex: 1, minWidth: 130 }}
        >
          {engines.map((eng) => (
            <option key={eng.id} value={eng.id}>
              {eng.name}
            </option>
          ))}
        </select>
        <select
          className="small"
          aria-label="Force du sparring"
          value={String(strength)}
          onChange={(e) =>
            onStrengthChange(e.target.value === 'max' ? 'max' : (Number(e.target.value) as SparringStrength))
          }
        >
          {STRENGTH_OPTIONS.map((opt) => (
            <option key={String(opt.value)} value={String(opt.value)}>
              {opt.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={`small ${playerColor === 'w' ? 'primary' : ''}`}
          onClick={() => onStartNewSide('w')}
          title="Jouer avec les Blancs"
        >
          Blancs
        </button>
        <button
          type="button"
          className={`small ${playerColor === 'b' ? 'primary' : ''}`}
          onClick={() => onStartNewSide('b')}
          title="Jouer avec les Noirs"
        >
          Noirs
        </button>
      </div>

      {/* Bandeau d'inversion de camp temporaire */}
      {sideSwap ? (
        <div className={styles.sectionBox} role="status">
          <div className={styles.headerRow}>
            <strong className="small">
              Camp inversé — vous défendez face à votre propre position
            </strong>
            <span className={`${styles.badge} ${styles.badgeWarn}`}>
              {sideSwap.remainingMoves > 0
                ? `${sideSwap.remainingMoves} coup${sideSwap.remainingMoves > 1 ? 's' : ''} restant${sideSwap.remainingMoves > 1 ? 's' : ''}`
                : 'Observation terminée'}
            </span>
          </div>
          <p className="small muted" style={{ margin: 0 }}>
            Observez comment le moteur exploite ou défend le camp{' '}
            {sideSwap.originalColor === 'w' ? 'blanc' : 'noir'}, puis reprenez votre camp ou rembobinez pour appliquer le plan vu.
          </p>
          <div className={styles.actionBar}>
            <button type="button" className="small primary" onClick={onRewindBeforeSideSwap}>
              <Icon name="undo" size={13} /> Rembobiner &amp; appliquer le plan
            </button>
            <button type="button" className="small" onClick={onResumeOriginalSide}>
              Reprendre mon camp ici
            </button>
          </div>
        </div>
      ) : (
        status.result === '*' &&
        engines.length > 0 && (
          <div className="row spread wrap" style={{ gap: 6 }}>
            <span className="small muted">
              {engineThinking
                ? 'Le moteur réfléchit…'
                : `Coup ${Math.floor(game.ply / 2) + 1} · à vous (${playerColor === 'w' ? 'Blancs' : 'Noirs'})`}
            </span>
            <button
              type="button"
              className="small"
              disabled={engineThinking}
              onClick={onStartSideSwap}
              title="Échanger les couleurs pendant 4 coups pour voir comment le moteur joue votre position"
            >
              <Icon name="flip" size={13} /> Échanger les camps (4 coups)
            </button>
          </div>
        )
      )}

      {status.result !== '*' && (
        <div className="note row spread" role="status">
          <span className="small">
            Fin de sparring : <strong className="mono">{status.result}</strong>
          </span>
          <button type="button" className="small primary" onClick={() => onStartNewSide(playerColor)}>
            Relancer
          </button>
        </div>
      )}

      {subMode === 'tabiya' ? (
        <>
          <div className="row spread wrap" style={{ gap: 6 }}>
            <select
              aria-label="Choisir une structure de pions (Tabiya)"
              value={activeTabiya.id}
              onChange={(e) => onSelectTabiya(e.target.value)}
              style={{ flex: 1, minWidth: 180 }}
            >
              {TABIYA_CATALOG.map((t) => (
                <option key={t.id} value={t.id}>
                  [{t.ecoCode}] {t.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="small"
              disabled={drawingFromDb}
              onClick={onDrawRealTabiyaFromDb}
              title="Extraire le 12e coup d’une vraie partie de votre base .si5 dans cette famille ECO"
            >
              <Icon name="database" size={13} /> {drawingFromDb ? 'Tirage…' : 'Tirer de la base'}
            </button>
          </div>

          {dbSourceNote && <p className="note small" style={{ margin: 0 }}>{dbSourceNote}</p>}

          <div className={styles.sectionBox}>
            <div className={styles.headerRow}>
              <strong>{activeTabiya.name}</strong>
              <span className={styles.badge}>{activeTabiya.ecoCode}</span>
            </div>
            <span className="small muted">{activeTabiya.subtitle}</span>
            <p className={styles.prose} style={{ margin: 0 }}>
              {activeTabiya.summary}
            </p>
            <label className="check small">
              <input
                type="checkbox"
                checked={showStructureHighlights}
                onChange={(e) => onShowStructureHighlightsChange(e.target.checked)}
              />
              <span>Afficher les cases clés de la structure au départ</span>
            </label>
          </div>

          <div className={styles.sectionBox}>
            <strong className="small">Plans stratégiques des Blancs</strong>
            <ul className={styles.bulletList}>
              {activeTabiya.whitePlans.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <div className={styles.divider} />
            <strong className="small">Plans stratégiques des Noirs</strong>
            <ul className={styles.bulletList}>
              {activeTabiya.blackPlans.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <span className="small muted">
              Adversaire conseillé : <strong>{activeTabiya.recommendedOpponent}</strong>
            </span>
          </div>
        </>
      ) : (
        <>
          <div className={styles.sectionBox}>
            <div className={styles.headerRow}>
              <strong className="small">Fréquences humaines de la base ouverte</strong>
              {outOfTheoryMove !== null ? (
                <span className={`${styles.badge} ${styles.badgeWarn}`}>
                  Hors théorie (coup {outOfTheoryMove})
                </span>
              ) : humanTree ? (
                <span className={`${styles.badge} ${styles.badgeOk}`}>En théorie</span>
              ) : null}
            </div>
            <div className="row wrap" style={{ gap: 6 }}>
              <select
                className="small"
                aria-label="Tranche Elo humaine"
                value={eloBand}
                onChange={(e) => onEloBandChange(e.target.value as EloBandPreset)}
                style={{ flex: 1, minWidth: 150 }}
              >
                {ELO_BAND_IDS.map((id) => (
                  <option key={id} value={id}>
                    {ELO_BAND_RANGES[id].label}
                  </option>
                ))}
              </select>
              <input
                className="small"
                aria-label="Préfixe ECO optionnel"
                placeholder="ECO (ex: B90, C50)"
                value={ecoFilter}
                onChange={(e) => onEcoFilterChange(e.target.value.toUpperCase())}
                style={{ width: 120 }}
              />
              <button
                type="button"
                className="small primary"
                disabled={compilingTree}
                onClick={() => onCompileHumanTree(playerColor)}
              >
                <Icon name="sparkles" size={13} />{' '}
                {compilingTree ? 'Compilation…' : 'Lancer sur la base'}
              </button>
            </div>
            <p className="small muted" style={{ margin: 0 }}>
              Tant que la position figure dans la tranche Elo choisie, l’adversaire joue selon les fréquences humaines réelles. Dès la sortie de l’arbre, le moteur prend le relais.
            </p>
          </div>

          {humanTree && (
            <div className={styles.metricGrid}>
              <div className={styles.metricCell}>
                <span className={styles.metricLabel}>Parties analysées</span>
                <span className={styles.metricValue}>
                  {humanTree.sampledGames.toLocaleString('fr-FR')}
                </span>
              </div>
              <div className={styles.metricCell}>
                <span className={styles.metricLabel}>Positions</span>
                <span className={styles.metricValue}>
                  {Object.values(humanTree.positions).length.toLocaleString('fr-FR')}
                </span>
              </div>
              <div className={styles.metricCell}>
                <span className={styles.metricLabel}>Nœuds critiques</span>
                <span className={styles.metricValue}>{humanTree.criticalNodes.length}</span>
              </div>
            </div>
          )}

          {lastHumanMoveInfo && outOfTheoryMove === null && (
            <p className="note small" style={{ margin: 0 }}>
              Dernier coup humain tiré :{' '}
              <strong className="mono">{lastHumanMoveInfo.san ?? lastHumanMoveInfo.uci}</strong> (joué{' '}
              <strong className="mono">{lastHumanMoveInfo.sharePct} %</strong> du temps,{' '}
              <span className="mono">{lastHumanMoveInfo.games}</span> parties).
            </p>
          )}

          {currentHumanNode && currentHumanNode.moves.length > 0 && (
            <div className={styles.sectionBox}>
              <div className={styles.headerRow}>
                <strong className="small">Coups joués ici dans la base</strong>
                <span className="small muted mono">{currentHumanNode.totalGames} parties</span>
              </div>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Coup</th>
                    <th>Fréquence</th>
                    <th>Score du camp</th>
                    <th>Parties</th>
                  </tr>
                </thead>
                <tbody>
                  {currentHumanNode.moves.slice(0, 5).map((mv) => (
                    <tr key={mv.uci}>
                      <td className="mono">
                        <strong>{mv.san ?? mv.uci}</strong>
                      </td>
                      <td>{mv.sharePct} %</td>
                      <td>{mv.scoreForMoverPct} %</td>
                      <td>{mv.games}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {humanTree && humanTree.criticalNodes.length > 0 && (
            <div className={styles.sectionBox}>
              <div className={styles.headerRow}>
                <strong className="small">Détecteur de nœuds critiques</strong>
                <span className="small muted">Chute ≥ 15 % sur le 2e choix populaire</span>
              </div>
              <div className={styles.list}>
                {humanTree.criticalNodes.slice(0, 12).map((cn) => (
                  <button
                    key={`${cn.fenKey}-${cn.bestPopularMove.uci}`}
                    type="button"
                    className={styles.listItem}
                    onClick={() => onJumpToCriticalNode(cn)}
                  >
                    <div className={styles.itemMain}>
                      <span className={styles.itemTitle}>
                        Pli {cn.ply + 1} ({cn.turn === 'w' ? 'Blancs' : 'Noirs'}) ·{' '}
                        {cn.bestPopularMove.san ?? cn.bestPopularMove.uci} vs piège{' '}
                        {cn.trapSecondMove.san ?? cn.trapSecondMove.uci}
                      </span>
                      <span className={styles.itemSub}>
                        {cn.bestPopularMove.san ?? cn.bestPopularMove.uci} ({cn.bestPopularMove.sharePct} % joué) vs{' '}
                        {cn.trapSecondMove.san ?? cn.trapSecondMove.uci} ({cn.trapSecondMove.sharePct} % joué) ·{' '}
                        {cn.totalGames} parties
                      </span>
                    </div>
                    <span className={`${styles.badge} ${styles.badgeErr}`}>
                      −{cn.scoreDropPct} %
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
