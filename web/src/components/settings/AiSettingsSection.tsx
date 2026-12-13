import { useEffect, useState } from 'react';
import {
  AI_LOCATION_PRESETS,
  AI_MODEL_PRESETS,
  AI_VOICE_PRESETS,
  DEFAULT_AI_MODEL,
  type AiAuthMode,
  type AiConfigPatch,
  type AiStatusResponse,
  type AiTestResponse,
} from '@rcg/shared';
import styles from './AiSettingsSection.module.css';

interface Props {
  status: AiStatusResponse;
  onSave: (patch: AiConfigPatch) => Promise<AiStatusResponse>;
  onTest: () => Promise<AiTestResponse>;
  onTestVoice?: () => Promise<void>;
}

const KNOWN_MODEL_IDS = new Set(AI_MODEL_PRESETS.map((m) => m.id));

export function AiSettingsSection({ status, onSave, onTest, onTestVoice }: Props) {
  const [enabled, setEnabled] = useState(status.enabled);
  const [authMode, setAuthMode] = useState<AiAuthMode>(status.authMode);
  const [project, setProject] = useState(status.project ?? '');
  const [location, setLocation] = useState(status.location);
  const [modelPreset, setModelPreset] = useState(
    KNOWN_MODEL_IDS.has(status.model) ? status.model : '__custom__',
  );
  const [customModel, setCustomModel] = useState(status.model);
  const [voiceEnabled, setVoiceEnabled] = useState(status.voiceEnabled);
  const [voiceName, setVoiceName] = useState(status.voiceName);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testingVoice, setTestingVoice] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setEnabled(status.enabled);
    setAuthMode(status.authMode);
    setProject(status.project ?? '');
    setLocation(status.location);
    setVoiceEnabled(status.voiceEnabled);
    setVoiceName(status.voiceName);
    if (KNOWN_MODEL_IDS.has(status.model)) {
      setModelPreset(status.model);
      setCustomModel(status.model);
    } else {
      setModelPreset('__custom__');
      setCustomModel(status.model);
    }
  }, [status]);

  const effectiveModel = modelPreset === '__custom__' ? customModel.trim() : modelPreset;

  const handleSave = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const patch: AiConfigPatch = {
        enabled,
        authMode,
        project: project.trim() || null,
        location: location.trim() || 'global',
        model: effectiveModel || DEFAULT_AI_MODEL,
        voiceEnabled,
        voiceName,
      };
      if (apiKeyInput.trim()) {
        patch.apiKey = apiKeyInput.trim();
      }
      const next = await onSave(patch);
      setApiKeyInput('');
      let text: string;
      if (next.available) {
        text = `Configuration enregistrée (${next.effectiveAuth === 'api-key' ? 'Clé API' : 'ADC gcloud'} · ${next.model}).`;
      } else if (!next.enabled) {
        text = 'Configuration enregistrée. Coche « Activer le Prof d’échecs IA » pour l’utiliser.';
      } else if (next.authMode === 'api-key') {
        text = 'Configuration enregistrée, mais il manque une Clé API Vertex AI.';
      } else {
        text = 'Configuration enregistrée, mais il manque ton Project ID GCP (ex. flashback-education) pour utiliser ADC gcloud.';
      }
      setFeedback({ ok: next.available, text });
    } catch (e) {
      setFeedback({ ok: false, text: e instanceof Error ? e.message : 'Erreur d’enregistrement' });
    } finally {
      setBusy(false);
    }
  };

  const handleClearKey = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await onSave({ apiKey: null });
      setApiKeyInput('');
      setFeedback({ ok: true, text: 'Clé API locale effacée.' });
    } catch (e) {
      setFeedback({ ok: false, text: e instanceof Error ? e.message : 'Erreur' });
    } finally {
      setBusy(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setFeedback(null);
    try {
      const res = await onTest();
      if (res.ok) {
        setFeedback({
          ok: true,
          text: `Connexion Vertex AI réussie (${res.model}${res.latencyMs !== undefined ? ` · ${res.latencyMs} ms` : ''}).`,
        });
      } else {
        setFeedback({ ok: false, text: res.error ?? 'Échec du test de connexion Vertex AI.' });
      }
    } catch (e) {
      setFeedback({ ok: false, text: e instanceof Error ? e.message : 'Erreur réseau' });
    } finally {
      setTesting(false);
    }
  };

  const statusLabel = !status.configured
    ? 'Non configuré (hors ligne)'
    : !status.enabled
      ? 'Désactivé'
      : status.lastErrorCode === 'offline'
        ? 'Hors ligne'
        : `Actif · ${status.effectiveAuth === 'api-key' ? 'Clé API' : 'ADC'}`;

  return (
    <section className={styles.section} aria-label="Prof d'échecs IA (Google Vertex AI)">
      <div className={styles.head}>
        <h3 className={styles.title}>Prof d'échecs IA (Google Vertex AI · optionnel)</h3>
        <span
          className={`${styles.badge} ${
            status.available && status.lastErrorCode !== 'offline'
              ? styles.badgeOk
              : status.configured
                ? styles.badgeWarn
                : ''
          }`}
        >
          {statusLabel}
        </span>
      </div>

      <p className={styles.hint}>
        Totalement facultatif : si tu es hors ligne ou sans configuration Vertex AI, les fonctions IA se désactivent
        sans impacter le reste de l'application (et restent toujours coupées en Compétition FIDE).
      </p>

      <label className="check">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
        />
        <span>Activer le Prof d'échecs IA (Coach, Bilan, Discussion, Indices sans spoiler, Commentaire à la demande)</span>
      </label>

      <div className={styles.grid}>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Authentification</span>
          <select
            className={styles.select}
            value={authMode}
            onChange={(e) => setAuthMode(e.target.value as AiAuthMode)}
          >
            <option value="auto">Automatique (Clé API sinon ADC gcloud)</option>
            <option value="adc">ADC Google Cloud (gcloud / compte de service)</option>
            <option value="api-key">Clé API Vertex AI (Express)</option>
          </select>
        </label>

        <label className={styles.field}>
          <span className={styles.fieldLabel}>
            Project ID GCP {status.fromRuntimeVars.project ? '(env)' : ''}
          </span>
          <input
            className={styles.input}
            type="text"
            value={project}
            disabled={status.fromRuntimeVars.project}
            placeholder="ex. mon-projet-squareone"
            onChange={(e) => setProject(e.target.value)}
          />
        </label>

        <label className={styles.field}>
          <span className={styles.fieldLabel}>
            Région Vertex {status.fromRuntimeVars.location ? '(env)' : ''}
          </span>
          <input
            className={styles.input}
            type="text"
            list="vertex-location-presets"
            value={location}
            disabled={status.fromRuntimeVars.location}
            placeholder="global"
            onChange={(e) => setLocation(e.target.value)}
          />
          <datalist id="vertex-location-presets">
            {AI_LOCATION_PRESETS.map((loc) => (
              <option key={loc} value={loc} />
            ))}
          </datalist>
        </label>

        <label className={styles.field}>
          <span className={styles.fieldLabel}>
            Modèle Gemini {status.fromRuntimeVars.model ? '(env)' : ''}
          </span>
          <select
            className={styles.select}
            value={modelPreset}
            disabled={status.fromRuntimeVars.model}
            onChange={(e) => {
              setModelPreset(e.target.value);
              if (e.target.value !== '__custom__') setCustomModel(e.target.value);
            }}
          >
            {AI_MODEL_PRESETS.map((m) => (
              <option key={m.id} value={m.id}>{m.label}</option>
            ))}
            <option value="__custom__">Autre ID de modèle…</option>
          </select>
        </label>
      </div>

      {modelPreset === '__custom__' && !status.fromRuntimeVars.model && (
        <label className={styles.field}>
          <span className={styles.fieldLabel}>ID de modèle Vertex AI personnalisé</span>
          <input
            className={styles.input}
            type="text"
            value={customModel}
            placeholder={`ex. ${DEFAULT_AI_MODEL}`}
            onChange={(e) => setCustomModel(e.target.value)}
          />
        </label>
      )}

      {/^gemini-4/i.test(effectiveModel) && (
        <p className={styles.hint}>
          Note : les modèles Gemini 4 sont plus profonds mais plus lents (préfère{' '}
          <strong>Gemini 3.8 Flash</strong> ou <strong>Gemini 3.5 Flash Lite</strong> pour des réponses rapides). En
          partie, le bouton <strong>Commenter</strong> met automatiquement la partie en pause pendant l'analyse.
        </p>
      )}

      <div className={styles.field}>
        <span className={styles.fieldLabel}>
          Clé API Vertex AI (optionnelle si tu utilises ADC gcloud){' '}
          {status.hasApiKey ? '· enregistrée' : ''}
        </span>
        <div className="row" style={{ gap: 6 }}>
          <input
            className={styles.input}
            type="password"
            autoComplete="off"
            value={apiKeyInput}
            disabled={status.fromRuntimeVars.apiKey}
            placeholder={status.hasApiKey ? '•••••••• (laisser vide pour conserver)' : 'Optionnel (stocké localement en 0600)'}
            onChange={(e) => setApiKeyInput(e.target.value)}
          />
          {status.hasApiKey && !status.fromRuntimeVars.apiKey && (
            <button type="button" onClick={handleClearKey} disabled={busy || testing}>
              Effacer
            </button>
          )}
        </div>
      </div>

      <div className={styles.grid}>
        <label className="check" style={{ alignSelf: 'center' }}>
          <input
            type="checkbox"
            checked={voiceEnabled}
            onChange={(e) => setVoiceEnabled(e.target.checked)}
          />
          <span>Voix parlée du Coach (Google Cloud Text-to-Speech)</span>
        </label>

        <label className={styles.field}>
          <span className={styles.fieldLabel}>Voix du Prof IA</span>
          <select
            className={styles.select}
            value={voiceName}
            disabled={!voiceEnabled}
            onChange={(e) => setVoiceName(e.target.value)}
          >
            {AI_VOICE_PRESETS.map((v) => (
              <option key={v.id} value={v.id}>{v.label}</option>
            ))}
          </select>
        </label>
      </div>

      <div className={styles.actions}>
        <button type="button" className="primary" onClick={handleSave} disabled={busy || testing || testingVoice}>
          {busy ? 'Enregistrement…' : 'Enregistrer'}
        </button>
        <button type="button" onClick={handleTest} disabled={busy || testing || testingVoice || !status.configured}>
          {testing ? 'Test en cours…' : 'Tester la connexion'}
        </button>
        {onTestVoice && (
          <button
            type="button"
            disabled={busy || testing || testingVoice || !status.available || !status.voiceEnabled}
            onClick={async () => {
              setTestingVoice(true);
              setFeedback(null);
              try {
                await onTestVoice();
              } catch (e) {
                setFeedback({ ok: false, text: e instanceof Error ? e.message : 'Erreur audio' });
              } finally {
                setTestingVoice(false);
              }
            }}
          >
            {testingVoice ? 'Synthèse…' : '🔊 Tester la voix'}
          </button>
        )}
      </div>

      {feedback && (
        <p className={feedback.ok ? 'note ok' : 'note err'} role="status" style={{ margin: 0 }}>
          {feedback.text}
        </p>
      )}
    </section>
  );
}
