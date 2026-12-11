import { useState } from 'react';
import type { AiConfigPatch, AiStatusResponse, AiTestResponse, OpeningBooksConfig } from '@rcg/shared';
import { PathPickerInput } from '../ui/FilePickerModal';
import { Icon } from '../ui/Icon';
import { AiSettingsSection } from './AiSettingsSection';

export interface AppOpeningPrefs {
  /** Afficher les flèches de variantes d'ouvertures sur le plateau 2D/3D */
  showOpeningArrows: boolean;
  /** Guider les premiers coups par flèches ECO en mode Partie (hors Compétition) */
  guideInGame: boolean;
  /** Dans Ouvertures (mode Guidé), poursuivre le conseil avec le moteur UCI au-delà du livre ECO */
  continueWithEngine: boolean;
}

export const DEFAULT_OPENING_PREFS: AppOpeningPrefs = {
  showOpeningArrows: true,
  guideInGame: true,
  continueWithEngine: true,
};

const PREFS_STORAGE = 'mychess.openingPrefs.v1';

export function loadOpeningPrefs(): AppOpeningPrefs {
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE);
    if (!raw) return DEFAULT_OPENING_PREFS;
    const p = JSON.parse(raw) as Partial<AppOpeningPrefs>;
    return {
      showOpeningArrows: typeof p.showOpeningArrows === 'boolean' ? p.showOpeningArrows : DEFAULT_OPENING_PREFS.showOpeningArrows,
      guideInGame: typeof p.guideInGame === 'boolean' ? p.guideInGame : DEFAULT_OPENING_PREFS.guideInGame,
      continueWithEngine: typeof p.continueWithEngine === 'boolean' ? p.continueWithEngine : DEFAULT_OPENING_PREFS.continueWithEngine,
    };
  } catch {
    return DEFAULT_OPENING_PREFS;
  }
}

export function saveOpeningPrefs(prefs: AppOpeningPrefs): void {
  try {
    window.localStorage.setItem(PREFS_STORAGE, JSON.stringify(prefs));
  } catch { /* sandbox / CSP */ }
}

interface Props {
  booksConfig: OpeningBooksConfig;
  prefs: AppOpeningPrefs;
  onPrefsChange: (next: AppOpeningPrefs) => void;
  showArrows: boolean;
  onShowArrowsChange: (enabled: boolean) => void;
  moveCheckEnabled: boolean;
  onMoveCheckChange: (enabled: boolean) => void;
  hasAdvisorEngine: boolean;
  onSaveBooksDir: (dir: string | null) => Promise<OpeningBooksConfig>;
  onRefreshBooks: () => Promise<void>;
  aiStatus?: AiStatusResponse;
  onSaveAiConfig?: (patch: AiConfigPatch) => Promise<AiStatusResponse>;
  onTestAiConnection?: () => Promise<AiTestResponse>;
  onTestAiVoice?: () => Promise<void>;
  onClose: () => void;
}

export function SettingsModal({
  booksConfig, prefs, onPrefsChange, showArrows, onShowArrowsChange, moveCheckEnabled, onMoveCheckChange, hasAdvisorEngine,
  onSaveBooksDir, onRefreshBooks, aiStatus, onSaveAiConfig, onTestAiConnection, onTestAiVoice, onClose,
}: Props) {
  const [dirInput, setDirInput] = useState(booksConfig.dir ?? '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const saveDir = async (override?: string) => {
    const trimmed = (override ?? dirInput).trim();
    setBusy(true);
    setMsg(null);
    try {
      const updated = await onSaveBooksDir(trimmed || null);
      setDirInput(updated.dir ?? '');
      if (!updated.dir) {
        setMsg({ ok: true, text: "Dossier d'opening books effacé." });
      } else {
        const n = updated.books.length;
        setMsg({
          ok: true,
          text: n > 0
            ? `${n} livre${n > 1 ? 's' : ''} Polyglot (.bin) détecté${n > 1 ? 's' : ''} — disponible${n > 1 ? 's' : ''} dans toute l'application.`
            : 'Dossier enregistré, mais aucun fichier .bin trouvé.',
        });
      }
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Erreur' });
    } finally {
      setBusy(false);
    }
  };

  const clearDir = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await onSaveBooksDir(null);
      setDirInput('');
      setMsg({ ok: true, text: "Dossier d'opening books effacé." });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Erreur' });
    } finally {
      setBusy(false);
    }
  };

  const refresh = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await onRefreshBooks();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Erreur' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-label="Paramètres généraux" onClick={(e) => e.stopPropagation()}>
        <header className="modal-head">
          <h2>Paramètres</h2>
          <button type="button" onClick={onClose} aria-label="Fermer"><Icon name="close" size={16} /></button>
        </header>

        <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h3 style={{ margin: 0 }}>Livres d'ouvertures (Opening Books)</h3>
          <p className="muted small" style={{ margin: 0 }}>
            Configuré une seule fois ici, ce dossier de livres Polyglot (<code>.bin</code>) est utilisé partout dans l'application :
            mode <strong>Aléatoire</strong>, <strong>Partie Classique</strong> et <strong>Compétition</strong>.
          </p>

          <form
            onSubmit={(e) => { e.preventDefault(); void saveDir(); }}
            style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
          >
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: 'var(--muted)' }}>
              Dossier des opening books (chemin absolu)
              <PathPickerInput
                mode="dir"
                value={dirInput}
                onChange={setDirInput}
                onPick={(picked) => { void saveDir(picked); }}
                placeholder="/chemin/vers/books"
                title="Choisir le dossier des opening books"
              />
            </label>
            <div className="row wrap">
              <button type="submit" className="primary" disabled={busy}>
                <Icon name="save" size={16} />{busy ? 'Enregistrement…' : 'Enregistrer'}
              </button>
              {booksConfig.dir && (
                <button type="button" disabled={busy} onClick={() => void refresh()}>
                  <Icon name="reset" size={16} />Actualiser
                </button>
              )}
              {booksConfig.dir && (
                <button type="button" disabled={busy} onClick={() => void clearDir()}>
                  Effacer
                </button>
              )}
            </div>
          </form>

          {msg && <p className={msg.ok ? 'note ok' : 'note err'} role="status">{msg.text}</p>}
          {booksConfig.error && <p className="note err" role="alert">{booksConfig.error}</p>}

          <div className="row between">
            <span className="muted small">Livres détectés</span>
            <span className="chip mono">{booksConfig.books.length} .bin</span>
          </div>
          {!booksConfig.dir ? (
            <p className="muted small" style={{ margin: 0 }}>Aucun dossier configuré : les moteurs utilisent leur livre par défaut.</p>
          ) : booksConfig.books.length === 0 ? (
            <p className="muted small" style={{ margin: 0 }}>Aucun fichier <code>.bin</code> trouvé dans <span className="mono">{booksConfig.dir}</span>.</p>
          ) : (
            <ul className="fs-list" aria-label="Liste des livres d'ouvertures" style={{ maxHeight: 160 }}>
              {booksConfig.books.map((b) => (
                <li key={b.path} className="row between" style={{ padding: '5px 8px' }}>
                  <span className="truncate">{b.label}</span>
                  <span className="muted mono small truncate" title={b.path}>{b.fileName}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
          <h3 style={{ margin: 0 }}>Guidage des ouvertures &amp; conseil</h3>
          <label className="check">
            <input
              type="checkbox"
              checked={showArrows}
              onChange={(e) => onShowArrowsChange(e.target.checked)}
            />
            <span>Afficher les flèches sur l'échiquier en mode Partie &amp; Bases (aussi activable via « Flèches ON/OFF » au-dessus du plateau)</span>
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={prefs.showOpeningArrows}
              onChange={(e) => onPrefsChange({ ...prefs, showOpeningArrows: e.target.checked })}
            />
            <span>Afficher les flèches de variantes d'ouvertures sur l'échiquier</span>
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={prefs.guideInGame}
              onChange={(e) => onPrefsChange({ ...prefs, guideInGame: e.target.checked })}
            />
            <span>Guider les premiers coups par flèches ECO en mode Partie (hors Compétition)</span>
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={prefs.continueWithEngine}
              onChange={(e) => onPrefsChange({ ...prefs, continueWithEngine: e.target.checked })}
            />
            <span>Dans Ouvertures, poursuivre le conseil avec le moteur UCI au-delà du livre ECO</span>
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={moveCheckEnabled}
              disabled={!hasAdvisorEngine}
              onChange={(e) => onMoveCheckChange(e.target.checked)}
            />
            <span>
              Demander « Es-tu sûr de ton coup ? » sur grosse gaffe uniquement (lance Stockfish en arrière-plan ; moteur arrêté si décoché)
            </span>
          </label>
        </section>

        {aiStatus && onSaveAiConfig && onTestAiConnection && (
          <AiSettingsSection
            status={aiStatus}
            onSave={onSaveAiConfig}
            onTest={onTestAiConnection}
            onTestVoice={onTestAiVoice}
          />
        )}

        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" onClick={onClose}>Fermer</button>
        </div>
      </div>
    </div>
  );
}
