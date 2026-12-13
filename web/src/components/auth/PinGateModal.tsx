import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { api } from '../../services/apiClient';
import styles from './PinGateModal.module.css';

interface PinGateProps {
  children: ReactNode;
}

type GateState = 'checking' | 'locked' | 'unlocked';

/** Garde optionnelle : affiche un écran PIN uniquement si le serveur a été lancé avec `--pin`. */
export function PinGate({ children }: PinGateProps) {
  const [state, setState] = useState<GateState>('checking');
  const [pin, setPin] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.authStatus()
      .then((res) => {
        if (!active) return;
        setState(res.pinRequired && !res.authenticated ? 'locked' : 'unlocked');
      })
      .catch(() => {
        if (!active) return;
        setState('unlocked');
      });
    return () => { active = false; };
  }, []);

  if (state === 'checking') {
    return null;
  }

  if (state === 'unlocked') {
    return <>{children}</>;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = pin.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await api.authUnlock(trimmed);
      setState('unlocked');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Code PIN incorrect');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className={styles.backdrop}>
      <section className={styles.card} aria-labelledby="pin-gate-title">
        <header className={styles.header}>
          <span className={styles.kicker}>SquareOne · Accès Réseau Local</span>
          <h1 id="pin-gate-title" className={styles.title}>Code PIN requis</h1>
          <p className={styles.subtitle}>
            Saisissez le code affiché dans le terminal de la machine hôte pour accéder à l’échiquier.
          </p>
        </header>
        <form className={styles.form} onSubmit={(e) => { void handleSubmit(e); }}>
          <label className={styles.label}>
            Code d’accès
            <input
              type="password"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              className={styles.input}
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="••••••"
              disabled={submitting}
            />
          </label>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <button type="submit" className={styles.submit} disabled={submitting || !pin.trim()}>
            {submitting ? 'Vérification…' : 'Déverrouiller'}
          </button>
        </form>
      </section>
    </main>
  );
}
