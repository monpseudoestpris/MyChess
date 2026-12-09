import type { PieceColor, PieceType } from '@rcg/shared';
import {
  CALCULATION_STUDIES,
  type BlindCalculationGrade,
  type CalculationStudy,
  type ImaginedPly,
  type VirtualPositionSnapshot,
} from '../../domain/learn/blindCalculation';
import type { BlindCalcStats, CalcInputStage } from '../../state/useBlindCalculation';
import { Icon } from '../ui/Icon';
import styles from './LearnHub.module.css';

const PIECE_FILTERS: readonly { type: PieceType; label: string }[] = [
  { type: 'p', label: 'Pion' },
  { type: 'n', label: 'Cavalier' },
  { type: 'b', label: 'Fou' },
  { type: 'r', label: 'Tour' },
  { type: 'q', label: 'Dame' },
  { type: 'k', label: 'Roi' },
];

interface Props {
  study: CalculationStudy;
  studyIdx: number;
  isCustom: boolean;
  activeTitle: string;
  activePrompt: string;
  playerColor: PieceColor;
  targetPlies: 3 | 4;
  requireCandidates: boolean;
  inputStage: CalcInputStage;
  candidateChips: readonly { uci: string; san: string }[];
  imaginedPlies: readonly ImaginedPly[];
  virtualSnap: VirtualPositionSnapshot;
  pieceFilter: PieceType | null;
  sanInput: string;
  inputError: string | null;
  verifying: boolean;
  hasEngine: boolean;
  grade: BlindCalculationGrade | null;
  replayPly: number | null;
  drawingDb: boolean;
  stats: BlindCalcStats;
  onSelectStudy: (idx: number) => void;
  onNextStudy: () => void;
  onDrawFromDb: () => void;
  onImportCurrentGame: () => void;
  onTargetPliesChange: (n: 3 | 4) => void;
  onRequireCandidatesChange: (v: boolean) => void;
  onInputStageChange: (s: CalcInputStage) => void;
  onRemoveCandidate: (uci: string) => void;
  onStartLineWithCandidate: (uci: string) => void;
  onPieceFilterChange: (pt: PieceType | null) => void;
  onPickVirtualMove: (uci: string) => void;
  onSanInputChange: (v: string) => void;
  onSubmitSanText: () => void;
  onPopLastPly: () => void;
  onResetCurrent: () => void;
  onSubmitCalculation: () => void;
  onReplayPlyChange: (ply: number | null) => void;
  onDismissError: () => void;
  onOpenEngines: () => void;
}

export function BlindCalculationPanel({
  study,
  studyIdx,
  isCustom,
  activeTitle,
  activePrompt,
  playerColor,
  targetPlies,
  requireCandidates,
  inputStage,
  candidateChips,
  imaginedPlies,
  virtualSnap,
  pieceFilter,
  sanInput,
  inputError,
  verifying,
  hasEngine,
  grade,
  replayPly,
  drawingDb,
  stats,
  onSelectStudy,
  onNextStudy,
  onDrawFromDb,
  onImportCurrentGame,
  onTargetPliesChange,
  onRequireCandidatesChange,
  onInputStageChange,
  onRemoveCandidate,
  onStartLineWithCandidate,
  onPieceFilterChange,
  onPickVirtualMove,
  onSanInputChange,
  onSubmitSanText,
  onPopLastPly,
  onResetCurrent,
  onSubmitCalculation,
  onReplayPlyChange,
  onDismissError,
  onOpenEngines,
}: Props) {
  const filteredVirtualMoves = pieceFilter
    ? virtualSnap.legalMoves.filter((m) => m.piece === pieceFilter)
    : [];

  const candHitRate =
    stats.candidateTrials > 0 ? Math.round((stats.candidateHits / stats.candidateTrials) * 100) : null;

  const readyToValidate =
    imaginedPlies.length > 0 && (imaginedPlies.length >= targetPlies || virtualSnap.isGameOver);

  return (
    <section className={`panel ${styles.card}`} aria-label="Calcul sans bouger les pièces">
      <div className={styles.headerRow}>
        <h2>Calcul à l’aveugle</h2>
        <div className="row" style={{ gap: 6 }}>
          <button
            type="button"
            className="small"
            disabled={drawingDb}
            onClick={onDrawFromDb}
            title="Extraire un milieu de jeu réel depuis la base ouverte (.si5/.si4/.pgn)"
          >
            <Icon name="database" size={13} /> {drawingDb ? 'Tirage…' : 'Base .si5'}
          </button>
          <button
            type="button"
            className="small"
            onClick={onImportCurrentGame}
            title="Calculer sur la position de votre partie en cours"
          >
            Partie en cours
          </button>
        </div>
      </div>

      {/* Métriques de discipline de calcul */}
      <div className={styles.metricGrid}>
        <div className={styles.metricCell}>
          <span className={styles.metricLabel}>Calculs parfaits</span>
          <span className={styles.metricValue}>
            {stats.masterCount}/{stats.attempts}
          </span>
        </div>
        <div className={styles.metricCell}>
          <span className={styles.metricLabel}>Bon coup ∈ candidats</span>
          <span className={styles.metricValue}>
            {candHitRate !== null ? `${candHitRate} %` : '—'}
          </span>
        </div>
        <div className={styles.metricCell}>
          <span className={styles.metricLabel}>Profondeur</span>
          <div className="seg" style={{ alignSelf: 'flex-start' }}>
            <button
              type="button"
              className={targetPlies === 3 ? 'on' : ''}
              disabled={Boolean(grade) || verifying}
              onClick={() => onTargetPliesChange(3)}
            >
              3 plis
            </button>
            <button
              type="button"
              className={targetPlies === 4 ? 'on' : ''}
              disabled={Boolean(grade) || verifying}
              onClick={() => onTargetPliesChange(4)}
            >
              4 plis
            </button>
          </div>
        </div>
      </div>

      {!hasEngine && (
        <div className="note row spread">
          <span className="small">
            Ajoutez Stockfish pour faire évaluer toute variante libre et détecter le « hope chess ».
          </span>
          <button type="button" className="small primary" onClick={onOpenEngines}>
            Moteurs
          </button>
        </div>
      )}

      {inputError && (
        <div className="note err row spread" role="alert">
          <span className="small">{inputError}</span>
          <button type="button" onClick={onDismissError} aria-label="Fermer">
            <Icon name="close" size={14} />
          </button>
        </div>
      )}

      {/* Sélecteur d'étude curatée */}
      <div className="row spread wrap" style={{ gap: 6 }}>
        <select
          aria-label="Étude de calcul"
          value={isCustom ? 'custom' : String(studyIdx)}
          onChange={(e) => {
            if (e.target.value !== 'custom') onSelectStudy(Number(e.target.value));
          }}
          style={{ flex: 1, minWidth: 190 }}
        >
          {isCustom && <option value="custom">[Position libre] {activeTitle}</option>}
          {CALCULATION_STUDIES.map((st, i) => (
            <option key={st.id} value={String(i)}>
              {i + 1}. {st.title} ({st.themeLabel})
            </option>
          ))}
        </select>
        <button type="button" className="small" onClick={onNextStudy}>
          Suivante <Icon name="next" size={13} />
        </button>
      </div>

      <div className={styles.sectionBox}>
        <div className={styles.headerRow}>
          <strong>{activeTitle}</strong>
          <span className={styles.badge}>
            Trait aux {playerColor === 'w' ? 'Blancs' : 'Noirs'}
          </span>
        </div>
        <p className={styles.prose} style={{ margin: 0 }}>
          {activePrompt}
        </p>
        <label className="check small">
          <input
            type="checkbox"
            checked={requireCandidates}
            disabled={Boolean(grade) || verifying}
            onChange={(e) => onRequireCandidatesChange(e.target.checked)}
          />
          <span>Exiger d’abord la sélection de 2 à 3 coups candidats (discipline de Kotov)</span>
        </label>
      </div>

      {/* Étape 1 : Coups candidats */}
      {requireCandidates && !grade && (
        <div className={styles.sectionBox}>
          <div className={styles.headerRow}>
            <strong className="small">1. Vos coups candidats ({candidateChips.length}/3)</strong>
            <button
              type="button"
              className={`small ${inputStage === 'candidates' ? 'primary' : ''}`}
              onClick={() => onInputStageChange(inputStage === 'candidates' ? 'line' : 'candidates')}
            >
              {inputStage === 'candidates' ? 'Passer à la variante →' : 'Modifier candidats'}
            </button>
          </div>
          {candidateChips.length === 0 ? (
            <span className="small muted">
              Tracez 2 ou 3 candidats au 1er coup en déplaçant la pièce sur l’échiquier figé (aucune pièce ne bougera).
            </span>
          ) : (
            <div className={styles.pillRow}>
              {candidateChips.map((c, idx) => (
                <span key={c.uci} className={styles.badge} style={{ gap: 6 }}>
                  <button
                    type="button"
                    className="small"
                    style={{ padding: '1px 5px', minHeight: 22 }}
                    onClick={() => onStartLineWithCandidate(c.uci)}
                    title="Démarrer la variante calculée par ce candidat"
                  >
                    C{idx + 1} · <strong className="mono">{c.san}</strong>
                  </button>
                  <button
                    type="button"
                    aria-label={`Retirer ${c.san}`}
                    style={{ padding: '0 3px', minHeight: 20, border: 'none', background: 'transparent' }}
                    onClick={() => onRemoveCandidate(c.uci)}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Étape 2 : Séquence calculée sans bouger les pièces */}
      {!grade && (
        <div className={styles.sectionBox}>
          <div className={styles.headerRow}>
            <strong className="small">
              {requireCandidates ? '2. ' : ''}Séquence visualisée ({imaginedPlies.length}/{targetPlies} demi-coups)
            </strong>
            <div className="row" style={{ gap: 4 }}>
              <button
                type="button"
                className="small"
                disabled={imaginedPlies.length === 0 || verifying}
                onClick={onPopLastPly}
              >
                <Icon name="undo" size={13} /> Effacer pli
              </button>
              <button
                type="button"
                className="small"
                disabled={(imaginedPlies.length === 0 && candidateChips.length === 0) || verifying}
                onClick={onResetCurrent}
              >
                Vider
              </button>
            </div>
          </div>

          <div className={styles.pillRow}>
            {Array.from({ length: targetPlies }).map((_, idx) => {
              const p = imaginedPlies[idx];
              const isMine = (idx % 2 === 0);
              return (
                <span
                  key={idx}
                  className={`${styles.badge} ${
                    p ? (isMine ? styles.badgeOk : styles.badgeErr) : ''
                  }`}
                >
                  #{idx + 1} {isMine ? 'Mon coup' : 'Défense'} :{' '}
                  <strong className="mono" style={{ marginLeft: 4 }}>
                    {p ? p.san : '…'}
                  </strong>
                </span>
              );
            })}
          </div>

          {inputStage === 'line' && imaginedPlies.length < targetPlies && !virtualSnap.isGameOver && (
            <>
              <span className="small muted">
                Pli #{imaginedPlies.length + 1} (trait virtuel aux{' '}
                <strong>{virtualSnap.turn === 'w' ? 'Blancs' : 'Noirs'}</strong>) — cliquez sur le plateau, choisissez une pièce ci-dessous (utile si elle a déjà bougé virtuellement) ou saisissez le coup en notation SAN :
              </span>

              <div className={styles.pillRow}>
                {PIECE_FILTERS.map((pf) => (
                  <button
                    key={pf.type}
                    type="button"
                    className={`small ${pieceFilter === pf.type ? 'primary' : ''}`}
                    onClick={() => onPieceFilterChange(pieceFilter === pf.type ? null : pf.type)}
                  >
                    {pf.label}
                  </button>
                ))}
              </div>

              {pieceFilter && (
                <div className={styles.pillRow}>
                  {filteredVirtualMoves.length === 0 ? (
                    <span className="small muted">Aucun coup légal avec cette pièce à ce pli.</span>
                  ) : (
                    filteredVirtualMoves.map((mv) => (
                      <button
                        key={mv.uci}
                        type="button"
                        className="small mono"
                        onClick={() => onPickVirtualMove(mv.uci)}
                      >
                        {mv.san}
                      </button>
                    ))
                  )}
                </div>
              )}

              <div className="row" style={{ gap: 6 }}>
                <input
                  className="small mono"
                  aria-label="Saisir un coup SAN ou UCI"
                  placeholder="Ex : Fxh7+, Rxh7, Cg5+, e2e4…"
                  value={sanInput}
                  onChange={(e) => onSanInputChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.code === 'Enter') {
                      e.preventDefault();
                      onSubmitSanText();
                    }
                  }}
                  style={{ flex: 1 }}
                />
                <button type="button" className="small" onClick={onSubmitSanText}>
                  Ajouter
                </button>
              </div>
            </>
          )}

          <div className={styles.actionBar}>
            <button
              type="button"
              className="primary small"
              disabled={!readyToValidate || verifying}
              onClick={onSubmitCalculation}
            >
              <Icon name="check" size={14} />{' '}
              {verifying
                ? 'Stockfish vérifie chaque demi-coup…'
                : 'Valider ma variante sans avoir bougé les pièces'}
            </button>
            {inputStage === 'candidates' && (
              <button
                type="button"
                className="small"
                onClick={() => onInputStageChange('line')}
              >
                Composer la variante →
              </button>
            )}
          </div>
        </div>
      )}

      {/* Verdict Stockfish pli par pli */}
      {grade && (
        <div className={styles.sectionBox} role="status">
          <div className={styles.headerRow}>
            <strong>
              {grade.verdict === 'master'
                ? 'Calcul chirurgical'
                : grade.verdict === 'hope-chess'
                  ? 'Alerte « Hope Chess » (défense sous-estimée)'
                  : grade.verdict === 'good-start'
                    ? 'Bon départ, suite perfectible'
                    : 'Variante réfutée'}
            </strong>
            <span
              className={`${styles.badge} ${
                grade.verdict === 'master'
                  ? styles.badgeOk
                  : grade.verdict === 'missed'
                    ? styles.badgeErr
                    : styles.badgeWarn
              }`}
            >
              Rigueur {grade.overallScorePct} %
            </span>
          </div>

          <p className={styles.prose} style={{ margin: 0 }}>
            {grade.summary}
          </p>

          {grade.candidateHit !== null && (
            <span className="small">
              Discipline des candidats :{' '}
              <strong>
                {grade.candidateHit
                  ? 'Le meilleur coup figurait bien dans vos candidats.'
                  : `Le meilleur coup (${grade.rootBestSan ?? '?'}) avait échappé à vos candidats initiaux.`}
              </strong>
            </span>
          )}

          <div className={styles.list}>
            {grade.plies.map((pl) => (
              <div key={pl.plyIndex} className={styles.listItem}>
                <div className={styles.itemMain}>
                  <span className={styles.itemTitle}>
                    #{pl.plyIndex + 1} ({pl.isPlayerTurn ? 'Votre coup' : 'Défense imaginée'}) :{' '}
                    <span className="mono">{pl.imaginedSan}</span>
                    {pl.engineBestSan && pl.engineBestSan !== pl.imaginedSan
                      ? ` · Stockfish : ${pl.engineBestSan}`
                      : ''}
                  </span>
                  <span className={styles.itemSub}>{pl.comment}</span>
                </div>
                <span
                  className={`${styles.badge} ${
                    pl.verdict === 'optimal'
                      ? styles.badgeOk
                      : pl.verdict === 'soft-reply' || pl.verdict === 'inaccurate'
                        ? styles.badgeErr
                        : styles.badgeWarn
                  }`}
                >
                  {pl.verdict === 'soft-reply'
                    ? 'Complaisant'
                    : pl.winLossPct <= 0.5
                      ? 'Optimal'
                      : `−${pl.winLossPct} %`}
                </span>
              </div>
            ))}
          </div>

          {grade.rootBestPvSan.length > 0 && (
            <p className="note small" style={{ margin: 0 }}>
              Ligne principale Stockfish :{' '}
              <strong className="mono">{grade.rootBestPvSan.join(' → ')}</strong>
            </p>
          )}

          {!isCustom && (
            <p className="small muted" style={{ margin: 0 }}>
              Note de l’étude : {study.explanation}
            </p>
          )}

          {/* Rejeu visuel après révélation */}
          <div className="row spread wrap" style={{ gap: 6 }}>
            <div className="row" style={{ gap: 4 }}>
              <span className="small muted">Vérifier sur l’échiquier :</span>
              <button
                type="button"
                className={`small ${replayPly === null ? 'primary' : ''}`}
                onClick={() => onReplayPlyChange(null)}
              >
                Flèches
              </button>
              {imaginedPlies.map((p, idx) => (
                <button
                  key={p.index}
                  type="button"
                  className={`small mono ${replayPly === idx + 1 ? 'primary' : ''}`}
                  onClick={() => onReplayPlyChange(idx + 1)}
                >
                  #{idx + 1} {p.san}
                </button>
              ))}
            </div>
            <div className="row" style={{ gap: 6 }}>
              <button type="button" className="small" onClick={onResetCurrent}>
                Recalculer
              </button>
              <button type="button" className="small primary" onClick={onNextStudy}>
                Étude suivante <Icon name="next" size={13} />
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
