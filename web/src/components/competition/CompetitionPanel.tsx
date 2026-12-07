import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ELO_MAX, ELO_MIN, computeEloUpdate, fideKFactor,
  type CompetitionMatchRecord, type CompetitionOpponent, type EloUpdateResult, type EngineConfig,
  type OfficialPersonalityMeta, type PlayerProfile,
} from '@rcg/shared';
import { api } from '../../services/apiClient';
import type { GameStatus } from '../../domain/chessGame';
import type { Phase } from '../../state/useChessApp';
import { Icon } from '../ui/Icon';
import { dialectLabel, getLeagueInfo } from '../personality/PersonalityBadges';
import { EloCurveChart } from '../game/EloCurveChart';

interface Props {
  engines: EngineConfig[];
  phase: Phase;
  status: GameStatus;
  activeMatch: { id: string; opponent: CompetitionOpponent } | null;
  profile?: PlayerProfile | null;
  movesCount?: number;
  openingName?: string;
  pgn?: string;
  onReplayPgn?: (record: CompetitionMatchRecord) => void;
  onStartMatch: (opponent: CompetitionOpponent, cadence: { baseMin: number; incSec: number }) => void;
  onResign: (side: 'w' | 'b') => void;
  onStop: () => void;
  onClearMatch: () => void;
  onProfileLoaded: (profile: PlayerProfile) => void;
  onOpenEngines: () => void;
  onInspectMeta?: (meta: OfficialPersonalityMeta) => void;
}

const PRESETS = [
  { label: 'Débutant', elo: 800 },
  { label: 'Amateur', elo: 1200 },
  { label: 'Club', elo: 1600 },
  { label: 'Avancé', elo: 2000 },
  { label: 'Expert', elo: 2200 },
];

const CADENCES = [
  { label: '5 + 3', baseMin: 5, incSec: 3 },
  { label: '10 + 5', baseMin: 10, incSec: 5 },
  { label: '15 + 10', baseMin: 15, incSec: 10 },
];

export function CompetitionPanel(p: Props) {
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftElo, setDraftElo] = useState(1200);
  const [resetHistory, setResetHistory] = useState(false);
  const [saving, setSaving] = useState(false);

  const [opponent, setOpponent] = useState<CompetitionOpponent | null>(null);
  const [proposing, setProposing] = useState(false);
  const [cadenceIdx, setCadenceIdx] = useState(1);
  const [lastResult, setLastResult] = useState<{ record: CompetitionMatchRecord; update: EloUpdateResult } | null>(null);
  const recordedIdRef = useRef<string | null>(null);

  const loadOpponent = useCallback(async () => {
    if (p.engines.length === 0) { setOpponent(null); return; }
    setProposing(true);
    setErr(null);
    try {
      setOpponent(await api.proposeOpponent());
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Impossible de proposer un adversaire');
    } finally {
      setProposing(false);
    }
  }, [p.engines.length]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api.getProfile()
      .then((prof) => {
        if (cancelled) return;
        setProfile(prof);
        setDraftName(prof.name);
        setDraftElo(prof.elo);
        p.onProfileLoaded(prof);
      })
      .catch((e) => { if (!cancelled) setErr(e instanceof Error ? e.message : 'Erreur chargement profil'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (p.profile) {
      setProfile(p.profile);
      setDraftElo(p.profile.elo);
    }
  }, [p.profile]);

  useEffect(() => {
    if (profile && !opponent && !p.activeMatch && p.engines.length > 0 && !lastResult) {
      void loadOpponent();
    }
  }, [profile, opponent, p.activeMatch, p.engines.length, lastResult, loadOpponent]);

  // Enregistrement automatique du résultat en fin de partie (1 seule fois par match)
  useEffect(() => {
    const match = p.activeMatch;
    if (!match || p.phase !== 'over' || p.status.result === '*') return;
    if (recordedIdRef.current === match.id) return;
    recordedIdRef.current = match.id;
    const res = p.status.result;
    const outcome = res === '1/2-1/2'
      ? 'draw'
      : ((res === '1-0' && match.opponent.playerColor === 'w') || (res === '0-1' && match.opponent.playerColor === 'b'))
        ? 'win'
        : 'loss';
    api.recordCompetitionResult({
      opponentName: match.opponent.displayName,
      opponentElo: match.opponent.elo,
      engineId: match.opponent.engineId,
      ...(match.opponent.personality ? { personality: match.opponent.personality } : {}),
      playerColor: match.opponent.playerColor,
      result: res,
      outcome,
      mode: 'competition',
      ...(p.movesCount !== undefined ? { movesCount: p.movesCount } : {}),
      ...(p.openingName ? { openingName: p.openingName } : {}),
      ...(p.pgn ? { pgn: p.pgn } : {}),
    }).then(async (payload) => {
      let nextProf = payload.profile;
      if (match.opponent.personalityMeta) {
        nextProf = await api.recordPersonalityDuel(match.opponent.personalityMeta.id, outcome).catch(() => payload.profile);
      }
      setProfile(nextProf);
      setDraftElo(nextProf.elo);
      p.onProfileLoaded(nextProf);
      setLastResult({ record: payload.record, update: payload.update });
    }).catch((e) => setErr(e instanceof Error ? e.message : 'Erreur sauvegarde Elo'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.activeMatch, p.phase, p.status.result]);

  const inMatch = Boolean(p.activeMatch) && (p.phase === 'starting' || p.phase === 'running' || p.phase === 'paused');

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErr(null);
    try {
      const updated = await api.updateProfile({
        name: draftName.trim() || 'Joueur',
        elo: Math.max(ELO_MIN, Math.min(ELO_MAX, Math.round(draftElo))),
        resetHistory,
      });
      setProfile(updated);
      setDraftName(updated.name);
      setDraftElo(updated.elo);
      setResetHistory(false);
      setEditing(false);
      p.onProfileLoaded(updated);
      setLastResult(null);
      await loadOpponent();
    } catch (er) {
      setErr(er instanceof Error ? er.message : 'Erreur mise à jour profil');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <section className="panel" aria-label="Compétition"><h2>Compétition</h2><p className="muted">Chargement du profil…</p></section>;
  }

  const renderOpponentCard = (opp: CompetitionOpponent) => {
    const meta = opp.personalityMeta;
    const winDelta = profile ? computeEloUpdate({ playerElo: profile.elo, opponentElo: opp.elo, outcome: 'win', gamesPlayed: profile.gamesPlayed }).delta : null;
    const lossDelta = profile ? computeEloUpdate({ playerElo: profile.elo, opponentElo: opp.elo, outcome: 'loss', gamesPlayed: profile.gamesPlayed }).delta : null;

    return (
      <div className="profile" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="row" style={{ gap: 11, alignItems: 'flex-start' }}>
          {meta && (
            <img
              src={meta.portraitUrl}
              alt={meta.name}
              style={{
                width: 56,
                height: 70,
                objectFit: 'cover',
                objectPosition: 'center 18%',
                borderRadius: 8,
                border: '1px solid var(--border-accent)',
                flexShrink: 0,
              }}
            />
          )}
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div className="row between" style={{ gap: 6 }}>
              <strong style={{ font: '600 17px/1.15 var(--display)', color: 'var(--text)' }} className="truncate">
                {opp.displayName}
              </strong>
              <span className="chip mono" style={{ color: 'var(--accent-hi)', borderColor: 'var(--border-accent)' }}>
                {opp.elo} Elo
              </span>
            </div>
            {meta && (
              <>
                <div className="small" style={{ color: 'var(--accent-hi)' }}>{meta.epithet}</div>
                <div className="row wrap">
                  <span className="chip">{getLeagueInfo(meta.league).shortLabel}</span>
                  <span className="chip">{meta.temperament}</span>
                  <span className="chip">{dialectLabel(meta.dialect)}</span>
                </div>
              </>
            )}
          </div>
        </div>
        {winDelta !== null && lossDelta !== null && (
          <div className="row between small muted">
            <span>Camp : <strong style={{ color: 'var(--text)' }}>{opp.playerColor === 'w' ? 'Blancs' : 'Noirs'}</strong></span>
            <span className="mono">
              Enjeu : <span className="pos">+{winDelta}</span> / <span className="neg">{lossDelta}</span>
            </span>
          </div>
        )}
        {meta && p.onInspectMeta && (
          <button type="button" onClick={() => p.onInspectMeta!(meta)}>
            <Icon name="info" size={14} />
            Consulter la fiche complète
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="comp-stack">
      {err && (
        <div className="banner err" role="alert">
          <span>{err}</span>
          <button type="button" onClick={() => setErr(null)} aria-label="Fermer">
            <Icon name="close" size={15} />
          </button>
        </div>
      )}

      {profile && (
        <section className="panel" aria-label="Profil joueur">
          <div className="row between">
            <h2>Profil Compétition</h2>
            <button type="button" onClick={() => setEditing((v) => !v)} disabled={inMatch}>
              <Icon name="edit" size={14} />
              {editing ? 'Fermer' : 'Niveau'}
            </button>
          </div>
          <div className="row between" style={{ marginTop: 6 }}>
            <div>
              <strong>{profile.name}</strong>
              <div className="muted small tabular">
                {profile.gamesPlayed} partie{profile.gamesPlayed > 1 ? 's' : ''} · {profile.wins}V / {profile.draws}N / {profile.losses}D · K={fideKFactor(profile.elo, profile.gamesPlayed)}
              </div>
            </div>
            <div className="elo-badge mono">{profile.elo}</div>
          </div>

          {editing && (
            <form className="comp-form" onSubmit={saveProfile}>
              <label>
                Pseudo
                <input type="text" maxLength={40} value={draftName} onChange={(e) => setDraftName(e.target.value)} />
              </label>
              <label>
                Niveau Elo ({ELO_MIN}–{ELO_MAX})
                <input
                  type="number" min={ELO_MIN} max={ELO_MAX} value={draftElo}
                  onChange={(e) => setDraftElo(Number(e.target.value))}
                />
              </label>
              <div className="row wrap">
                {PRESETS.map((pr) => (
                  <button key={pr.elo} type="button" className={draftElo === pr.elo ? 'on' : ''} onClick={() => setDraftElo(pr.elo)}>
                    {pr.label} ({pr.elo})
                  </button>
                ))}
              </div>
              <label className="check small">
                <input type="checkbox" checked={resetHistory} onChange={(e) => setResetHistory(e.target.checked)} />
                Réinitialiser l'historique et le bilan
              </label>
              <button className="primary" type="submit" disabled={saving}>
                <Icon name="check" size={15} />
                {saving ? 'Enregistrement…' : 'Appliquer le niveau'}
              </button>
            </form>
          )}
        </section>
      )}

      <section className="panel" aria-label="Match de compétition">
        <h2>Adversaire classé</h2>
        {p.engines.length === 0 ? (
          <p className="note">Aucun moteur configuré. <button type="button" className="link" onClick={p.onOpenEngines}>Ajouter un moteur UCI</button></p>
        ) : inMatch && p.activeMatch ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {renderOpponentCard(p.activeMatch.opponent)}
            <p className="muted small">
              Annulation et analyse désactivées en match classé.
            </p>
            <div className="row wrap">
              {p.phase === 'running' && (
                <button type="button" onClick={() => p.onResign(p.activeMatch!.opponent.playerColor)}>
                  <Icon name="flag" size={15} />
                  Abandonner
                </button>
              )}
              <button type="button" onClick={() => { p.onStop(); p.onClearMatch(); }}>
                <Icon name="stop" size={15} />
                Arrêter (non classé)
              </button>
            </div>
          </div>
        ) : lastResult ? (
          <div className="comp-result">
            <div className="row between">
              <strong>
                {lastResult.record.outcome === 'win' ? 'Victoire' : lastResult.record.outcome === 'draw' ? 'Partie nulle' : 'Défaite'}
              </strong>
              <span className={`elo-delta mono ${lastResult.record.eloDelta >= 0 ? 'pos' : 'neg'}`}>
                {lastResult.record.eloDelta >= 0 ? `+${lastResult.record.eloDelta}` : lastResult.record.eloDelta} Elo
              </span>
            </div>
            <p className="small mono" style={{ margin: '8px 0 10px' }}>
              {lastResult.record.eloBefore} → <strong>{lastResult.record.eloAfter}</strong> (vs {lastResult.record.opponentName}, {lastResult.record.opponentElo})
            </p>
            <button
              type="button"
              className="primary"
              onClick={() => {
                setLastResult(null);
                p.onClearMatch();
                void loadOpponent();
              }}
            >
              Adversaire suivant
              <Icon name="chevronRight" size={15} />
            </button>
          </div>
        ) : opponent && profile ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {renderOpponentCard(opponent)}
            <div className="row wrap">
              <span className="muted small">Cadence :</span>
              {CADENCES.map((c, idx) => (
                <button key={c.label} type="button" className={cadenceIdx === idx ? 'on' : ''} onClick={() => setCadenceIdx(idx)}>
                  {c.label}
                </button>
              ))}
            </div>
            <div className="row wrap">
              <button
                type="button"
                className="primary"
                style={{ flex: 1 }}
                onClick={() => {
                  setLastResult(null);
                  p.onStartMatch(opponent, CADENCES[cadenceIdx]!);
                }}
              >
                <Icon name="play" size={16} />
                Lancer la partie
              </button>
              <button type="button" onClick={() => void loadOpponent()} disabled={proposing}>
                <Icon name="reset" size={15} />
                {proposing ? 'Tirage…' : 'Autre'}
              </button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => void loadOpponent()} disabled={proposing}>
            Proposer un adversaire
          </button>
        )}
      </section>

      {profile && (
        <section className="panel" aria-label="Courbe Elo et historique récent">
          <h2>Courbe Elo & Historique</h2>
          <EloCurveChart profile={profile} compact />
          {profile.history.length > 0 && (
            <ul className="comp-history" style={{ marginTop: 10 }}>
              {profile.history.slice(0, 10).map((h) => (
                <li key={h.id} className="row between small">
                  <span className="truncate">{h.opponentName} ({h.opponentElo})</span>
                  <span className="row" style={{ gap: 6, flexShrink: 0 }}>
                    <span className="mono">
                      {h.outcome === 'win' ? 'V' : h.outcome === 'draw' ? 'N' : 'D'}{' '}
                      <span className={h.eloDelta >= 0 ? 'pos' : 'neg'}>
                        {h.eloDelta >= 0 ? `+${h.eloDelta}` : h.eloDelta}
                      </span>
                    </span>
                    {h.pgn && p.onReplayPgn && (
                      <button
                        type="button"
                        onClick={() => p.onReplayPgn?.(h)}
                        style={{ padding: '1px 6px', minHeight: 20, fontSize: 11 }}
                        title="Revoir cette partie"
                      >
                        Revoir
                      </button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
