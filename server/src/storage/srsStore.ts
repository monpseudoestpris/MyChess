import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  DEFAULT_SRS_EASE,
  computeSrsFingerprint,
  isSrsCardDue,
  scheduleSrsCard,
  type GamePhaseId,
  type GameWeaknessSample,
  type GameWeaknessSampleInput,
  type MistakeNature,
  type PhaseAccumulator,
  type PieceColor,
  type SrsCard,
  type SrsCardInput,
  type SrsReviewGrade,
  type SrsStatusResponse,
  type SrsStoreData,
} from '@rcg/shared';
import { PathGuardError } from '../security/pathGuard';

const MAX_SRS_CARDS = 1000;
const MAX_WEAKNESS_SAMPLES = 300;
const MAX_BATCH_CARDS = 100;
const FEN_RE = /^[1-8pnbrqkPNBRQK/]+ [wb] [KQkq-]+ (-|[a-h][36]) \d+ \d+$/;
const UCI_RE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const VALID_PHASES = new Set<GamePhaseId>(['opening', 'middlegame', 'endgame']);
const VALID_NATURES = new Set<MistakeNature>(['vigilance', 'calculation', 'only-defense']);
const VALID_GRADES = new Set<SrsReviewGrade>(['again', 'hard', 'good', 'easy']);

function cleanShortText(v: unknown, maxLen = 120): string | undefined {
  if (typeof v !== 'string') return undefined;
  const t = v.trim();
  if (!t) return undefined;
  return t.slice(0, maxLen);
}

function parseUciList(raw: unknown, field: string, maxLen: number): string[] {
  if (!Array.isArray(raw)) throw new PathGuardError(`Champ invalide : ${field}`);
  const out: string[] = [];
  for (const item of raw.slice(0, maxLen)) {
    if (typeof item !== 'string' || !UCI_RE.test(item)) {
      throw new PathGuardError(`Coup UCI invalide dans ${field}`);
    }
    if (!out.includes(item)) out.push(item);
  }
  return out;
}

export function parseSrsCardInput(raw: unknown): SrsCardInput {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new PathGuardError('Carte SRS invalide');
  }
  const b = raw as Record<string, unknown>;
  const playerColor = b.playerColor;
  if (playerColor !== 'w' && playerColor !== 'b') {
    throw new PathGuardError('Champ invalide : playerColor');
  }
  if (typeof b.fenBefore !== 'string' || !FEN_RE.test(b.fenBefore.trim())) {
    throw new PathGuardError('Champ invalide : fenBefore');
  }
  if (typeof b.fenAfterMistake !== 'string' || !FEN_RE.test(b.fenAfterMistake.trim())) {
    throw new PathGuardError('Champ invalide : fenAfterMistake');
  }
  if (typeof b.mistakeUci !== 'string' || !UCI_RE.test(b.mistakeUci)) {
    throw new PathGuardError('Champ invalide : mistakeUci');
  }
  if (typeof b.bestMoveUci !== 'string' || !UCI_RE.test(b.bestMoveUci)) {
    throw new PathGuardError('Champ invalide : bestMoveUci');
  }
  const mistakeSan = cleanShortText(b.mistakeSan, 16);
  const bestMoveSan = cleanShortText(b.bestMoveSan, 16);
  if (!mistakeSan || !bestMoveSan) {
    throw new PathGuardError('Notation SAN manquante sur la carte SRS');
  }

  const phase = b.phase as GamePhaseId;
  if (!VALID_PHASES.has(phase)) throw new PathGuardError('Champ invalide : phase');
  const nature = b.nature as MistakeNature;
  if (!VALID_NATURES.has(nature)) throw new PathGuardError('Champ invalide : nature');

  const acceptedMovesUci = parseUciList(
    b.acceptedMovesUci ?? [b.bestMoveUci],
    'acceptedMovesUci',
    12,
  );
  if (!acceptedMovesUci.includes(b.bestMoveUci)) {
    acceptedMovesUci.unshift(b.bestMoveUci);
  }
  const bestPvUci = parseUciList(b.bestPvUci ?? [b.bestMoveUci], 'bestPvUci', 24);

  let punishmentUci: string | undefined;
  let punishmentSan: string | undefined;
  let punishmentPvUci: string[] | undefined;
  let acceptedPunishmentsUci: string[] | undefined;

  if (b.punishmentUci !== undefined && b.punishmentUci !== null) {
    if (typeof b.punishmentUci !== 'string' || !UCI_RE.test(b.punishmentUci)) {
      throw new PathGuardError('Champ invalide : punishmentUci');
    }
    punishmentUci = b.punishmentUci;
    punishmentSan = cleanShortText(b.punishmentSan, 16) ?? punishmentUci;
    punishmentPvUci = b.punishmentPvUci
      ? parseUciList(b.punishmentPvUci, 'punishmentPvUci', 24)
      : [punishmentUci];
    acceptedPunishmentsUci = b.acceptedPunishmentsUci
      ? parseUciList(b.acceptedPunishmentsUci, 'acceptedPunishmentsUci', 12)
      : [punishmentUci];
    if (!acceptedPunishmentsUci.includes(punishmentUci)) {
      acceptedPunishmentsUci.unshift(punishmentUci);
    }
  }

  const winLoss = Number(b.winLoss ?? 0);
  const cpLoss = Number(b.cpLoss ?? 0);
  const moveNumber = Number(b.moveNumber ?? 1);
  if (!Number.isFinite(winLoss) || !Number.isFinite(cpLoss) || !Number.isFinite(moveNumber)) {
    throw new PathGuardError('Métriques numériques SRS invalides');
  }

  const source = b.source === 'coach' ? 'coach' : 'review';
  const openingEco = cleanShortText(b.openingEco, 12);
  const openingName = cleanShortText(b.openingName, 100);
  const opponentName = cleanShortText(b.opponentName, 80);

  return {
    playerColor,
    fenBefore: b.fenBefore.trim(),
    fenAfterMistake: b.fenAfterMistake.trim(),
    mistakeUci: b.mistakeUci,
    mistakeSan,
    bestMoveUci: b.bestMoveUci,
    bestMoveSan,
    acceptedMovesUci,
    bestPvUci,
    ...(punishmentUci ? { punishmentUci } : {}),
    ...(punishmentSan ? { punishmentSan } : {}),
    ...(punishmentPvUci ? { punishmentPvUci } : {}),
    ...(acceptedPunishmentsUci ? { acceptedPunishmentsUci } : {}),
    phase,
    nature,
    winLoss: Math.max(0, Math.min(100, Math.round(winLoss * 10) / 10)),
    cpLoss: Math.max(0, Math.min(2000, Math.round(cpLoss))),
    moveNumber: Math.max(1, Math.min(400, Math.round(moveNumber))),
    ...(openingEco ? { openingEco } : {}),
    ...(openingName ? { openingName } : {}),
    ...(opponentName ? { opponentName } : {}),
    source,
  };
}

function parsePhaseAcc(raw: unknown): PhaseAccumulator {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const nonNeg = (v: unknown, max: number) => {
    const n = Number(v ?? 0);
    if (!Number.isFinite(n) || n < 0) throw new PathGuardError('Accumulateur de phase invalide');
    return Math.min(max, Math.round(n * 10) / 10);
  };
  return {
    moves: Math.round(nonNeg(r.moves, 500)),
    totalCpLoss: Math.round(nonNeg(r.totalCpLoss, 200_000)),
    totalWinLoss: nonNeg(r.totalWinLoss, 50_000),
    errors: Math.round(nonNeg(r.errors, 500)),
    blunders: Math.round(nonNeg(r.blunders, 500)),
  };
}

export function parseWeaknessSampleInput(raw: unknown): GameWeaknessSampleInput {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new PathGuardError('Échantillon de faiblesses invalide');
  }
  const b = raw as Record<string, unknown>;
  const sampleFingerprint = cleanShortText(b.sampleFingerprint, 4096);
  if (!sampleFingerprint) throw new PathGuardError('Champ invalide : sampleFingerprint');
  const playerColor: PieceColor =
    b.playerColor === 'w' || b.playerColor === 'b'
      ? b.playerColor
      : (() => {
          throw new PathGuardError('Champ invalide : playerColor');
        })();
  const outcome = b.outcome;
  if (outcome !== 'win' && outcome !== 'draw' && outcome !== 'loss' && outcome !== 'unknown') {
    throw new PathGuardError('Champ invalide : outcome');
  }
  const rawPhases = (b.phases && typeof b.phases === 'object' ? b.phases : {}) as Record<string, unknown>;
  const phases: Record<GamePhaseId, PhaseAccumulator> = {
    opening: parsePhaseAcc(rawPhases.opening),
    middlegame: parsePhaseAcc(rawPhases.middlegame),
    endgame: parsePhaseAcc(rawPhases.endgame),
  };
  const rawNatures = (b.natures && typeof b.natures === 'object' ? b.natures : {}) as Record<string, unknown>;
  const natNum = (v: unknown) => {
    const n = Number(v ?? 0);
    if (!Number.isFinite(n) || n < 0) throw new PathGuardError('Compteur de nature invalide');
    return Math.min(500, Math.round(n));
  };
  const openingEco = cleanShortText(b.openingEco, 12);
  const openingName = cleanShortText(b.openingName, 100);
  const opponentName = cleanShortText(b.opponentName, 80);

  return {
    sampleFingerprint,
    playerColor,
    outcome,
    ...(openingEco ? { openingEco } : {}),
    ...(openingName ? { openingName } : {}),
    ...(opponentName ? { opponentName } : {}),
    phases,
    hadWinningAdvantage: Boolean(b.hadWinningAdvantage),
    convertedWinningAdvantage: Boolean(b.convertedWinningAdvantage),
    hadLostPosition: Boolean(b.hadLostPosition),
    savedLostPosition: Boolean(b.savedLostPosition),
    natures: {
      vigilance: natNum(rawNatures.vigilance),
      calculation: natNum(rawNatures.calculation),
      'only-defense': natNum(rawNatures['only-defense']),
    },
  };
}

export class SrsStore {
  private cards: SrsCard[] = [];
  private samples: GameWeaknessSample[] = [];

  constructor(private readonly file: string) {
    if (fs.existsSync(file)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<SrsStoreData>;
        if (Array.isArray(parsed.cards)) {
          this.cards = parsed.cards.slice(0, MAX_SRS_CARDS);
        }
        if (Array.isArray(parsed.samples)) {
          this.samples = parsed.samples.slice(0, MAX_WEAKNESS_SAMPLES);
        }
      } catch {
        this.cards = [];
        this.samples = [];
      }
    }
  }

  getStatus(nowMs = Date.now()): SrsStatusResponse {
    const dueCount = this.cards.filter((c) => isSrsCardDue(c, nowMs)).length;
    return {
      cards: this.cards,
      samples: this.samples,
      dueCount,
    };
  }

  addCards(
    rawInputs: unknown,
    nowMs = Date.now(),
  ): { addedCount: number; skippedCount: number; status: SrsStatusResponse } {
    if (!Array.isArray(rawInputs) || rawInputs.length > MAX_BATCH_CARDS) {
      throw new PathGuardError(`Lot de cartes SRS invalide (max ${MAX_BATCH_CARDS})`);
    }
    const parsedList = rawInputs.map(parseSrsCardInput);
    const existingFingerprints = new Set(this.cards.map((c) => c.fingerprint));
    const nowIso = new Date(nowMs).toISOString();

    let addedCount = 0;
    let skippedCount = 0;

    for (const input of parsedList) {
      const fp = computeSrsFingerprint(input.fenBefore, input.mistakeUci);
      if (existingFingerprints.has(fp)) {
        skippedCount += 1;
        continue;
      }
      existingFingerprints.add(fp);
      const card: SrsCard = {
        ...input,
        id: randomUUID(),
        fingerprint: fp,
        createdAtIso: nowIso,
        reps: 0,
        lapses: 0,
        intervalDays: 0,
        easeFactor: DEFAULT_SRS_EASE,
        dueAtIso: nowIso,
      };
      this.cards.unshift(card);
      addedCount += 1;
    }

    if (this.cards.length > MAX_SRS_CARDS) {
      this.cards = this.cards.slice(0, MAX_SRS_CARDS);
    }
    if (addedCount > 0) this.persist();

    return {
      addedCount,
      skippedCount,
      status: this.getStatus(nowMs),
    };
  }

  reviewCard(
    cardId: string,
    rawGrade: unknown,
    nowMs = Date.now(),
  ): { card: SrsCard; status: SrsStatusResponse } {
    if (typeof rawGrade !== 'string' || !VALID_GRADES.has(rawGrade as SrsReviewGrade)) {
      throw new PathGuardError('Note de révision SRS invalide');
    }
    const idx = this.cards.findIndex((c) => c.id === cardId);
    if (idx < 0) throw new PathGuardError('Carte SRS introuvable');
    const updated = scheduleSrsCard(this.cards[idx]!, rawGrade as SrsReviewGrade, nowMs);
    this.cards[idx] = updated;
    this.persist();
    return {
      card: updated,
      status: this.getStatus(nowMs),
    };
  }

  deleteCard(cardId: string, nowMs = Date.now()): SrsStatusResponse {
    const before = this.cards.length;
    this.cards = this.cards.filter((c) => c.id !== cardId);
    if (this.cards.length === before) {
      throw new PathGuardError('Carte SRS introuvable');
    }
    this.persist();
    return this.getStatus(nowMs);
  }

  recordSample(rawInput: unknown, nowMs = Date.now()): SrsStatusResponse {
    const input = parseWeaknessSampleInput(rawInput);
    const nowIso = new Date(nowMs).toISOString();
    const existingIdx = this.samples.findIndex(
      (s) => s.sampleFingerprint === input.sampleFingerprint,
    );
    if (existingIdx >= 0) {
      this.samples[existingIdx] = {
        ...input,
        id: this.samples[existingIdx]!.id,
        recordedAtIso: nowIso,
      };
    } else {
      this.samples.unshift({
        ...input,
        id: randomUUID(),
        recordedAtIso: nowIso,
      });
      if (this.samples.length > MAX_WEAKNESS_SAMPLES) {
        this.samples = this.samples.slice(0, MAX_WEAKNESS_SAMPLES);
      }
    }
    this.persist();
    return this.getStatus(nowMs);
  }

  private persist(): void {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    const payload: SrsStoreData = {
      cards: this.cards,
      samples: this.samples,
    };
    fs.writeFileSync(tmp, JSON.stringify(payload, null, 2));
    fs.renameSync(tmp, this.file);
  }
}
