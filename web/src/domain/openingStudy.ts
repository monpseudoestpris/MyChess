import { Chess } from 'chess.js';
import {
  MAX_STUDY_PLIES,
  type HumanOpeningPositionNode,
  type OpeningBranchNote,
  type OpeningStudyMoveNote,
  type OpeningStudySaveInput,
  type OpeningStudySide,
  type PlyEval,
  type UciScore,
} from '@rcg/shared';
import { START_FEN, pvToSan } from './chessGame';
import {
  fenToOpeningKey,
  type OpeningContinuation,
  type OpeningEntry,
  type OpeningIndex,
} from './openings';

export interface CustomOpeningParseOk {
  ok: true;
  entry: OpeningEntry;
}

export interface CustomOpeningParseErr {
  ok: false;
  error: string;
}

export type CustomOpeningParseResult = CustomOpeningParseOk | CustomOpeningParseErr;

const FR_PIECE_MAP: Record<string, string> = {
  C: 'N',
  F: 'B',
  T: 'R',
  D: 'Q',
  R: 'K',
};

/** Normalise un token SAN français (Cf3, Fc4, Tfe1, Dh5, e8=D) vers le SAN anglais de chess.js. */
export function normalizeFrenchSanToken(token: string): string {
  const clean = token.trim().replace(/[!?]+$/g, '');
  if (!clean) return '';
  if (/^O-O(-O)?[+#]?$/i.test(clean)) return clean.toUpperCase();
  let out = clean;
  // Préfixe pièce française (attention : ne pas convertir 'B' anglais ni 'R' anglais si déjà valide, mais C/F/T/D/R sont gérés en fallback)
  const first = out[0];
  if (first && FR_PIECE_MAP[first]) {
    out = `${FR_PIECE_MAP[first]}${out.slice(1)}`;
  }
  out = out.replace(/=([CFTDR])([+#]?)$/, (_m, p: string, suffix: string) => `=${FR_PIECE_MAP[p] ?? p}${suffix}`);
  return out;
}

function stripPgnNoise(raw: string): string {
  let text = raw
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/;[^\n]*/g, ' ');
  // Supprime les variantes parenthésées (1 à 2 niveaux)
  for (let i = 0; i < 3; i++) {
    text = text.replace(/\([^()]*\)/g, ' ');
  }
  return text
    .replace(/\$\d+/g, ' ')
    .replace(/\b(1-0|0-1|1\/2-1\/2|\*)\b/g, ' ')
    .replace(/\d+\.(\.\.)?/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatPgnFromSan(sanList: readonly string[]): string {
  const out: string[] = [];
  for (let i = 0; i < sanList.length; i += 2) {
    const num = Math.floor(i / 2) + 1;
    const w = sanList[i] ?? '';
    const b = sanList[i + 1];
    out.push(b ? `${num}. ${w} ${b}` : `${num}. ${w}`);
  }
  return out.join(' ');
}

function detectOpeningFromFens(fens: readonly string[], index: OpeningIndex | null): OpeningEntry | null {
  if (!index) return null;
  for (let i = fens.length - 1; i >= 1; i--) {
    const hit = index.byKey.get(fenToOpeningKey(fens[i]!));
    if (hit) return hit;
  }
  return null;
}

export function parseCustomOpeningPgn(
  rawText: string,
  index: OpeningIndex | null,
): CustomOpeningParseResult {
  const cleaned = stripPgnNoise(rawText);
  if (!cleaned) {
    return { ok: false, error: 'Saisissez au moins un coup (ex. 1. e4 c5 2. Cf3 d6).' };
  }
  const tokens = cleaned.split(' ').filter(Boolean);
  if (tokens.length > MAX_STUDY_PLIES) {
    return {
      ok: false,
      error: `La ligne dépasse le maximum autorisé (${MAX_STUDY_PLIES} demi-coups). Raccourcissez-la avant l’analyse.`,
    };
  }

  const chess = new Chess(START_FEN);
  const uci: string[] = [];
  const san: string[] = [];
  const fens: string[] = [START_FEN];

  for (let i = 0; i < tokens.length; i++) {
    const rawTok = tokens[i]!;
    const stripped = rawTok.replace(/[!?]+$/g, '');
    let moved = null;
    try {
      moved = chess.move(stripped);
    } catch {
      moved = null;
    }
    if (!moved) {
      const normalized = normalizeFrenchSanToken(rawTok);
      try {
        moved = chess.move(normalized);
      } catch {
        moved = null;
      }
    }
    if (!moved && /^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(stripped)) {
      const low = stripped.toLowerCase();
      try {
        moved = chess.move({
          from: low.slice(0, 2),
          to: low.slice(2, 4),
          promotion: low[4] as 'q' | 'r' | 'b' | 'n' | undefined,
        });
      } catch {
        moved = null;
      }
    }
    if (!moved) {
      return { ok: false, error: `Coup illégal ou illisible au demi-coup ${i + 1} : « ${rawTok} ».` };
    }
    uci.push(`${moved.from}${moved.to}${moved.promotion ?? ''}`);
    san.push(moved.san);
    fens.push(chess.fen());
  }

  const matched = detectOpeningFromFens(fens, index);
  const pgn = formatPgnFromSan(san);
  const preview = formatPgnFromSan(san.slice(0, 6));
  const entry: OpeningEntry = {
    eco: matched?.eco ?? 'PERSO',
    name: matched ? `${matched.name} (ligne perso)` : `Ligne personnalisée · ${preview}`,
    pgn,
    key: fenToOpeningKey(fens[fens.length - 1]!),
    uci,
    san,
  };
  return { ok: true, entry };
}

export function buildCustomOpeningFromLine(
  lineUci: readonly string[],
  index: OpeningIndex | null,
): CustomOpeningParseResult {
  if (lineUci.length === 0) {
    return { ok: false, error: 'Jouez au moins un coup sur l’échiquier.' };
  }
  if (lineUci.length > MAX_STUDY_PLIES) {
    return { ok: false, error: `Maximum ${MAX_STUDY_PLIES} demi-coups pour une étude d’ouverture.` };
  }
  const chess = new Chess(START_FEN);
  const uci: string[] = [];
  const san: string[] = [];
  const fens: string[] = [START_FEN];

  for (let i = 0; i < lineUci.length; i++) {
    const raw = lineUci[i]!.trim().toLowerCase();
    try {
      const moved = chess.move({
        from: raw.slice(0, 2),
        to: raw.slice(2, 4),
        promotion: raw[4] as 'q' | 'r' | 'b' | 'n' | undefined,
      });
      if (!moved) return { ok: false, error: `Coup illégal : ${raw}` };
      uci.push(`${moved.from}${moved.to}${moved.promotion ?? ''}`);
      san.push(moved.san);
      fens.push(chess.fen());
    } catch {
      return { ok: false, error: `Coup illégal : ${raw}` };
    }
  }

  const matched = detectOpeningFromFens(fens, index);
  const pgn = formatPgnFromSan(san);
  const preview = formatPgnFromSan(san.slice(0, 6));
  return {
    ok: true,
    entry: {
      eco: matched?.eco ?? 'PERSO',
      name: matched ? `${matched.name} (ligne perso)` : `Ligne personnalisée · ${preview}`,
      pgn,
      key: fenToOpeningKey(fens[fens.length - 1]!),
      uci,
      san,
    },
  };
}

/** Formate un score UCI depuis le point de vue des Blancs (+ avantage Blancs, - avantage Noirs). */
export function formatWhiteEval(score: UciScore | undefined, sideToMove: 'w' | 'b'): string {
  if (!score) return '0.00';
  const sign = sideToMove === 'w' ? 1 : -1;
  const v = score.value * sign;
  if (score.kind === 'mate') {
    return `${v >= 0 ? '+' : '-'}M${Math.abs(v)}`;
  }
  return `${v >= 0 ? '+' : ''}${(v / 100).toFixed(2)}`;
}

export function scoreToWhiteCp(score: UciScore | undefined, sideToMove: 'w' | 'b'): number {
  if (!score) return 0;
  const sign = sideToMove === 'w' ? 1 : -1;
  if (score.kind === 'mate') {
    return score.value * sign >= 0 ? 1000 : -1000;
  }
  return score.value * sign;
}

export function formatWdlText(plyEval: PlyEval | null | undefined): string | undefined {
  const wdl = plyEval?.lines[0]?.wdl;
  if (!wdl) return undefined;
  const [w, d, l] = wdl;
  const sum = w + d + l;
  if (sum <= 0) return undefined;
  return `G ${Math.round((w / sum) * 100)}% · N ${Math.round((d / sum) * 100)}% · P ${Math.round((l / sum) * 100)}%`;
}

export function extractTopRepliesFromPlyEval(
  fen: string,
  plyEval: PlyEval | null | undefined,
): NonNullable<OpeningStudyMoveNote['topReplies']> {
  if (!plyEval || plyEval.lines.length === 0) return [];
  const turn: 'w' | 'b' = fen.split(' ')[1] === 'b' ? 'b' : 'w';
  const out: NonNullable<OpeningStudyMoveNote['topReplies']> = [];
  for (const line of plyEval.lines.slice(0, 3)) {
    const uci = line.pv[0];
    if (!uci) continue;
    const pvSan = pvToSan(fen, line.pv, 6);
    const san = pvSan[0] ?? uci;
    out.push({
      uci,
      san,
      evalText: formatWhiteEval(line.score, turn),
      ...(pvSan.length > 0 ? { pvSan } : {}),
    });
  }
  return out;
}

export function buildFallbackOpeningStudy(params: {
  title: string;
  eco?: string;
  side: OpeningStudySide;
  lineUci: readonly string[];
  lineSan: readonly string[];
  fens: readonly string[];
  evals: ReadonlyArray<PlyEval | null>;
}): OpeningStudySaveInput {
  const moves: OpeningStudyMoveNote[] = params.lineUci.map((uci, idx) => {
    const fenAfter = params.fens[idx + 1] ?? START_FEN;
    const turnAfter: 'w' | 'b' = fenAfter.split(' ')[1] === 'b' ? 'b' : 'w';
    const ev = params.evals[idx + 1];
    const evalText = formatWhiteEval(ev?.lines[0]?.score, turnAfter);
    const topReplies = extractTopRepliesFromPlyEval(fenAfter, ev);
    return {
      ply: idx + 1,
      san: params.lineSan[idx] ?? uci,
      uci,
      fenAfter,
      evalText,
      idea: `Évaluation Stockfish après ${params.lineSan[idx] ?? uci} : ${evalText}.`,
      plan: topReplies[0] ? `Suite principale Stockfish : ${topReplies[0].san} (${topReplies[0].evalText}).` : 'Position analysée par Stockfish.',
      threatsOrTraps: 'Activez le Prof IA (Vertex AI) dans les Paramètres pour générer le commentaire rédactionnel.',
      ...(topReplies.length > 0 ? { topReplies } : {}),
    };
  });

  return {
    title: params.title,
    ...(params.eco ? { eco: params.eco } : {}),
    side: params.side,
    lineUci: [...params.lineUci],
    lineSan: [...params.lineSan],
    summary: {
      overview: `Analyse Stockfish MultiPV 3 de ${params.title} (${params.lineUci.length} demi-coups).`,
      pawnStructure: 'Consultez les coups et variantes Stockfish / ECO ci-dessous.',
      whitePlan: 'Activez Vertex AI pour obtenir la synthèse stratégique complète.',
      blackPlan: 'Les variantes et déviations restent explorables avec Stockfish.',
    },
    moves,
    hasAiCommentary: false,
  };
}

export interface MergedOpeningVariation {
  uci: string;
  san: string;
  isMainLine: boolean;
  ecoName?: string;
  ecoCount?: number;
  humanPct?: number;
  humanGames?: number;
  stockfishEval?: string;
  stockfishPvSan?: string[];
  savedNote?: OpeningBranchNote;
}

/** Fusionne sans doublons (clé UCI) les continuations ECO, fréquences .si5, Stockfish MultiPV et branches déjà commentées. */
export function mergeOpeningVariations(params: {
  expectedUci?: string;
  ecoContinuations: readonly OpeningContinuation[];
  humanNode?: HumanOpeningPositionNode | null;
  stockfishTopReplies?: readonly { uci: string; san: string; evalText: string; pvSan?: string[] }[];
  savedBranchesAtPly?: readonly OpeningBranchNote[];
}): MergedOpeningVariation[] {
  const byUci = new Map<string, MergedOpeningVariation>();

  const upsert = (uciRaw: string, san: string): MergedOpeningVariation => {
    const uci = uciRaw.trim().toLowerCase();
    let item = byUci.get(uci);
    if (!item) {
      item = {
        uci,
        san,
        isMainLine: params.expectedUci?.toLowerCase() === uci,
      };
      byUci.set(uci, item);
    }
    return item;
  };

  for (const c of params.ecoContinuations) {
    const item = upsert(c.uci, c.san);
    item.ecoName = c.opening.name;
    item.ecoCount = c.openingCount;
  }

  if (params.humanNode && params.humanNode.totalGames > 0) {
    for (const m of params.humanNode.moves.slice(0, 6)) {
      const item = upsert(m.uci, m.san ?? m.uci);
      item.humanGames = m.games;
      item.humanPct = Math.round((m.games / params.humanNode.totalGames) * 100);
    }
  }

  for (const sf of params.stockfishTopReplies ?? []) {
    const item = upsert(sf.uci, sf.san);
    item.stockfishEval = sf.evalText;
    if (sf.pvSan && sf.pvSan.length > 0) item.stockfishPvSan = sf.pvSan;
  }

  for (const br of params.savedBranchesAtPly ?? []) {
    const item = upsert(br.uci, br.san);
    item.savedNote = br;
  }

  return [...byUci.values()].sort((a, b) => {
    if (a.isMainLine !== b.isMainLine) return a.isMainLine ? -1 : 1;
    if (Boolean(a.savedNote) !== Boolean(b.savedNote)) return a.savedNote ? -1 : 1;
    const scoreA = (a.humanGames ?? 0) * 2 + (a.ecoCount ?? 0) + (a.stockfishEval ? 50 : 0);
    const scoreB = (b.humanGames ?? 0) * 2 + (b.ecoCount ?? 0) + (b.stockfishEval ? 50 : 0);
    return scoreB - scoreA;
  });
}
