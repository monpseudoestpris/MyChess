import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  MAX_BRANCHES_PER_STUDY,
  MAX_OPENING_STUDIES,
  MAX_STUDY_PLIES,
  computeOpeningStudyFingerprint,
  openingBranchKey,
  type OpeningBranchNote,
  type OpeningBranchVerdict,
  type OpeningStudy,
  type OpeningStudyBranchInput,
  type OpeningStudyListItem,
  type OpeningStudyMoveNote,
  type OpeningStudySaveInput,
  type OpeningStudySide,
  type OpeningStudySummary,
} from '@rcg/shared';
import { PathGuardError } from '../security/pathGuard';

const FEN_RE = /^[1-8pnbrqkPNBRQK/]+ [wb] [KQkq-]+ (-|[a-h][36]) \d+ \d+$/;
const UCI_RE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const VALID_SIDES = new Set<OpeningStudySide>(['w', 'b', 'both']);
const VALID_VERDICTS = new Set<OpeningBranchVerdict>(['solid', 'dubious', 'mistake', 'transposition']);

interface OpeningStudyStoreFile {
  version: 1;
  studies: OpeningStudy[];
}

function cleanText(raw: unknown, field: string, maxLen: number, required = false): string {
  if (typeof raw !== 'string') {
    if (required) throw new PathGuardError(`Champ invalide : ${field}`);
    return '';
  }
  const trimmed = raw.trim();
  if (required && !trimmed) {
    throw new PathGuardError(`Champ manquant : ${field}`);
  }
  return trimmed.slice(0, maxLen);
}

function parseUci(raw: unknown, field: string): string {
  if (typeof raw !== 'string') throw new PathGuardError(`Champ invalide : ${field}`);
  const uci = raw.trim().toLowerCase();
  if (!UCI_RE.test(uci)) throw new PathGuardError(`Coup UCI invalide : ${field}`);
  return uci;
}

function parseFen(raw: unknown, field: string): string {
  if (typeof raw !== 'string') throw new PathGuardError(`Champ invalide : ${field}`);
  const fen = raw.trim();
  if (!FEN_RE.test(fen)) throw new PathGuardError(`FEN invalide : ${field}`);
  return fen;
}

function parseSummary(raw: unknown): OpeningStudySummary {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new PathGuardError('Champ invalide : summary');
  }
  const r = raw as Record<string, unknown>;
  return {
    overview: cleanText(r.overview, 'summary.overview', 1200, false),
    pawnStructure: cleanText(r.pawnStructure, 'summary.pawnStructure', 600, false),
    whitePlan: cleanText(r.whitePlan, 'summary.whitePlan', 600, false),
    blackPlan: cleanText(r.blackPlan, 'summary.blackPlan', 600, false),
  };
}

function parseTopReplies(raw: unknown): OpeningStudyMoveNote['topReplies'] | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (!Array.isArray(raw)) throw new PathGuardError('Champ invalide : topReplies');
  const out: NonNullable<OpeningStudyMoveNote['topReplies']> = [];
  for (const item of raw.slice(0, 4)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const uci = parseUci(obj.uci, 'topReplies.uci');
    const san = cleanText(obj.san, 'topReplies.san', 20, true);
    const evalText = cleanText(obj.evalText, 'topReplies.evalText', 24, false);
    const pvSan = Array.isArray(obj.pvSan)
      ? obj.pvSan
          .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          .slice(0, 12)
          .map((x) => x.trim().slice(0, 20))
      : undefined;
    out.push({ uci, san, evalText, ...(pvSan && pvSan.length > 0 ? { pvSan } : {}) });
  }
  return out;
}

function parseMoveNote(raw: unknown, expectedPly: number): OpeningStudyMoveNote {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new PathGuardError(`Note de coup invalide au pli ${expectedPly}`);
  }
  const r = raw as Record<string, unknown>;
  const ply = Number(r.ply);
  if (!Number.isInteger(ply) || ply < 1 || ply > MAX_STUDY_PLIES) {
    throw new PathGuardError('Champ invalide : moves[].ply');
  }
  const san = cleanText(r.san, 'moves[].san', 20, true);
  const uci = parseUci(r.uci, 'moves[].uci');
  const fenAfter = parseFen(r.fenAfter, 'moves[].fenAfter');
  const evalText = cleanText(r.evalText, 'moves[].evalText', 24, false);
  const idea = cleanText(r.idea, 'moves[].idea', 900, false);
  const plan = cleanText(r.plan, 'moves[].plan', 900, false);
  const threatsOrTraps = cleanText(r.threatsOrTraps, 'moves[].threatsOrTraps', 900, false);
  const topReplies = parseTopReplies(r.topReplies);
  return {
    ply,
    san,
    uci,
    fenAfter,
    evalText,
    idea,
    plan,
    threatsOrTraps,
    ...(topReplies && topReplies.length > 0 ? { topReplies } : {}),
  };
}

export function parseBranchInput(raw: unknown): OpeningStudyBranchInput {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new PathGuardError('Branche d’ouverture invalide');
  }
  const r = raw as Record<string, unknown>;
  const ply = Number(r.ply);
  if (!Number.isInteger(ply) || ply < 0 || ply > MAX_STUDY_PLIES) {
    throw new PathGuardError('Champ invalide : ply');
  }
  const uci = parseUci(r.uci, 'uci');
  const san = cleanText(r.san, 'san', 20, true);
  const fenBefore = parseFen(r.fenBefore, 'fenBefore');
  const fenAfter = parseFen(r.fenAfter, 'fenAfter');
  const verdict = r.verdict as OpeningBranchVerdict;
  if (!VALID_VERDICTS.has(verdict)) {
    throw new PathGuardError('Champ invalide : verdict');
  }
  const evalText = cleanText(r.evalText, 'evalText', 24, false);
  const idea = cleanText(r.idea, 'idea', 900, false);
  const refutationOrPlan = cleanText(r.refutationOrPlan, 'refutationOrPlan', 900, false);
  const bestReplySan = cleanText(r.bestReplySan, 'bestReplySan', 20, false) || undefined;
  const pvSan = Array.isArray(r.pvSan)
    ? r.pvSan
        .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        .slice(0, 12)
        .map((x) => x.trim().slice(0, 20))
    : undefined;
  const model = cleanText(r.model, 'model', 80, false) || undefined;
  return {
    ply,
    uci,
    san,
    fenBefore,
    fenAfter,
    verdict,
    evalText,
    idea,
    refutationOrPlan,
    ...(bestReplySan ? { bestReplySan } : {}),
    ...(pvSan && pvSan.length > 0 ? { pvSan } : {}),
    ...(model ? { model } : {}),
  };
}

export function parseStudySaveInput(raw: unknown): OpeningStudySaveInput {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new PathGuardError('Étude d’ouverture invalide');
  }
  const r = raw as Record<string, unknown>;
  const title = cleanText(r.title, 'title', 140, true);
  const eco = cleanText(r.eco, 'eco', 12, false) || undefined;
  const side = r.side as OpeningStudySide;
  if (!VALID_SIDES.has(side)) {
    throw new PathGuardError('Champ invalide : side');
  }

  if (!Array.isArray(r.lineUci) || r.lineUci.length === 0 || r.lineUci.length > MAX_STUDY_PLIES) {
    throw new PathGuardError(`La ligne doit contenir entre 1 et ${MAX_STUDY_PLIES} demi-coups`);
  }
  if (!Array.isArray(r.lineSan) || r.lineSan.length !== r.lineUci.length) {
    throw new PathGuardError('Champ invalide : lineSan');
  }
  const lineUci = r.lineUci.map((m, i) => parseUci(m, `lineUci[${i}]`));
  const lineSan = r.lineSan.map((m, i) => cleanText(m, `lineSan[${i}]`, 20, true));

  const summary = parseSummary(r.summary);

  if (!Array.isArray(r.moves) || r.moves.length !== lineUci.length) {
    throw new PathGuardError('Le nombre de notes doit correspondre au nombre de coups de la ligne');
  }
  const moves = r.moves.map((m, idx) => parseMoveNote(m, idx + 1));

  let branches: Record<string, OpeningBranchNote> | undefined;
  if (r.branches !== undefined && r.branches !== null) {
    if (typeof r.branches !== 'object' || Array.isArray(r.branches)) {
      throw new PathGuardError('Champ invalide : branches');
    }
    const entries = Object.entries(r.branches as Record<string, unknown>);
    if (entries.length > MAX_BRANCHES_PER_STUDY) {
      throw new PathGuardError(`Maximum ${MAX_BRANCHES_PER_STUDY} variantes par étude`);
    }
    branches = {};
    const nowIso = new Date().toISOString();
    for (const [, val] of entries) {
      const parsed = parseBranchInput(val);
      const createdAt =
        val && typeof val === 'object' && typeof (val as Record<string, unknown>).createdAt === 'string'
          ? String((val as Record<string, unknown>).createdAt)
          : nowIso;
      const bKey = openingBranchKey(parsed.ply, parsed.uci);
      branches[bKey] = { ...parsed, createdAt };
    }
  }

  const hasAiCommentary = Boolean(r.hasAiCommentary);
  const model = cleanText(r.model, 'model', 80, false) || undefined;
  const preserveBranches = r.preserveBranches === true;

  return {
    title,
    ...(eco ? { eco } : {}),
    side,
    lineUci,
    lineSan,
    summary,
    moves,
    ...(branches ? { branches } : {}),
    hasAiCommentary,
    ...(model ? { model } : {}),
    preserveBranches,
  };
}

function toListItem(study: OpeningStudy): OpeningStudyListItem {
  return {
    id: study.id,
    fingerprint: study.fingerprint,
    title: study.title,
    ...(study.eco ? { eco: study.eco } : {}),
    side: study.side,
    plyCount: study.lineUci.length,
    branchCount: Object.entries(study.branches).length,
    hasAiCommentary: study.hasAiCommentary,
    ...(study.builtin ? { builtin: true } : {}),
    updatedAt: study.updatedAt,
  };
}

const DEFAULT_BUILTIN_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../data/builtinOpeningStudies.json',
);

function loadBuiltinStudies(builtinPath: string | null): OpeningStudy[] {
  if (!builtinPath) return [];
  try {
    if (!fs.existsSync(builtinPath)) return [];
    const raw = JSON.parse(fs.readFileSync(builtinPath, 'utf8')) as Partial<OpeningStudyStoreFile>;
    if (!raw || !Array.isArray(raw.studies)) return [];
    return raw.studies
      .filter(
        (s): s is OpeningStudy =>
          Boolean(s && typeof s.id === 'string' && typeof s.fingerprint === 'string' && Array.isArray(s.lineUci)),
      )
      .map((s) => ({ ...s, builtin: true }));
  } catch {
    return [];
  }
}

export class OpeningStudyStore {
  private data: OpeningStudyStoreFile;
  private readonly builtins: OpeningStudy[];

  constructor(
    private readonly filePath: string,
    builtinPath: string | null = DEFAULT_BUILTIN_PATH,
  ) {
    this.data = this.load();
    this.builtins = loadBuiltinStudies(builtinPath);
  }

  private load(): OpeningStudyStoreFile {
    try {
      if (!fs.existsSync(this.filePath)) {
        return { version: 1, studies: [] };
      }
      const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf8')) as Partial<OpeningStudyStoreFile>;
      if (!raw || !Array.isArray(raw.studies)) {
        return { version: 1, studies: [] };
      }
      const studies = raw.studies.filter(
        (s): s is OpeningStudy =>
          Boolean(s && typeof s.id === 'string' && typeof s.fingerprint === 'string' && Array.isArray(s.lineUci)),
      );
      return { version: 1, studies };
    } catch {
      return { version: 1, studies: [] };
    }
  }

  private save(): void {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.data, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.filePath);
  }

  list(): OpeningStudyListItem[] {
    const userFingerprints = new Set(this.data.studies.map((s) => s.fingerprint));
    const userItems = [...this.data.studies]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map(toListItem);
    const builtinItems = this.builtins
      .filter((b) => !userFingerprints.has(b.fingerprint))
      .map(toListItem);
    return [...userItems, ...builtinItems];
  }

  getById(id: string): OpeningStudy | null {
    return this.data.studies.find((s) => s.id === id)
      ?? this.builtins.find((b) => b.id === id)
      ?? null;
  }

  findByFingerprint(fingerprint: string): OpeningStudy | null {
    const exactUser = this.data.studies.find((s) => s.fingerprint === fingerprint);
    if (exactUser) return exactUser;
    const exactBuiltin = this.builtins.find((b) => b.fingerprint === fingerprint);
    if (exactBuiltin) return exactBuiltin;
    // Repli sur l'étude intégrée universelle (`both|<lineUci>`) quel que soit le camp sélectionné (`w` ou `b`),
    // puis sur une étude intégrée prolongée dont la ligne commence exactement par ce préfixe ECO.
    const sep = fingerprint.indexOf('|');
    if (sep > 0) {
      const lineStr = fingerprint.slice(sep + 1);
      const bothFp = `both|${lineStr}`;
      const exactBoth =
        this.data.studies.find((s) => s.fingerprint === bothFp) ??
        this.builtins.find((b) => b.fingerprint === bothFp);
      if (exactBoth) return exactBoth;

      if (lineStr.length > 0) {
        const prefix = `both|${lineStr} `;
        const candidates = this.builtins
          .filter((b) => b.fingerprint.startsWith(prefix))
          .sort((a, b) => a.lineUci.length - b.lineUci.length);
        if (candidates[0]) return candidates[0];
      }
    }
    return null;
  }

  upsertStudy(raw: unknown): OpeningStudy {
    const input = parseStudySaveInput(raw);
    const fingerprint = computeOpeningStudyFingerprint(input.lineUci, input.side);
    const now = new Date().toISOString();
    const existingIdx = this.data.studies.findIndex((s) => s.fingerprint === fingerprint);

    if (existingIdx >= 0) {
      const existing = this.data.studies[existingIdx]!;
      const mergedBranches: Record<string, OpeningBranchNote> = {
        ...(input.preserveBranches ? existing.branches : {}),
        ...(input.branches ?? {}),
      };
      const updated: OpeningStudy = {
        id: existing.id,
        fingerprint,
        title: input.title,
        ...(input.eco ? { eco: input.eco } : {}),
        side: input.side,
        lineUci: input.lineUci,
        lineSan: input.lineSan,
        summary: input.summary,
        moves: input.moves,
        branches: mergedBranches,
        hasAiCommentary: input.hasAiCommentary,
        ...(input.model ? { model: input.model } : {}),
        createdAt: existing.createdAt,
        updatedAt: now,
      };
      this.data.studies[existingIdx] = updated;
      this.save();
      return updated;
    }

    if (this.data.studies.length >= MAX_OPENING_STUDIES) {
      this.data.studies.sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
      this.data.studies.shift();
    }

    const created: OpeningStudy = {
      id: randomUUID(),
      fingerprint,
      title: input.title,
      ...(input.eco ? { eco: input.eco } : {}),
      side: input.side,
      lineUci: input.lineUci,
      lineSan: input.lineSan,
      summary: input.summary,
      moves: input.moves,
      branches: input.branches ?? {},
      hasAiCommentary: input.hasAiCommentary,
      ...(input.model ? { model: input.model } : {}),
      createdAt: now,
      updatedAt: now,
    };
    this.data.studies.push(created);
    this.save();
    return created;
  }

  upsertBranch(studyId: string, rawBranch: unknown): OpeningStudy {
    let idx = this.data.studies.findIndex((s) => s.id === studyId);
    if (idx < 0) {
      const builtin = this.builtins.find((b) => b.id === studyId);
      if (!builtin) {
        throw new PathGuardError('Étude d’ouverture introuvable');
      }
      // Clone l'étude intégrée dans le store utilisateur pour persister la nouvelle branche.
      const cloned: OpeningStudy = {
        ...builtin,
        builtin: false,
        branches: { ...builtin.branches },
      };
      this.data.studies.push(cloned);
      idx = this.data.studies.length - 1;
    }
    const study = this.data.studies[idx]!;
    const parsed = parseBranchInput(rawBranch);
    if (parsed.ply > study.lineUci.length) {
      throw new PathGuardError('Pli de branche hors limite pour cette étude');
    }
    const bKey = openingBranchKey(parsed.ply, parsed.uci);
    const branchCount = Object.entries(study.branches).length;
    if (!study.branches[bKey] && branchCount >= MAX_BRANCHES_PER_STUDY) {
      throw new PathGuardError(`Maximum ${MAX_BRANCHES_PER_STUDY} variantes par étude`);
    }
    const now = new Date().toISOString();
    const note: OpeningBranchNote = {
      ...parsed,
      createdAt: now,
    };
    const updated: OpeningStudy = {
      ...study,
      branches: {
        ...study.branches,
        [bKey]: note,
      },
      updatedAt: now,
    };
    this.data.studies[idx] = updated;
    this.save();
    return updated;
  }

  deleteStudy(id: string): { deleted: boolean } {
    const before = this.data.studies.length;
    this.data.studies = this.data.studies.filter((s) => s.id !== id);
    const deleted = this.data.studies.length !== before;
    if (deleted) this.save();
    return { deleted };
  }
}
