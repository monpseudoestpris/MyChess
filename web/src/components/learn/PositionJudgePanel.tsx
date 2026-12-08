import type { GameDbInfo, PlyEval, UciScore } from '@rcg/shared';
import type { PositionDangers } from '../../domain/tacticalThreats';
import type { PositionFactorsReport } from '../../domain/learn/positionFeatures';
import {
  CURATED_JUDGE_POSITIONS,
  formatWhiteEval,
  JUDGE_FACTOR_OPTIONS,
  JUDGE_VERDICT_OPTIONS,
  scoreJudgeAttempt,
  type JudgeFactorId,
  type JudgePosition,
  type JudgeVerdict,
} from '../../domain/learn/positionJudge';
import type { JudgeStats } from '../../state/usePositionJudge';
import { Icon } from '../ui/Icon';
import styles from './LearnHub.module.css';

interface PvSanLine {
  multipv: number;
  score?: UciScore;
  pvUci: string[];
  san: string[];
}

interface Props {
  source: 'curated' | 'si5';
  curatedIdx: number;
  position: JudgePosition;
  dbInfo: GameDbInfo | null;
  si5Eco: string;
  si5MinElo: number;
  loadingPos: boolean;
  error: string | null;
  selectedVerdict: JudgeVerdict | null;
  selectedFactor: JudgeFactorId | null;
  candidateMove: { from: string; to: string; uci: string; san: string } | null;
  revealed: boolean;
  stats: JudgeStats;
  engineEval: PlyEval | null;
  evaluating: boolean;
  hasEngine: boolean;
  actualVerdict: JudgeVerdict | null;
  factors: PositionFactorsReport;
  dangers: PositionDangers | null;
  pvLinesSan: readonly PvSanLine[];
  previewLineIdx: number | null;
  onSi5EcoChange: (v: string) => void;
  onSi5MinEloChange: (v: number) => void;
  onSelectVerdict: (v: JudgeVerdict) => void;
  onSelectFactor: (f: JudgeFactorId) => void;
  onClearCandidate: () => void;
  onSelectPreviewLine: (idx: number | null) => void;
  onNextCurated: () => void;
  onDrawSi5: () => void;
  onImportCurrentGame: () => void;
  onSubmit: () => void;
  onOpenInViewer: (gameIndex: number) => void;
  onPlayFromFen: (fen: string) => void;
}

function verdictLabel(v: JudgeVerdict | null): string {
  return JUDGE_VERDICT_OPTIONS.find((o) => o.id === v)?.label ?? 'Inconnu';
}

export function PositionJudgePanel(p: Props) {
  const outcome = p.revealed && p.selectedVerdict && p.actualVerdict
    ? scoreJudgeAttempt(p.selectedVerdict, p.actualVerdict)
    : null;

  const evalText = p.engineEval?.score
    ? formatWhiteEval(p.engineEval.score, p.engineEval.turn)
    : null;

  const totalDangers = p.dangers ? p.dangers.white.length + p.dangers.black.length : 0;

  return (
    <section className={`panel ${styles.card}`}>
      <div className={styles.headerRow}>
        <h2 style={{ marginBottom: 0 }}>Juger une position</h2>
        <span className={styles.badge}>
          {p.stats.exact} exact · {p.stats.close} proche / {p.stats.total}
        </span>
      </div>

      <div className={styles.sectionBox}>
        <div className={styles.headerRow}>
          <strong className="truncate">{p.position.title}</strong>
          <span className={styles.badge}>
            {p.source === 'si5' ? 'Base .si5' : `${p.curatedIdx + 1}/${CURATED_JUDGE_POSITIONS.length}`}
          </span>
        </div>
        <p className="small muted">{p.position.subtitle}</p>

        <div className={styles.actionBar}>
          <button type="button" className="small" onClick={p.onNextCurated}>
            <Icon name="next" size={14} />Position pédagogique
          </button>
          <button
            type="button"
            className="small"
            disabled={p.loadingPos || !p.dbInfo?.loaded}
            onClick={p.onDrawSi5}
            title={p.dbInfo?.loaded ? `Tirer une position depuis ${p.dbInfo.name}` : 'Ouvrez d’abord une base dans l’onglet Bases'}
          >
            <Icon name="database" size={14} />{p.loadingPos ? 'Tirage…' : 'Tirer de ma base .si5'}
          </button>
          <button type="button" className="small" onClick={p.onImportCurrentGame}>
            <Icon name="board" size={14} />Position courante
          </button>
        </div>

        {p.dbInfo?.loaded && (
          <div className="row" style={{ gap: 6 }}>
            <input
              type="text"
              value={p.si5Eco}
              onChange={(e) => p.onSi5EcoChange(e.target.value)}
              placeholder="ECO (ex. B90)"
              style={{ width: 96 }}
              aria-label="Filtre ECO"
            />
            <input
              type="number"
              value={p.si5MinElo}
              min={0}
              max={2900}
              step={100}
              onChange={(e) => p.onSi5MinEloChange(Number(e.target.value) || 0)}
              style={{ width: 92 }}
              aria-label="Elo minimum"
            />
            <span className="small muted truncate">{p.dbInfo.name}</span>
          </div>
        )}

        {p.error && <p className="note err small">{p.error}</p>}
      </div>

      {!p.revealed ? (
        <div className={styles.sectionBox}>
          <p className={styles.prose}>
            1. Qui est mieux ? <em>(L’évaluation Stockfish reste masquée jusqu’à votre verdict.)</em>
          </p>
          <div className={styles.verdictGrid} role="radiogroup" aria-label="Verdict positionnel">
            {JUDGE_VERDICT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`${styles.verdictBtn} ${p.selectedVerdict === opt.id ? 'on' : ''}`}
                aria-pressed={p.selectedVerdict === opt.id}
                onClick={() => p.onSelectVerdict(opt.id)}
              >
                <strong className="mono">{opt.short}</strong>
                <span>{opt.label.replace('Avantage ', '').replace(' gagnants', ' ++')}</span>
              </button>
            ))}
          </div>

          <p className="small muted" style={{ marginTop: 4 }}>
            2. Facteur dominant (optionnel) :
          </p>
          <div className={styles.pillRow}>
            {JUDGE_FACTOR_OPTIONS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`small ${p.selectedFactor === f.id ? 'on' : ''}`}
                onClick={() => p.onSelectFactor(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>

          <p className="small muted" style={{ marginTop: 4 }}>
            3. Coup candidat (optionnel) : jouez directement une flèche sur l’échiquier.
          </p>
          {p.candidateMove && (
            <div className={styles.headerRow}>
              <span className="small">
                Coup proposé : <strong className="mono">{p.candidateMove.san}</strong>
              </span>
              <button type="button" className="small" onClick={p.onClearCandidate}>
                Effacer
              </button>
            </div>
          )}

          <div className={styles.actionBar} style={{ marginTop: 4 }}>
            <button
              type="button"
              className="primary"
              disabled={!p.selectedVerdict}
              onClick={p.onSubmit}
            >
              <Icon name="check" size={15} />Valider mon jugement
            </button>
            {p.hasEngine && (
              <span className="small muted" style={{ alignSelf: 'center' }}>
                {p.evaluating ? 'Stockfish analyse en coulisse…' : 'Stockfish prêt'}
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className={styles.sectionBox}>
          <div className={styles.headerRow}>
            <strong>Verdict : {verdictLabel(p.actualVerdict)}</strong>
            {outcome && (
              <span
                className={`${styles.badge} ${
                  outcome === 'exact' ? styles.badgeOk : outcome === 'close' ? styles.badgeWarn : styles.badgeErr
                }`}
              >
                {outcome === 'exact' ? 'Jugement exact' : outcome === 'close' ? 'Proche' : 'À affiner'}
              </span>
            )}
          </div>

          <div className={styles.metricGrid}>
            <div className={styles.metricCell}>
              <span className={styles.metricLabel}>Stockfish</span>
              <span className={styles.metricValue}>
                {evalText ?? (p.evaluating ? '…' : 'N/A')}
              </span>
            </div>
            <div className={styles.metricCell}>
              <span className={styles.metricLabel}>Matériel</span>
              <span className={styles.metricValue}>
                {p.factors.material.diff > 0 ? `+${p.factors.material.diff}` : p.factors.material.diff}
              </span>
            </div>
            <div className={styles.metricCell}>
              <span className={styles.metricLabel}>Centre (B/N)</span>
              <span className={styles.metricValue}>
                {p.factors.center.coreWhite} / {p.factors.center.coreBlack}
              </span>
            </div>
          </div>

          {p.position.explanation && (
            <p className={styles.prose}>{p.position.explanation}</p>
          )}

          {p.position.masterMoveSan && (
            <p className="small">
              Coup réel des maîtres (`.si5`) : <strong className="mono">{p.position.masterMoveSan}</strong>
            </p>
          )}

          {p.pvLinesSan.length > 0 && (
            <div>
              <span className="small muted">Meilleures lignes moteur (cliquez pour flécher) :</span>
              <div className={styles.list} style={{ maxHeight: 130, marginTop: 4 }}>
                {p.pvLinesSan.map((line, idx) => {
                  const isSel = (p.previewLineIdx ?? 0) === idx;
                  const scoreStr = line.score && p.engineEval
                    ? formatWhiteEval(line.score, p.engineEval.turn)
                    : '';
                  return (
                    <button
                      key={line.multipv}
                      type="button"
                      className={`${styles.listItem} ${isSel ? styles.listItemActive : ''}`}
                      onClick={() => p.onSelectPreviewLine(idx)}
                    >
                      <span className="mono small truncate">{line.san.join(' ')}</span>
                      {scoreStr && <span className={styles.badge}>{scoreStr}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {p.factors.insights.length > 0 && (
            <div>
              <span className="small muted">Facteurs objectifs détectés :</span>
              <ul className={styles.bulletList} style={{ marginTop: 4 }}>
                {p.factors.insights.map((ins) => (
                  <li key={ins}>{ins}</li>
                ))}
              </ul>
            </div>
          )}

          {totalDangers > 0 && p.dangers && (
            <p className="small muted">
              Dangers tactiques repérés : {p.dangers.white.length} sur Blancs · {p.dangers.black.length} sur Noirs.
            </p>
          )}

          <div className={styles.actionBar}>
            <button
              type="button"
              className="primary small"
              onClick={p.source === 'si5' && p.dbInfo?.loaded ? p.onDrawSi5 : p.onNextCurated}
            >
              <Icon name="next" size={14} />Position suivante
            </button>
            <button type="button" className="small" onClick={() => p.onPlayFromFen(p.position.fen)}>
              <Icon name="play" size={14} />Jouer vs moteur
            </button>
            {p.position.gameIndex !== undefined && (
              <button
                type="button"
                className="small"
                onClick={() => p.onOpenInViewer(p.position.gameIndex as number)}
              >
                <Icon name="database" size={14} />Voir dans Bases
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
