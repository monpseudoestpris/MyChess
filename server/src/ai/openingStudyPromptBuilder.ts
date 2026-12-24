import {
  MAX_STUDY_PLIES,
  type OpeningBranchAiRequest,
  type OpeningBranchAiResponse,
  type OpeningBranchVerdict,
  type OpeningStudyAiPlyFact,
  type OpeningStudyAiRequest,
  type OpeningStudyAiResponse,
  type OpeningStudySide,
} from '@rcg/shared';
import { PathGuardError } from '../security/pathGuard';
import { AiServiceError, type VertexGenerateRequest } from './vertexClient';

const FEN_RE = /^[1-8pnbrqkPNBRQK/]+ [wb] [KQkq-]+ (-|[a-h][36]) \d+ \d+$/;
const UCI_RE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const VALID_SIDES = new Set<OpeningStudySide>(['w', 'b', 'both']);
const VALID_VERDICTS = new Set<OpeningBranchVerdict>(['solid', 'dubious', 'mistake', 'transposition']);

const OPENING_STUDY_SYSTEM = [
  'Tu es un entraîneur d’échecs francophone rigoureux (niveau club 1200–2000 Elo).',
  'Tu rédiges des explications pédagogiques concises, concrètes et structurées pour une étude d’ouverture.',
  'RÈGLE ABSOLUE : ancre-toi STRICTEMENT sur le bloc <stockfish_facts> fourni. N’invente jamais une évaluation, une variante tactique ou une réfutation qui contredit Stockfish.',
  'Réponds UNIQUEMENT par un objet JSON valide, sans texte ni explication en dehors du JSON.',
].join('\n');

function sanitizeStr(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

function formatNumberedLine(lineSan: readonly string[]): string {
  const parts: string[] = [];
  for (let i = 0; i < lineSan.length; i += 2) {
    const num = Math.floor(i / 2) + 1;
    const w = lineSan[i] ?? '';
    const b = lineSan[i + 1];
    parts.push(b ? `${num}. ${w} ${b}` : `${num}. ${w}`);
  }
  return parts.join(' ');
}

function sideLabel(side: OpeningStudySide): string {
  if (side === 'w') return 'Blancs';
  if (side === 'b') return 'Noirs';
  return 'Blancs et Noirs';
}

export function parseOpeningStudyAiRequest(raw: unknown): OpeningStudyAiRequest {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new PathGuardError('Requête d’étude d’ouverture invalide');
  }
  const r = raw as Record<string, unknown>;
  const title = sanitizeStr(r.title, 140);
  if (!title) throw new PathGuardError('Champ manquant : title');
  const eco = sanitizeStr(r.eco, 12) || undefined;
  const side = r.side as OpeningStudySide;
  if (!VALID_SIDES.has(side)) throw new PathGuardError('Champ invalide : side');

  if (!Array.isArray(r.lineUci) || r.lineUci.length === 0 || r.lineUci.length > MAX_STUDY_PLIES) {
    throw new PathGuardError(`La ligne doit contenir entre 1 et ${MAX_STUDY_PLIES} demi-coups`);
  }
  if (!Array.isArray(r.lineSan) || r.lineSan.length !== r.lineUci.length) {
    throw new PathGuardError('Champ invalide : lineSan');
  }
  const lineUci = r.lineUci.map((m, i) => {
    if (typeof m !== 'string' || !UCI_RE.test(m.trim().toLowerCase())) {
      throw new PathGuardError(`Coup UCI invalide : lineUci[${i}]`);
    }
    return m.trim().toLowerCase();
  });
  const lineSan = r.lineSan.map((m, i) => {
    const s = sanitizeStr(m, 20);
    if (!s) throw new PathGuardError(`Coup SAN manquant : lineSan[${i}]`);
    return s;
  });

  if (!Array.isArray(r.plies) || r.plies.length !== lineUci.length) {
    throw new PathGuardError('Champ invalide : plies');
  }
  const plies: OpeningStudyAiPlyFact[] = r.plies.map((item, idx) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new PathGuardError(`Fait Stockfish invalide au pli ${idx + 1}`);
    }
    const p = item as Record<string, unknown>;
    const fenAfter = typeof p.fenAfter === 'string' ? p.fenAfter.trim() : '';
    if (!FEN_RE.test(fenAfter)) throw new PathGuardError(`FEN invalide au pli ${idx + 1}`);
    const topReplies = Array.isArray(p.topReplies)
      ? p.topReplies
          .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object' && !Array.isArray(x)))
          .slice(0, 3)
          .map((x) => ({
            san: sanitizeStr(x.san, 20),
            evalText: sanitizeStr(x.evalText, 24),
            ...(Array.isArray(x.pvSan)
              ? { pvSan: x.pvSan.filter((s): s is string => typeof s === 'string').slice(0, 6).map((s) => sanitizeStr(s, 20)) }
              : {}),
          }))
          .filter((x) => x.san.length > 0)
      : undefined;
    return {
      ply: idx + 1,
      san: lineSan[idx]!,
      uci: lineUci[idx]!,
      fenAfter,
      evalText: sanitizeStr(p.evalText, 24) || '0.00',
      ...(typeof p.wdlText === 'string' && p.wdlText.trim() ? { wdlText: sanitizeStr(p.wdlText, 40) } : {}),
      ...(topReplies && topReplies.length > 0 ? { topReplies } : {}),
    };
  });

  return {
    title,
    ...(eco ? { eco } : {}),
    side,
    lineSan,
    lineUci,
    plies,
  };
}

export function parseOpeningBranchAiRequest(raw: unknown): OpeningBranchAiRequest {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new PathGuardError('Requête de variante d’ouverture invalide');
  }
  const r = raw as Record<string, unknown>;
  const title = sanitizeStr(r.title, 140);
  if (!title) throw new PathGuardError('Champ manquant : title');
  const eco = sanitizeStr(r.eco, 12) || undefined;
  const side = r.side as OpeningStudySide;
  if (!VALID_SIDES.has(side)) throw new PathGuardError('Champ invalide : side');

  const ply = Number(r.ply);
  if (!Number.isInteger(ply) || ply < 0 || ply > MAX_STUDY_PLIES) {
    throw new PathGuardError('Champ invalide : ply');
  }
  const branchUci = typeof r.branchUci === 'string' ? r.branchUci.trim().toLowerCase() : '';
  if (!UCI_RE.test(branchUci)) throw new PathGuardError('Champ invalide : branchUci');
  const branchSan = sanitizeStr(r.branchSan, 20);
  if (!branchSan) throw new PathGuardError('Champ invalide : branchSan');

  const fenBefore = typeof r.fenBefore === 'string' ? r.fenBefore.trim() : '';
  const fenAfter = typeof r.fenAfter === 'string' ? r.fenAfter.trim() : '';
  if (!FEN_RE.test(fenBefore)) throw new PathGuardError('FEN invalide : fenBefore');
  if (!FEN_RE.test(fenAfter)) throw new PathGuardError('FEN invalide : fenAfter');

  const lineSanBefore = Array.isArray(r.lineSanBefore)
    ? r.lineSanBefore
        .filter((s): s is string => typeof s === 'string')
        .slice(0, MAX_STUDY_PLIES)
        .map((s) => sanitizeStr(s, 20))
        .filter(Boolean)
    : [];

  const pvSan = Array.isArray(r.pvSan)
    ? r.pvSan.filter((s): s is string => typeof s === 'string').slice(0, 10).map((s) => sanitizeStr(s, 20)).filter(Boolean)
    : undefined;

  const alternativesBefore = Array.isArray(r.alternativesBefore)
    ? r.alternativesBefore
        .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object' && !Array.isArray(x)))
        .slice(0, 3)
        .map((x) => ({ san: sanitizeStr(x.san, 20), evalText: sanitizeStr(x.evalText, 24) }))
        .filter((x) => x.san.length > 0)
    : undefined;

  const cpDelta = typeof r.cpDelta === 'number' && Number.isFinite(r.cpDelta) ? Math.round(r.cpDelta) : undefined;

  return {
    title,
    ...(eco ? { eco } : {}),
    side,
    lineSanBefore,
    ply,
    branchSan,
    branchUci,
    ...(sanitizeStr(r.expectedSan, 20) ? { expectedSan: sanitizeStr(r.expectedSan, 20) } : {}),
    fenBefore,
    fenAfter,
    ...(sanitizeStr(r.evalBeforeText, 24) ? { evalBeforeText: sanitizeStr(r.evalBeforeText, 24) } : {}),
    evalAfterText: sanitizeStr(r.evalAfterText, 24) || '0.00',
    ...(cpDelta !== undefined ? { cpDelta } : {}),
    ...(sanitizeStr(r.bestReplySan, 20) ? { bestReplySan: sanitizeStr(r.bestReplySan, 20) } : {}),
    ...(pvSan && pvSan.length > 0 ? { pvSan } : {}),
    ...(alternativesBefore && alternativesBefore.length > 0 ? { alternativesBefore } : {}),
  };
}

export function buildOpeningStudyPrompt(req: OpeningStudyAiRequest): VertexGenerateRequest {
  const factLines = req.plies.map((p) => {
    const moveNum = Math.floor((p.ply - 1) / 2) + 1;
    const prefix = p.ply % 2 === 1 ? `${moveNum}.` : `${moveNum}...`;
    const replies = p.topReplies?.length
      ? ` | Top Stockfish: ${p.topReplies.map((r) => `${r.san} (${r.evalText})`).join(', ')}`
      : '';
    const wdl = p.wdlText ? ` | WDL: ${p.wdlText}` : '';
    return `- Pli ${p.ply} (${prefix} ${p.san}) | Eval: ${p.evalText}${wdl}${replies}`;
  });

  const userText = [
    '<stockfish_facts>',
    `Ouverture : ${req.eco ? `${req.eco} — ` : ''}${req.title}`,
    `Camp étudié : ${sideLabel(req.side)}`,
    `Ligne complète : ${formatNumberedLine(req.lineSan)}`,
    'Faits Stockfish pli par pli :',
    ...factLines,
    '</stockfish_facts>',
    '',
    'Produis un JSON strict respectant exactement ce schéma :',
    '{',
    '  "summary": {',
    '    "overview": "2-3 phrases sur l’esprit de la ligne",',
    '    "pawnStructure": "1-2 phrases sur la structure de pions typique",',
    '    "whitePlan": "1-2 phrases sur le plan principal des Blancs",',
    '    "blackPlan": "1-2 phrases sur le plan principal des Noirs"',
    '  },',
    '  "moves": [',
    '    {',
    '      "ply": 1,',
    '      "idea": "1-2 phrases concises : but immédiat du coup",',
    '      "plan": "1 phrase : comment ce coup s’inscrit dans le plan de milieu de jeu",',
    '      "threatsOrTraps": "1 phrase : menace, piège ou pourquoi éviter une erreur typique (ancré Stockfish)"',
    '    }',
    '  ]',
    '}',
    `Contrainte : le tableau "moves" doit contenir exactement ${req.plies.length} entrées pour les plis 1 à ${req.plies.length}. Français clair, sans Markdown autour du JSON.`,
  ].join('\n');

  return {
    systemInstruction: OPENING_STUDY_SYSTEM,
    contents: [{ role: 'user', text: userText }],
    maxOutputTokens: 4096,
    temperature: 0.3,
    timeoutMs: 90_000,
    thinkingLevel: 'LOW',
  };
}

export function buildOpeningBranchPrompt(req: OpeningBranchAiRequest): VertexGenerateRequest {
  const moveNum = Math.floor(req.ply / 2) + 1;
  const prefix = req.ply % 2 === 0 ? `${moveNum}.` : `${moveNum}...`;
  const lines = [
    '<stockfish_facts>',
    `Ouverture : ${req.eco ? `${req.eco} — ` : ''}${req.title}`,
    `Camp étudié : ${sideLabel(req.side)}`,
    `Ligne avant déviation : ${req.lineSanBefore.length > 0 ? formatNumberedLine(req.lineSanBefore) : '(position initiale)'}`,
    `Coup testé (déviation) : ${prefix} ${req.branchSan}`,
    ...(req.expectedSan ? [`Coup principal de la ligne : ${prefix} ${req.expectedSan}`] : []),
    ...(req.evalBeforeText ? [`Eval avant : ${req.evalBeforeText}`] : []),
    `Eval après ${req.branchSan} : ${req.evalAfterText}`,
    ...(req.cpDelta !== undefined ? [`Écart centipions : ${req.cpDelta >= 0 ? '+' : ''}${req.cpDelta} cp`] : []),
    ...(req.bestReplySan ? [`Meilleure réponse Stockfish : ${req.bestReplySan}`] : []),
    ...(req.pvSan?.length ? [`Suite Stockfish : ${req.pvSan.join(' ')}`] : []),
    ...(req.alternativesBefore?.length
      ? [`Alternatives principales avant déviation : ${req.alternativesBefore.map((a) => `${a.san} (${a.evalText})`).join(', ')}`]
      : []),
    '</stockfish_facts>',
    '',
    'Produis un JSON strict respectant exactement ce schéma :',
    '{',
    '  "verdict": "solid" | "dubious" | "mistake" | "transposition",',
    '  "idea": "1-2 phrases sur l’intention du coup testé",',
    '  "refutationOrPlan": "2-3 phrases : réfutation concrète si douteux/erreur, ou plan à suivre si solide/transposition (ancré Stockfish)"',
    '}',
    'Français clair, niveau club 1200–2000 Elo, sans texte hors du JSON.',
  ];

  return {
    systemInstruction: OPENING_STUDY_SYSTEM,
    contents: [{ role: 'user', text: lines.join('\n') }],
    maxOutputTokens: 1024,
    temperature: 0.3,
    timeoutMs: 30_000,
    thinkingLevel: 'LOW',
  };
}

/** Extrait et parse un objet JSON même si le modèle l'a entouré d'un bloc ```json ... ```. */
export function extractJsonObject(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1]!.trim() : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start < 0 || end <= start) {
    throw new AiServiceError('invalid', 'Réponse IA non structurée (JSON introuvable).', 502);
  }
  const slice = candidate.slice(start, end + 1);
  try {
    const parsed = JSON.parse(slice);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('not-object');
    }
    return parsed as Record<string, unknown>;
  } catch {
    throw new AiServiceError('invalid', 'Réponse IA JSON malformée.', 502);
  }
}

export function parseOpeningStudyAiOutput(
  rawText: string,
  req: OpeningStudyAiRequest,
  meta: { model: string; latencyMs: number },
): OpeningStudyAiResponse {
  const obj = extractJsonObject(rawText);
  const rawSummary = obj.summary;
  if (!rawSummary || typeof rawSummary !== 'object' || Array.isArray(rawSummary)) {
    throw new AiServiceError('invalid', 'Champ "summary" manquant dans la réponse IA.', 502);
  }
  const s = rawSummary as Record<string, unknown>;
  const summary = {
    overview: sanitizeStr(s.overview, 1000) || `Étude de ${req.title}.`,
    pawnStructure: sanitizeStr(s.pawnStructure, 500) || 'Structure typique de cette ouverture.',
    whitePlan: sanitizeStr(s.whitePlan, 500) || 'Développement harmonieux et jeu sur le centre.',
    blackPlan: sanitizeStr(s.blackPlan, 500) || 'Contre-jeu actif et égalisation du centre.',
  };

  if (!Array.isArray(obj.moves)) {
    throw new AiServiceError('invalid', 'Champ "moves" manquant dans la réponse IA.', 502);
  }

  const byPly = new Map<number, Record<string, unknown>>();
  for (let i = 0; i < obj.moves.length; i++) {
    const item = obj.moves[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const plyNum = Number.isInteger(Number(rec.ply)) ? Number(rec.ply) : i + 1;
    if (plyNum >= 1 && plyNum <= req.plies.length && !byPly.has(plyNum)) {
      byPly.set(plyNum, rec);
    }
  }

  const moves = req.plies.map((fact) => {
    const rec = byPly.get(fact.ply);
    return {
      ply: fact.ply,
      san: fact.san,
      uci: fact.uci,
      evalText: fact.evalText,
      idea: sanitizeStr(rec?.idea, 800) || `Coup théorique ${fact.san} (${fact.evalText}).`,
      plan: sanitizeStr(rec?.plan, 800) || 'Poursuit le plan principal de l’ouverture.',
      threatsOrTraps: sanitizeStr(rec?.threatsOrTraps, 800) || 'Aucune menace tactique immédiate signalée.',
    };
  });

  return {
    summary,
    moves,
    model: meta.model,
    latencyMs: meta.latencyMs,
  };
}

export function parseOpeningBranchAiOutput(
  rawText: string,
  req: OpeningBranchAiRequest,
  meta: { model: string; latencyMs: number },
): OpeningBranchAiResponse {
  const obj = extractJsonObject(rawText);
  const rawVerdict = typeof obj.verdict === 'string' ? obj.verdict.trim().toLowerCase() : '';
  const verdict: OpeningBranchVerdict = VALID_VERDICTS.has(rawVerdict as OpeningBranchVerdict)
    ? (rawVerdict as OpeningBranchVerdict)
    : req.cpDelta !== undefined && req.cpDelta <= -120
      ? 'mistake'
      : req.cpDelta !== undefined && req.cpDelta <= -55
        ? 'dubious'
        : 'solid';

  const idea = sanitizeStr(obj.idea, 800);
  const refutationOrPlan = sanitizeStr(obj.refutationOrPlan, 800);
  if (!idea && !refutationOrPlan) {
    throw new AiServiceError('invalid', 'Commentaire de variante vide dans la réponse IA.', 502);
  }

  return {
    verdict,
    evalText: req.evalAfterText,
    idea: idea || `Déviation ${req.branchSan}.`,
    refutationOrPlan: refutationOrPlan || 'Suivre la suite recommandée par Stockfish.',
    ...(req.bestReplySan ? { bestReplySan: req.bestReplySan } : {}),
    ...(req.pvSan && req.pvSan.length > 0 ? { pvSan: req.pvSan } : {}),
    model: meta.model,
    latencyMs: meta.latencyMs,
  };
}
