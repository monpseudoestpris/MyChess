import { useEffect, useState } from 'react';
import type {
  EngineConfig,
  OfficialPersonalityMeta,
  OpeningBooksConfig,
  PersonalityDuelRecord,
} from '@rcg/shared';
import type { GameSettings, Phase, SideConfig } from '../../state/useChessApp';
import { Icon } from '../ui/Icon';
import { PersonalityPickerModal } from '../personality/PersonalityPickerModal';
import { dialectLabel } from '../personality/PersonalityBadges';
import { RandomOpponentPanel } from './RandomOpponentPanel';
import styles from './NewGameControls.module.css';

interface Props {
  engines: EngineConfig[];
  officialPersonalities: OfficialPersonalityMeta[];
  duels: Record<string, PersonalityDuelRecord>;
  settings: GameSettings;
  onSettings: (s: GameSettings) => void;
  phase: Phase;
  onStart: (overrideSettings?: GameSettings, preferredOrientation?: 'w' | 'b') => void;
  onPause: () => void;
  onStop: () => void;
  onUndo: () => void;
  onResign: () => void;
  onOpenEngines: () => void;
  booksConfig: OpeningBooksConfig;
  onInspectMeta: (meta: OfficialPersonalityMeta) => void;
}

type MatchMode = 'opponent' | 'mystery' | 'duel';

const CADENCES: ReadonlyArray<{ id: string; label: string; baseMin: number; incSec: number; moveTimeMs: number }> = [
  { id: '3+2', label: '3 + 2', baseMin: 3, incSec: 2, moveTimeMs: 1000 },
  { id: '5+3', label: '5 + 3', baseMin: 5, incSec: 3, moveTimeMs: 1000 },
  { id: '10+5', label: '10 + 5', baseMin: 10, incSec: 5, moveTimeMs: 1000 },
  { id: '15+10', label: '15 + 10', baseMin: 15, incSec: 10, moveTimeMs: 1000 },
  { id: 'free', label: 'Sans pendule', baseMin: 0, incSec: 0, moveTimeMs: 1000 },
];

export function NewGameControls(p: Props) {
  const [mode, setMode] = useState<MatchMode>('opponent');
  const [playerColor, setPlayerColor] = useState<'w' | 'r' | 'b'>('w');
  const [oppSide, setOppSide] = useState<SideConfig | null>(null);
  const [customCadence, setCustomCadence] = useState(false);
  const [pickerTarget, setPickerTarget] = useState<'opponent' | 'white' | 'black' | null>(null);

  const { settings: s, phase } = p;
  const active = phase === 'running' || phase === 'paused' || phase === 'starting';

  // Pré-sélectionne un adversaire accueillant (Club ~1300 Elo) dès que moteurs & personnalités sont chargés.
  useEffect(() => {
    if (oppSide) return;
    if (p.engines.length === 0) return;
    const availableDialects = new Set(p.engines.map((e) => e.dialect));
    const eligible = p.officialPersonalities.filter((m) => availableDialects.has(m.dialect));
    if (eligible.length > 0) {
      const starter = [...eligible].sort((a, b) => Math.abs(a.elo - 1300) - Math.abs(b.elo - 1300))[0]!;
      const eng = p.engines.find((e) => e.dialect === starter.dialect)!;
      setOppSide({
        kind: 'engine',
        engineId: eng.id,
        personality: starter.fileName,
        personalityMeta: starter,
        displayName: starter.name,
        elo: starter.elo,
      });
    } else {
      const first = p.engines[0]!;
      setOppSide({
        kind: 'engine',
        engineId: first.id,
        displayName: first.name,
        ...(first.dialect === 'stockfish' ? { elo: 1500 } : {}),
      });
    }
  }, [oppSide, p.engines, p.officialPersonalities]);

  // Synchronise oppSide si la partie courante a été lancée depuis la Galerie ou Compétition.
  useEffect(() => {
    const engineSide = s.white.kind === 'engine' && s.black.kind === 'human'
      ? s.white
      : s.black.kind === 'engine' && s.white.kind === 'human'
        ? s.black
        : null;
    if (engineSide && !engineSide.mysteryHidden) {
      setOppSide(engineSide);
      setPlayerColor(s.white.kind === 'human' ? 'w' : 'b');
    }
  }, [s.white, s.black]);

  const activeCadenceId = CADENCES.find(
    (c) => c.baseMin === s.baseMin && (c.baseMin === 0 || c.incSec === s.incSec),
  )?.id ?? 'custom';

  const applyCadence = (baseMin: number, incSec: number, moveTimeMs: number) => {
    setCustomCadence(false);
    p.onSettings({ ...s, baseMin, incSec, moveTimeMs });
  };

  const launchOpponentGame = () => {
    if (!oppSide) return;
    const humanColor: 'w' | 'b' = playerColor === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : playerColor;
    const next: GameSettings = {
      ...s,
      white: humanColor === 'w' ? { kind: 'human' } : oppSide,
      black: humanColor === 'w' ? oppSide : { kind: 'human' },
    };
    p.onStart(next, humanColor);
  };

  const oppEngine = oppSide?.engineId ? p.engines.find((e) => e.id === oppSide.engineId) : undefined;
  const oppIsRodent = oppEngine?.dialect === 'rodent4' || oppEngine?.dialect === 'rodent5';

  const sideSummary = (side: SideConfig) => {
    if (side.kind === 'human') return 'Humain';
    if (side.personalityMeta) return `${side.personalityMeta.name} (${side.personalityMeta.elo})`;
    const engName = p.engines.find((e) => e.id === side.engineId)?.name ?? 'Moteur';
    return side.displayName ?? engName;
  };

  const duelMissing = (s.white.kind === 'engine' && !s.white.engineId) || (s.black.kind === 'engine' && !s.black.engineId);

  const renderCadencePicker = () => (
    <div>
      <div className="row between" style={{ marginBottom: 6 }}>
        <span className="muted small">Cadence</span>
        <span className="muted small mono">
          {s.baseMin > 0 ? `${s.baseMin} min + ${s.incSec} s` : `${s.moveTimeMs} ms/coup`}
        </span>
      </div>
      <div className={styles.cadenceGrid}>
        {CADENCES.map((c) => (
          <button
            key={c.id}
            type="button"
            disabled={active}
            className={`${styles.cadenceBtn} ${!customCadence && activeCadenceId === c.id ? 'on' : ''}`}
            onClick={() => applyCadence(c.baseMin, c.incSec, c.moveTimeMs)}
          >
            {c.label}
          </button>
        ))}
        <button
          type="button"
          disabled={active}
          className={`${styles.cadenceBtn} ${customCadence || activeCadenceId === 'custom' ? 'on' : ''}`}
          onClick={() => setCustomCadence((v) => !v)}
        >
          Personnalisé
        </button>
      </div>
      {(customCadence || activeCadenceId === 'custom') && (
        <div className="form-grid compact">
          <label>
            Minutes
            <input
              type="number"
              min={0}
              max={180}
              value={s.baseMin}
              disabled={active}
              onChange={(e) => p.onSettings({ ...s, baseMin: Math.max(0, Number(e.target.value)) })}
            />
          </label>
          <label>
            Incrément (s)
            <input
              type="number"
              min={0}
              max={60}
              value={s.incSec}
              disabled={active || s.baseMin === 0}
              onChange={(e) => p.onSettings({ ...s, incSec: Math.max(0, Number(e.target.value)) })}
            />
          </label>
          <label>
            Temps/coup (ms)
            <input
              type="number"
              min={50}
              step={100}
              value={s.moveTimeMs}
              disabled={active || s.baseMin > 0}
              onChange={(e) => p.onSettings({ ...s, moveTimeMs: Math.max(50, Number(e.target.value)) })}
            />
          </label>
        </div>
      )}
    </div>
  );

  return (
    <section className={`panel ${styles.panel}`} aria-label="Nouvelle partie">
      <div className={styles.head}>
        <h2>Nouvelle partie</h2>
        <div className="seg" role="tablist" aria-label="Mode de partie">
          {([
            ['opponent', 'Adversaire'],
            ['mystery', 'Mystère'],
            ['duel', 'Duel libre'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={mode === id}
              className={mode === id ? 'on' : ''}
              disabled={active}
              onClick={() => setMode(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {mode === 'opponent' && (
        <>
          {p.engines.length === 0 ? (
            <div className="note">
              <span>Aucun moteur UCI configuré.</span>
              <button type="button" className="link" onClick={p.onOpenEngines}>Ajouter un moteur</button>
            </div>
          ) : oppSide && (
            <div className={styles.oppPreview}>
              <div className={styles.oppThumb}>
                {oppSide.personalityMeta ? (
                  <img src={oppSide.personalityMeta.portraitUrl} alt={oppSide.personalityMeta.name} />
                ) : (
                  <Icon name="engine" size={22} />
                )}
              </div>
              <div className={styles.oppMeta}>
                <div className={styles.oppName}>
                  {oppSide.personalityMeta ? oppSide.personalityMeta.name : (oppSide.displayName ?? oppEngine?.name ?? 'Moteur')}
                </div>
                <div className={styles.oppSub}>
                  {oppSide.personalityMeta
                    ? `${oppSide.personalityMeta.epithet} · ${oppSide.personalityMeta.temperament}`
                    : (oppSide.personality ? oppSide.personality.replace(/\.txt$/i, '') : 'Réglage par défaut')}
                </div>
                <div className={styles.oppTags}>
                  {(oppSide.personalityMeta?.elo ?? oppSide.elo) !== undefined && (
                    <span className={styles.eloChip}>{oppSide.personalityMeta?.elo ?? oppSide.elo} Elo</span>
                  )}
                  {oppSide.personalityMeta && (
                    <span className="chip">{dialectLabel(oppSide.personalityMeta.dialect)}</span>
                  )}
                </div>
              </div>
              <div className="row" style={{ flexDirection: 'column', gap: 4 }}>
                <button type="button" disabled={active} onClick={() => setPickerTarget('opponent')}>
                  Changer
                </button>
                {oppSide.personalityMeta && (
                  <button
                    type="button"
                    className="icon"
                    onClick={() => p.onInspectMeta(oppSide.personalityMeta!)}
                    title="Ouvrir la fiche du joueur"
                  >
                    <Icon name="info" size={14} /> Fiche
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="row between wrap">
            <span className="muted small">Je joue les</span>
            <div className="seg" role="group" aria-label="Ma couleur">
              {([['w', 'Blancs'], ['r', 'Hasard'], ['b', 'Noirs']] as const).map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  className={playerColor === v ? 'on' : ''}
                  aria-pressed={playerColor === v}
                  disabled={active}
                  onClick={() => setPlayerColor(v)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {oppSide && oppIsRodent && p.booksConfig.books.length > 0 && (
            <label className="field-inline" style={{ width: '100%' }}>
              <span>Livre</span>
              <select
                style={{ flex: 1, maxWidth: 'none' }}
                disabled={active}
                value={oppSide.bookPath ?? ''}
                onChange={(e) => setOppSide({ ...oppSide, bookPath: e.target.value || undefined })}
              >
                <option value="">Livre par défaut du moteur</option>
                <option value="__random__">Livre au hasard ({p.booksConfig.books.length})</option>
                {p.booksConfig.books.map((b) => (
                  <option key={b.path} value={b.path}>{b.label}</option>
                ))}
              </select>
            </label>
          )}

          {renderCadencePicker()}

          <div className="row wrap">
            <button
              type="button"
              className="primary"
              style={{ flex: 1 }}
              disabled={!oppSide || phase === 'starting'}
              onClick={launchOpponentGame}
            >
              <Icon name={active ? 'reset' : 'play'} size={16} />
              {active ? 'Recommencer' : 'Lancer la partie'}
            </button>
          </div>
        </>
      )}

      {mode === 'mystery' && (
        <>
          <RandomOpponentPanel
            engines={p.engines}
            officialPersonalities={p.officialPersonalities}
            books={p.booksConfig.books}
            settings={s}
            phase={phase}
            onStart={p.onStart}
            onInspectMeta={p.onInspectMeta}
            onOpenEngines={p.onOpenEngines}
          />
          {renderCadencePicker()}
        </>
      )}

      {mode === 'duel' && (
        <>
          {(['white', 'black'] as const).map((sideKey) => {
            const side = s[sideKey];
            const label = sideKey === 'white' ? 'Blancs' : 'Noirs';
            return (
              <div key={sideKey} className={styles.duelSide}>
                <div className={styles.duelInfo}>
                  {side.personalityMeta ? (
                    <img className={styles.duelThumb} src={side.personalityMeta.portraitUrl} alt="" />
                  ) : (
                    <span className={`dot ${sideKey === 'white' ? 'w' : 'b'}`} aria-hidden="true" />
                  )}
                  <div className="truncate">
                    <div className="muted small">{label}</div>
                    <strong className="truncate">{sideSummary(side)}</strong>
                  </div>
                </div>
                <button type="button" disabled={active} onClick={() => setPickerTarget(sideKey)}>
                  Choisir
                </button>
              </div>
            );
          })}
          {renderCadencePicker()}
          <button
            type="button"
            className="primary"
            disabled={duelMissing || phase === 'starting'}
            onClick={() => p.onStart()}
          >
            <Icon name={active ? 'reset' : 'play'} size={16} />
            {active ? 'Recommencer le duel' : 'Lancer le duel'}
          </button>
        </>
      )}

      {pickerTarget && (
        <PersonalityPickerModal
          engines={p.engines}
          officialPersonalities={p.officialPersonalities}
          duels={p.duels}
          title={
            pickerTarget === 'opponent'
              ? 'Choisir votre adversaire'
              : pickerTarget === 'white'
                ? 'Choisir le joueur Blanc'
                : 'Choisir le joueur Noir'
          }
          allowHuman={pickerTarget !== 'opponent'}
          onOpenEngines={p.onOpenEngines}
          onSelectSide={(chosen) => {
            if (pickerTarget === 'opponent') setOppSide(chosen);
            else if (pickerTarget === 'white') p.onSettings({ ...s, white: chosen });
            else p.onSettings({ ...s, black: chosen });
          }}
          onClose={() => setPickerTarget(null)}
        />
      )}
    </section>
  );
}
