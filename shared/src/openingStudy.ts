/** Contrats partagés pour les études d'ouvertures commentées (Stockfish + Vertex AI). */

export type OpeningStudySide = 'w' | 'b' | 'both';

export type OpeningBranchVerdict = 'solid' | 'dubious' | 'mistake' | 'transposition';

export const MAX_OPENING_STUDIES = 200;
export const MAX_STUDY_PLIES = 24;
export const MAX_BRANCHES_PER_STUDY = 60;

export interface OpeningStudySummary {
  overview: string;
  pawnStructure: string;
  whitePlan: string;
  blackPlan: string;
}

export interface OpeningStudyMoveNote {
  /** Demi-coup 1-indexé (1..lineUci.length). */
  ply: number;
  san: string;
  uci: string;
  fenAfter: string;
  evalText: string;
  idea: string;
  plan: string;
  threatsOrTraps: string;
  /** Top coups Stockfish MultiPV sur la position après ce coup (pour affichage & exploration). */
  topReplies?: Array<{
    uci: string;
    san: string;
    evalText: string;
    pvSan?: string[];
  }>;
}

export interface OpeningBranchNote {
  /** Demi-coup 0-indexé de la position avant la déviation (0..lineUci.length). */
  ply: number;
  uci: string;
  san: string;
  fenBefore: string;
  fenAfter: string;
  verdict: OpeningBranchVerdict;
  evalText: string;
  idea: string;
  refutationOrPlan: string;
  bestReplySan?: string;
  pvSan?: string[];
  model?: string;
  createdAt: string;
}

export interface OpeningStudy {
  id: string;
  fingerprint: string;
  title: string;
  eco?: string;
  side: OpeningStudySide;
  lineUci: string[];
  lineSan: string[];
  summary: OpeningStudySummary;
  moves: OpeningStudyMoveNote[];
  /** Branches indexées par clé `${ply}:${uci}`. */
  branches: Record<string, OpeningBranchNote>;
  hasAiCommentary: boolean;
  /** True pour les études détaillées intégrées par défaut à l'application. */
  builtin?: boolean;
  model?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OpeningStudyListItem {
  id: string;
  fingerprint: string;
  title: string;
  eco?: string;
  side: OpeningStudySide;
  plyCount: number;
  branchCount: number;
  hasAiCommentary: boolean;
  builtin?: boolean;
  updatedAt: string;
}

export interface OpeningStudySaveInput {
  title: string;
  eco?: string;
  side: OpeningStudySide;
  lineUci: string[];
  lineSan: string[];
  summary: OpeningStudySummary;
  moves: OpeningStudyMoveNote[];
  branches?: Record<string, OpeningBranchNote>;
  hasAiCommentary: boolean;
  /** True pour les études détaillées intégrées par défaut à l'application. */
  builtin?: boolean;
  model?: string;
  /** Si true lors d'une régénération, conserve les branches déjà enregistrées sur la même empreinte. */
  preserveBranches?: boolean;
}

export interface OpeningStudyBranchInput {
  ply: number;
  uci: string;
  san: string;
  fenBefore: string;
  fenAfter: string;
  verdict: OpeningBranchVerdict;
  evalText: string;
  idea: string;
  refutationOrPlan: string;
  bestReplySan?: string;
  pvSan?: string[];
  model?: string;
}

/** Faits Stockfish par pli transmis à `POST /api/ai/opening-study`. */
export interface OpeningStudyAiPlyFact {
  ply: number;
  san: string;
  uci: string;
  fenAfter: string;
  evalText: string;
  wdlText?: string;
  topReplies?: Array<{
    san: string;
    evalText: string;
    pvSan?: string[];
  }>;
}

export interface OpeningStudyAiRequest {
  title: string;
  eco?: string;
  side: OpeningStudySide;
  lineSan: string[];
  lineUci: string[];
  plies: OpeningStudyAiPlyFact[];
}

export interface OpeningStudyAiResponse {
  summary: OpeningStudySummary;
  moves: Array<{
    ply: number;
    san: string;
    uci: string;
    evalText: string;
    idea: string;
    plan: string;
    threatsOrTraps: string;
  }>;
  model: string;
  latencyMs: number;
}

export interface OpeningBranchAiRequest {
  title: string;
  eco?: string;
  side: OpeningStudySide;
  lineSanBefore: string[];
  ply: number;
  branchSan: string;
  branchUci: string;
  expectedSan?: string;
  fenBefore: string;
  fenAfter: string;
  evalBeforeText?: string;
  evalAfterText: string;
  cpDelta?: number;
  bestReplySan?: string;
  pvSan?: string[];
  alternativesBefore?: Array<{
    san: string;
    evalText: string;
  }>;
}

export interface OpeningBranchAiResponse {
  verdict: OpeningBranchVerdict;
  evalText: string;
  idea: string;
  refutationOrPlan: string;
  bestReplySan?: string;
  pvSan?: string[];
  model: string;
  latencyMs: number;
}

/** Empreinte déterministe d'une étude (séquence UCI en minuscules + camp). */
export function computeOpeningStudyFingerprint(
  lineUci: readonly string[],
  side: OpeningStudySide,
): string {
  const normalized = lineUci.map((m) => m.trim().toLowerCase()).filter(Boolean).join(' ');
  return `${side}|${normalized}`;
}

export function openingBranchKey(ply: number, uci: string): string {
  return `${Math.max(0, Math.floor(ply))}:${uci.trim().toLowerCase()}`;
}
