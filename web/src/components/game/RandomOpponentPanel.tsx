import { useState } from 'react';
import {
  PERSONALITY_LEAGUES,
  type EngineConfig,
  type OfficialPersonalityMeta,
  type OpeningBookInfo,
  type PersonalityLeague,
} from '@rcg/shared';
import type { GameSettings, Phase, SideConfig } from '../../state/useChessApp';
import { Icon } from '../ui/Icon';
import { dialectLabel, getLeagueInfo } from '../personality/PersonalityBadges';

interface Props {
  engines: EngineConfig[];
  officialPersonalities: OfficialPersonalityMeta[];
  books: readonly OpeningBookInfo[];
  settings: GameSettings;
  phase: Phase;
  onStart: (overrideSettings: GameSettings, preferredOrientation: 'w' | 'b') => void;
  onInspectMeta: (meta: OfficialPersonalityMeta) => void;
  onOpenEngines: () => void;
}

export function RandomOpponentPanel({
  engines,
  officialPersonalities,
  books,
  settings,
  phase,
  onStart,
  onInspectMeta,
  onOpenEngines,
}: Props) {
  const [league, setLeague] = useState<'all' | PersonalityLeague>('all');
  const [side, setSide] = useState<'w' | 'b' | 'r'>('r');
  const [drawn, setDrawn] = useState<{ meta: OfficialPersonalityMeta; engineId: string; humanColor: 'w' | 'b' } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const inGame = phase === 'running' || phase === 'paused' || phase === 'starting';
  const revealed = Boolean(drawn) && phase === 'over';

  const startMystery = (reuse?: { meta: OfficialPersonalityMeta; engineId: string }) => {
    setErr(null);
    const availableDialects = new Set(engines.map((e) => e.dialect));
    const pool = officialPersonalities.filter(
      (p) => availableDialects.has(p.dialect) && (league === 'all' || p.league === league),
    );
    if (!reuse && pool.length === 0) {
      setErr('Configurez au moins un moteur Rodent IV ou Rodent V pour affronter un Adversaire Mystère.');
      return;
    }
    const chosen = reuse ?? (() => {
      const meta = pool[Math.floor(Math.random() * pool.length)]!;
      const matching = engines.filter((e) => e.dialect === meta.dialect);
      const eng = matching[Math.floor(Math.random() * matching.length)]!;
      return { meta, engineId: eng.id };
    })();

    const humanColor: 'w' | 'b' = side === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : side;
    const bookPath = books.length > 0 ? books[Math.floor(Math.random() * books.length)]?.path : undefined;
    const engineSide: SideConfig = {
      kind: 'engine',
      engineId: chosen.engineId,
      personality: chosen.meta.fileName,
      personalityMeta: chosen.meta,
      mysteryHidden: true,
      displayName: chosen.meta.name,
      elo: chosen.meta.elo,
      ...(bookPath ? { bookPath } : {}),
    };
    setDrawn({ meta: chosen.meta, engineId: chosen.engineId, humanColor });
    onStart(
      {
        ...settings,
        white: humanColor === 'w' ? { kind: 'human' } : engineSide,
        black: humanColor === 'w' ? engineSide : { kind: 'human' },
      },
      humanColor,
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="row between wrap">
        <span className="muted small">Je joue les</span>
        <div className="seg" role="group" aria-label="Camp Mystère">
          {([['w', 'Blancs'], ['r', 'Hasard'], ['b', 'Noirs']] as const).map(([v, l]) => (
            <button
              key={v}
              type="button"
              className={side === v ? 'on' : ''}
              aria-pressed={side === v}
              disabled={inGame}
              onClick={() => setSide(v)}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      <label className="field-inline" style={{ width: '100%' }}>
        <span>Ligue</span>
        <select
          style={{ flex: 1, maxWidth: 'none' }}
          value={league}
          disabled={inGame}
          onChange={(e) => setLeague(e.target.value as 'all' | PersonalityLeague)}
        >
          <option value="all">Toutes les ligues (60 joueurs)</option>
          {PERSONALITY_LEAGUES.map((l) => (
            <option key={l.id} value={l.id}>{l.label} ({l.rangeLabel})</option>
          ))}
        </select>
      </label>

      {err && (
        <div className="banner err" role="alert">
          <span>{err}</span>
          <button type="button" className="link" onClick={onOpenEngines}>Moteurs</button>
        </div>
      )}

      {drawn && !revealed && (
        <div className="profile">
          <div className="row between">
            <strong>Adversaire Mystère</strong>
            <span className="chip">{getLeagueInfo(drawn.meta.league).shortLabel}</span>
          </div>
          <p className="muted small" style={{ marginTop: 4 }}>
            Son visage, son nom, son Elo et son style restent secrets jusqu’à la fin de la partie.
          </p>
        </div>
      )}

      {revealed && drawn && (
        <div className="profile" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="row" style={{ gap: 12 }}>
            <img
              src={drawn.meta.portraitUrl}
              alt={drawn.meta.name}
              style={{
                width: 58,
                height: 72,
                objectFit: 'cover',
                objectPosition: 'center 18%',
                borderRadius: 8,
                border: '1px solid var(--border-accent)',
                flexShrink: 0,
              }}
            />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ font: '600 18px/1.15 var(--display)', color: 'var(--accent-hi)' }}>
                {drawn.meta.name}
              </div>
              <div className="small muted">{drawn.meta.epithet} · {drawn.meta.originLabel}</div>
              <div className="row wrap" style={{ marginTop: 4 }}>
                <span className="chip mono">{drawn.meta.elo} Elo</span>
                <span className="chip">{dialectLabel(drawn.meta.dialect)}</span>
                <span className="chip">{drawn.meta.temperament}</span>
              </div>
            </div>
          </div>
          <p className="small" style={{ color: 'var(--text-secondary)' }}>{drawn.meta.bio}</p>
          <div className="row wrap">
            <button type="button" onClick={() => onInspectMeta(drawn.meta)}>
              <Icon name="info" size={14} />
              Sa fiche complète
            </button>
            <button type="button" onClick={() => startMystery({ meta: drawn.meta, engineId: drawn.engineId })}>
              <Icon name="reset" size={14} />
              Rejouer contre lui
            </button>
          </div>
        </div>
      )}

      <button
        type="button"
        className="primary"
        disabled={inGame}
        onClick={() => startMystery()}
      >
        <Icon name="sparkles" size={16} />
        {drawn ? 'Tirer un autre Adversaire Mystère' : 'Affronter un Adversaire Mystère'}
      </button>
    </div>
  );
}
