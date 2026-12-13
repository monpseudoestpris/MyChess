/** Contrats partagés pour le Prof d'échecs IA optionnel (Google Vertex AI). */

export type AiAuthMode = 'auto' | 'adc' | 'api-key';

export type AiEffectiveAuth = 'api-key' | 'adc' | 'none';

export type AiErrorCode =
  | 'unconfigured'
  | 'disabled'
  | 'offline'
  | 'auth'
  | 'quota'
  | 'model'
  | 'timeout'
  | 'rate-limit'
  | 'invalid';

export interface AiModelPreset {
  id: string;
  label: string;
  hint: string;
}

export const DEFAULT_AI_MODEL = 'gemini-3.8-flash';
export const DEFAULT_AI_LOCATION = 'global';
export const DEFAULT_AI_VOICE = 'fr-FR-Chirp3-HD-Charon';

export interface AiVoicePreset {
  id: string;
  label: string;
  hint: string;
}

export const AI_VOICE_PRESETS: readonly AiVoicePreset[] = [
  {
    id: 'fr-FR-Chirp3-HD-Charon',
    label: 'Charon · Homme sérieux HD (Chirp 3)',
    hint: 'Voix masculine grave, posée et naturelle (recommandée).',
  },
  {
    id: 'fr-FR-Chirp3-HD-Orus',
    label: 'Orus · Homme ferme HD (Chirp 3)',
    hint: 'Voix masculine assurée et autoritaire.',
  },
  {
    id: 'fr-FR-Studio-D',
    label: 'Studio D · Homme posé (Studio)',
    hint: 'Voix masculine broadcast très calme et articulée.',
  },
  {
    id: 'fr-FR-Neural2-G',
    label: 'Neural2 G · Homme classique (rapide)',
    hint: 'Voix masculine claire et économique.',
  },
];

export const AI_MODEL_PRESETS: readonly AiModelPreset[] = [
  {
    id: 'gemini-3.8-flash',
    label: 'Gemini 3.8 Flash (ultra-rapide · recommandé)',
    hint: 'Réponses en ~1 s, idéal pour les commentaires en direct et le Mode Coach.',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite (instantané & économique)',
    hint: 'Le plus rapide et léger pour les commentaires coup par coup.',
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen (raisonnement rapide)',
    hint: 'Modèle Gemini 4 polyvalent (plus lent à cause du thinking).',
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon (approfondi)',
    hint: 'Explications stratégiques plus riches et synthèses de bilan détaillées.',
  },
  {
    id: 'gemini-4-carbon',
    label: 'Gemini 4 Carbon (expert)',
    hint: 'Modèle de pointe pour les analyses complexes (le plus lent).',
  },
];

export const AI_LOCATION_PRESETS: readonly string[] = [
  'global',
  'europe-west1',
  'europe-west4',
  'us-central1',
];

export interface AiStatusResponse {
  /** Une config utilisable existe (clé API ou projet GCP en mode ADC). */
  configured: boolean;
  /** Interrupteur global utilisateur (Paramètres). */
  enabled: boolean;
  /** Prêt à recevoir des requêtes (configured && enabled). */
  available: boolean;
  authMode: AiAuthMode;
  effectiveAuth: AiEffectiveAuth;
  project: string | null;
  location: string;
  model: string;
  voiceEnabled: boolean;
  voiceName: string;
  hasApiKey: boolean;
  /** Indique si certains champs viennent des variables d'environnement. */
  fromRuntimeVars: {
    project: boolean;
    location: boolean;
    model: boolean;
    apiKey: boolean;
  };
  lastErrorCode: AiErrorCode | null;
}

export interface AiConfigPatch {
  enabled?: boolean;
  authMode?: AiAuthMode;
  project?: string | null;
  location?: string | null;
  model?: string | null;
  voiceEnabled?: boolean;
  voiceName?: string | null;
  /** `null` ou `""` efface la clé stockée ; `undefined` la conserve inchangée. */
  apiKey?: string | null;
}

export interface AiTestResponse {
  ok: boolean;
  model: string;
  latencyMs?: number;
  error?: string;
  code?: AiErrorCode;
}

export type AiCoachKind =
  | 'explain-move'
  | 'live-commentary'
  | 'review-summary'
  | 'hint';

export interface AiAlternativeLine {
  san: string;
  evalText?: string;
  pvSan?: string[];
}

export interface AiGmStyleMove {
  san: string;
  pvSan?: string[];
  matchesPlayed?: boolean;
  differsFromStockfish?: boolean;
}

export interface AiPositionContext {
  fen: string;
  fenBefore?: string;
  sideToMove?: 'w' | 'b';
  playerColor?: 'w' | 'b';
  moveNumber?: number;
  playedSan?: string;
  bestSan?: string;
  classification?: string;
  evalBeforeText?: string;
  evalAfterText?: string;
  cpLoss?: number;
  winLoss?: number;
  openingName?: string;
  openingEco?: string;
  phase?: 'opening' | 'middlegame' | 'endgame';
  alternatives?: AiAlternativeLine[];
  dangers?: string[];
  recentMovesSan?: string[];
  /** Historique complet des coups SAN depuis le début de la partie (jusqu'à 300 demi-coups). */
  gameMovesSan?: string[];
  /** Uniquement pour `hint` (Problèmes / SRS) : le modèle ne doit jamais le révéler. */
  hiddenSolutionSan?: string;
  puzzleThemes?: string[];
  hintLevel?: 1 | 2;
  /** Identifiant de la personnalité Grand Maître du Coach (validé sur liste blanche serveur). */
  coachPersonaId?: string | null;
  /** Coup préféré du moteur Rodent sous la personnalité du Grand Maître. */
  gmStyleMove?: AiGmStyleMove;
}

export interface AiReviewSummaryContext {
  whiteName?: string;
  blackName?: string;
  playerColor?: 'w' | 'b';
  result?: string;
  openingName?: string;
  openingEco?: string;
  totalPlies: number;
  whiteAccuracy?: number;
  blackAccuracy?: number;
  whiteAcpl?: number;
  blackAcpl?: number;
  counts?: {
    blunders: number;
    mistakes: number;
    inaccuracies: number;
    missedOpportunities: number;
  };
  turningPoints: Array<{
    moveLabel: string;
    playedSan: string;
    bestSan?: string;
    classification: string;
    evalText?: string;
    cpLoss?: number;
  }>;
  coachPersonaId?: string | null;
}

export type AiCoachRequest =
  | {
      kind: 'explain-move' | 'live-commentary' | 'hint';
      context: AiPositionContext;
    }
  | {
      kind: 'review-summary';
      context: AiReviewSummaryContext;
    };

export interface AiCoachResponse {
  text: string;
  model: string;
  latencyMs: number;
}

export interface AiChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

export interface AiChatRequest {
  context: AiPositionContext;
  messages: AiChatMessage[];
}

export interface AiChatResponse {
  reply: string;
  model: string;
  latencyMs: number;
}

export interface AiSpeakRequest {
  text: string;
}

export interface AiSpeakResponse {
  audioBase64: string;
  mimeType: 'audio/mpeg';
  voice: string;
  latencyMs: number;
}
