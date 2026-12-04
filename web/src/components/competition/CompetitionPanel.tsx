import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ELO_MAX, ELO_MIN, fideKFactor,
  type CompetitionMatchRecord, type CompetitionOpponent, type EloUpdateResult, type EngineConfig, type PlayerProfile,
} from '@rcg/shared';
import { api } from '../../services/apiClient';
import type { GameStatus } from '../../domain/chessGame';
import type { Phase } from '../../state/useChessApp';

interface Props {
  engines: EngineConfig[];
  phase: Phase;
  status: GameStatus;
  activeMatch: { id: string; opponent: CompetitionOpponent } | null;
  onStartMatch: (opponent: CompetitionOpponent, cadence: { baseMin: number; incSec: number }) => void;
  onResign: (side: 'w' | 'b') => void;
  onStop: () => void;
  onClearMatch: () => void;
  onProfileLoaded: (profile: PlayerProfile) => void;
  onOpenEngines: () => void;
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
    }).then((payload) => {
      setProfile(payload.profile);
      setDraftElo(payload.profile.elo);
      p.onProfileLoaded(payload.profile);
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

  return (
    <div className="comp-stack">
      {err && (
        <div className="banner err" role="alert">
          <span>{err}</span>
          <button onClick={() => setErr(null)} aria-label="Fermer">✕</button>
        </div>
      )}

      {profile && (
        <section className="panel" aria-label="Profil joueur">
          <div className="row between">
            <h2>Profil Compétition</h2>
            <button onClick={() => setEditing((v) => !v)} disabled={inMatch}>{editing ? 'Fermer' : '✎ Niveau'}</button>
          </div>
          <div className="row between" style={{ marginTop: 6 }}>
            <div>
              <strong>{profile.name}</strong>
              <div className="muted small">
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
              <button className="primary" type="submit" disabled={saving}>{saving ? 'Enregistrement…' : 'Appliquer le niveau'}</button>
            </form>
          )}
        </section>
      )}

      <section className="panel" aria-label="Match de compétition">
        <h2>Adversaire classé</h2>
        {p.engines.length === 0 ? (
          <p className="note">Aucun moteur configuré. <button className="link" onClick={p.onOpenEngines}>Ajouter un moteur UCI</button></p>
        ) : inMatch && p.activeMatch ? (
          <div className="comp-match">
            <div className="row between">
              <span><strong>{p.activeMatch.opponent.displayName}</strong></span>
              <span className="chip mono">{p.activeMatch.opponent.elo} Elo</span>
            </div>
            <p className="muted small">
              Vous jouez les <strong>{p.activeMatch.opponent.playerColor === 'w' ? 'Blancs' : 'Noirs'}</strong> · Annulation et analyse désactivées.
            </p>
            <div className="row wrap">
              {p.phase === 'running' && (
                <button onClick={() => p.onResign(p.activeMatch!.opponent.playerColor)}>Abandonner</button>
              )}
              <button onClick={() => { p.onStop(); p.onClearMatch(); }}>Arrêter (non classé)</button>
            </div>
          </div>
        ) : lastResult ? (
          <div className="comp-result">
            <div className="row between">
              <strong>
                {lastResult.record.outcome === 'win' ? 'Victoire !' : lastResult.record.outcome === 'draw' ? 'Partie nulle' : 'Défaite'}
              </strong>
              <span className={`elo-delta mono ${lastResult.record.eloDelta >= 0 ? 'pos' : 'neg'}`}>
                {lastResult.record.eloDelta >= 0 ? `+${lastResult.record.eloDelta}` : lastResult.record.eloDelta} Elo
              </span>
            </div>
            <p className="small mono" style={{ margin: '6px 0' }}>
              {lastResult.record.eloBefore} → <strong>{lastResult.record.eloAfter}</strong> (vs {lastResult.record.opponentName}, {lastResult.record.opponentElo})
            </p>
            <button
              className="primary"
              onClick={() => {
                setLastResult(null);
                p.onClearMatch();
                void loadOpponent();
              }}
            >
              Adversaire suivant →
            </button>
          </div>
        ) : opponent && profile ? (
          <div className="comp-match">
            <div className="row between">
              <strong>{opponent.displayName}</strong>
              <span className="chip mono">{opponent.elo} Elo (+{Math.max(0, opponent.elo - profile.elo)})</span>
            </div>
            <p className="muted small" style={{ margin: '6px 0' }}>
              Couleur tirée : <strong>{opponent.playerColor === 'w' ? 'Blancs' : 'Noirs'}</strong> · Toujours un peu plus fort que votre Elo ({profile.elo}).
            </p>
            <div className="row wrap" style={{ marginBottom: 8 }}>
              <span className="muted small">Cadence :</span>
              {CADENCES.map((c, idx) => (
                <button key={c.label} type="button" className={cadenceIdx === idx ? 'on' : ''} onClick={() => setCadenceIdx(idx)}>
                  {c.label}
                </button>
              ))}
            </div>
            <div className="row wrap">
              <button
                className="primary"
                onClick={() => {
                  setLastResult(null);
                  p.onStartMatch(opponent, CADENCES[cadenceIdx]!);
                }}
              >
                ▶ Lancer la partie
              </button>
              <button onClick={() => void loadOpponent()} disabled={proposing}>
                {proposing ? 'Tirage…' : '↻ Autre adversaire'}
              </button>
            </div>
          </div>
        ) : (
          <button onClick={() => void loadOpponent()} disabled={proposing}>Proposer un adversaire</button>
        )}
      </section>

      {profile && profile.history.length > 0 && (
        <section className="panel" aria-label="Historique compétition">
          <h2>Historique récent</h2>
          <ul className="comp-history">
            {profile.history.slice(0, 10).map((h) => (
              <li key={h.id} className="row between small">
                <span className="truncate">{h.opponentName} ({h.opponentElo})</span>
                <span className="mono">
                  {h.outcome === 'win' ? 'V' : h.outcome === 'draw' ? 'N' : 'D'}{' '}
                  <span className={h.eloDelta >= 0 ? 'pos' : 'neg'}>
                    {h.eloDelta >= 0 ? `+${h.eloDelta}` : h.eloDelta}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
