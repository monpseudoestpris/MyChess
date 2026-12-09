import { Chess } from 'chess.js';
import {
  scoreToWinPercent,
  type PieceColor,
  type PieceType,
  type PlyEval,
  type PlyLineEval,
} from '@rcg/shared';
import type { ArrowSpec, SquareHighlight } from '../components/board/boardTypes';
import { pvToSan } from './chessGame';

export type SharpnessLevel = 'calm' | 'tense' | 'sharp';
export type CascadingHintLevel = 0 | 1 | 2 | 3;

export interface PositionSharpnessReport {
  /** Score de tension de la position (0..100), indépendant de qui mène. */
  readonly sharpnessScore: number;
  readonly level: SharpnessLevel;
  readonly label: 'Calme' | 'Tendue' | 'Tranchante';
  /** Vrai si un seul coup préserve nettement le résultat (écart Win% PV1 vs PV2 >= seuil). */
  readonly isCritical: boolean;
  /** Écart en points de probabilité de gain (0..100) entre le 1er et le 2e coup. */
  readonly winGap: number;
  /** Probabilités W/D/L en % (somme = 100) si fournies par le moteur, sans les imposer à l'écran. */
  readonly wdlPercentages: { readonly win: number; readonly draw: number; readonly loss: number } | null;
}

export interface OpponentSlipReport {
  /** Vrai si le dernier coup adverse a offert un bond significatif de Win% au joueur. */
  readonly triggered: boolean;
  /** Gain de probabilité de victoire (points de %) offert par le coup adverse. */
  readonly winGain: number;
  /** Vrai si la punition exige elle-même un coup unique (position critique). */
  readonly requiresPrecisePunishment: boolean;
}

export interface CascadingHintOutput {
  readonly level: CascadingHintLevel;
  readonly title: string;
  readonly detail: string;
  readonly arrows: ArrowSpec[];
  readonly highlights: SquareHighlight[];
  readonly bestMoveUci?: string;
  readonly bestMoveSan?: string;
  readonly bestPvUci?: string[];
  readonly bestPvSan?: string[];
}

export interface TacticalScanSummary {
  /** Pièces du joueur en prise directe (attaquées et non défendues). */
  readonly ownHanging: number;
  /** Pièces du joueur non défendues (loose pieces, non attaquées). */
  readonly ownLoose: number;
  /** Pièces adverses en prise directe ou sous-défendues. */
  readonly opponentVulnerable: number;
  /** Nombre total de cases signalées sur l'échiquier. */
  readonly totalHighlighted: number;
}

export interface TacticalScanOverlay {
  readonly highlights: SquareHighlight[];
  readonly summary: TacticalScanSummary;
}

/** Seuil d'écart Win% entre le 1er et le 2e meilleur coup pour signaler un moment critique. */
export const CRITICAL_WIN_GAP_THRESHOLD = 18;
/** Seuil de gain Win% sur le dernier coup adverse pour signaler une opportunité tactique. */
export const OPPONENT_SLIP_WIN_GAIN_THRESHOLD = 15;

const PIECE_VALUES: Readonly<Record<PieceType, number>> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

const PIECE_NAMES_FR: Readonly<Record<PieceType, string>> = {
  p: 'Pion',
  n: 'Cavalier',
  b: 'Fou',
  r: 'Tour',
  q: 'Dame',
  k: 'Roi',
};

const FILES = 'abcdefgh';
const KNIGHT_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [-2, -1], [-2, 1], [-1, -2], [-1, 2],
  [1, -2], [1, 2], [2, -1], [2, 1],
];
const KING_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1], [0, 1],
  [1, -1], [1, 0], [1, 1],
];
const DIAG_DIRS: ReadonlyArray<readonly [number, number]> = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ORTHO_DIRS: ReadonlyArray<readonly [number, number]> = [[-1, 0], [1, 0], [0, -1], [0, 1]];

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

function toSquare(r: number, c: number): string {
  return `${FILES[c]}${8 - r}`;
}

/**
 * Inverse légalement le trait d'un FEN pour le « Radar de menaces » (coup nul).
 * Retourne `null` si la position est invalide, terminée, ou si le camp au trait est déjà en échec
 * (passer son tour sous échec est illégal : la menace est déjà l'échec actif).
 */
export function invertFenTurnForThreatRadar(fen: string): string | null {
  if (!fen || typeof fen !== 'string') return null;
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return null;
  }
  if (chess.isGameOver() || chess.inCheck()) {
    return null;
  }
  const parts = fen.trim().split(/\s+/);
  if (parts.length < 4) return null;
  const [placement, turn, castling, , , fullmoveRaw] = parts;
  if (!placement || (turn !== 'w' && turn !== 'b')) return null;

  const nextTurn: PieceColor = turn === 'w' ? 'b' : 'w';
  const fullNum = Number.parseInt(fullmoveRaw ?? '1', 10);
  const safeFull = Number.isFinite(fullNum) && fullNum >= 1 ? fullNum : 1;
  const nextFull = turn === 'b' ? safeFull + 1 : safeFull;
  // La case de prise en passant est obligatoirement purgée lors d'une passe de trait.
  const candidateFen = `${placement} ${nextTurn} ${castling || '-'} - 0 ${nextFull}`;

  try {
    const inverted = new Chess(candidateFen);
    if (inverted.moves().length === 0) return null;
    return candidateFen;
  } catch {
    return null;
  }
}

function normalizeWdlPercentages(
  wdl: readonly [number, number, number] | undefined,
): { win: number; draw: number; loss: number } | null {
  if (!wdl) return null;
  const [w, d, l] = wdl;
  const sum = w + d + l;
  if (!Number.isFinite(sum) || sum <= 0) return null;
  const win = Math.round((w / sum) * 100);
  const loss = Math.round((l / sum) * 100);
  const draw = clamp(100 - win - loss, 0, 100);
  return { win, draw, loss };
}

/**
 * Calcule le tranchant (tension WDL + dispersion MultiPV) et détecte si la position
 * est un « moment critique » (un seul coup maintient l'avantage ou sauve la partie),
 * sans jamais révéler quel camp est gagnant.
 */
export function computePositionSharpness(params: {
  wdl?: readonly [number, number, number];
  lines?: readonly PlyLineEval[];
  turn: PieceColor;
  criticalThreshold?: number;
}): PositionSharpnessReport {
  const threshold = params.criticalThreshold ?? CRITICAL_WIN_GAP_THRESHOLD;
  const sorted = params.lines ? [...params.lines].sort((a, b) => a.rank - b.rank) : [];
  const line1 = sorted[0];
  const line2 = sorted[1];
  const line3 = sorted[2];

  let winGap = 0;
  let spread13 = 0;
  if (line1 && line2) {
    const w1 = scoreToWinPercent(line1.score, params.turn, params.turn);
    const w2 = scoreToWinPercent(line2.score, params.turn, params.turn);
    winGap = Math.round(Math.max(0, w1 - w2) * 10) / 10;
    const w3 = line3 ? scoreToWinPercent(line3.score, params.turn, params.turn) : w2;
    spread13 = Math.max(winGap, w1 - w3);
  }

  const isCritical = winGap >= threshold;
  const effectiveWdl = params.wdl ?? line1?.wdl;
  const wdlPercentages = normalizeWdlPercentages(effectiveWdl);

  let rawScore = 0;
  if (effectiveWdl) {
    const sum = effectiveWdl[0] + effectiveWdl[1] + effectiveWdl[2];
    if (sum > 0) {
      const pW = effectiveWdl[0] / sum;
      const pD = effectiveWdl[1] / sum;
      const pL = effectiveWdl[2] / sum;
      // Tension bilatérale W*L (culmine quand gain et défaite coexistent sans nulle)
      const bilateralRisk = 4 * pW * pL; // 0..1
      const nonDrawBalance = (1 - pD) * (1 - Math.abs(pW - pL)); // 0..1
      const wdlSharpness = (bilateralRisk * 0.78 + nonDrawBalance * 0.34) * 100;
      // Une position à coup unique (ex. gain forcé unique ou défense unique) élève aussi la tension
      const pvBoost = clamp(winGap * 1.35, 0, 52);
      rawScore = Math.max(wdlSharpness, wdlSharpness * 0.55 + pvBoost);
    }
  } else if (sorted.length >= 2) {
    // Repli pour les moteurs sans UCI_ShowWDL : dispersion MultiPV + proximité de la zone décisive (50%)
    const w1 = line1 ? scoreToWinPercent(line1.score, params.turn, params.turn) : 50;
    const contestFactor = 1 - Math.abs(w1 - 50) / 55; // proche de 1 autour de l'équilibre, 0 si déjà plié
    rawScore = clamp(spread13 * 1.7 + Math.max(0, contestFactor) * 24, 0, 100);
  }

  const sharpnessScore = Math.round(clamp(rawScore, 0, 100));
  const level: SharpnessLevel = sharpnessScore >= 60 ? 'sharp' : sharpnessScore >= 32 ? 'tense' : 'calm';
  const label = level === 'sharp' ? 'Tranchante' : level === 'tense' ? 'Tendue' : 'Calme';

  return {
    sharpnessScore,
    level,
    label,
    isCritical,
    winGap,
    wdlPercentages,
  };
}

/**
 * Détecte si le dernier coup joué par l'adversaire (Maia, Rodent, Coach) constitue une vraie faute
 * exploitable par le joueur humain (mode « Chasse aux erreurs naturelles »).
 */
export function detectOpponentSlip(params: {
  prevPlyEval: PlyEval | null;
  currentPlyEval: PlyEval | null;
  humanColor: PieceColor;
  minWinGain?: number;
}): OpponentSlipReport {
  const { prevPlyEval, currentPlyEval, humanColor } = params;
  const minGain = params.minWinGain ?? OPPONENT_SLIP_WIN_GAIN_THRESHOLD;

  if (!prevPlyEval?.score || !currentPlyEval?.score) {
    return { triggered: false, winGain: 0, requiresPrecisePunishment: false };
  }
  // Le coup qui vient d'être joué doit être celui de l'adversaire (trait passé au joueur humain)
  if (prevPlyEval.turn === humanColor || currentPlyEval.turn !== humanColor) {
    return { triggered: false, winGain: 0, requiresPrecisePunishment: false };
  }

  const winBefore = scoreToWinPercent(prevPlyEval.score, prevPlyEval.turn, humanColor);
  const winAfter = scoreToWinPercent(currentPlyEval.score, currentPlyEval.turn, humanColor);
  const winGain = Math.round((winAfter - winBefore) * 10) / 10;

  if (winGain < minGain || winAfter < 38) {
    return { triggered: false, winGain: Math.max(0, winGain), requiresPrecisePunishment: false };
  }

  const sharpness = computePositionSharpness({
    ...(currentPlyEval.wdl ? { wdl: currentPlyEval.wdl } : {}),
    lines: currentPlyEval.lines,
    turn: currentPlyEval.turn,
  });

  return {
    triggered: true,
    winGain,
    requiresPrecisePunishment: sharpness.isCritical,
  };
}

function describePieceAt(fen: string, square: string): string {
  try {
    const chess = new Chess(fen);
    const piece = chess.get(square as Parameters<Chess['get']>[0]);
    if (!piece) return square;
    return `${PIECE_NAMES_FR[piece.type as PieceType]} en ${square}`;
  } catch {
    return square;
  }
}

/**
 * Construit la sortie visuelle et textuelle d'un indice gradué sans spoiler :
 * - Palier 1 : Radar de menace adverse (flèche rouge issue de l'inversion du trait)
 * - Palier 2 : Case de départ seule (surlignage Or Champagne sans la destination)
 * - Palier 3 : Coup complet SAN + flèche verte + variante PV
 */
export function buildCascadingHint(params: {
  level: CascadingHintLevel;
  fen: string;
  bestMoveUci?: string;
  bestPvUci?: readonly string[];
  threatFen?: string | null;
  threatMoveUci?: string;
  threatPvUci?: readonly string[];
}): CascadingHintOutput {
  const { level, fen, bestMoveUci, bestPvUci, threatFen, threatMoveUci, threatPvUci } = params;
  if (level === 0) {
    return { level: 0, title: '', detail: '', arrows: [], highlights: [] };
  }

  let inCheck = false;
  try {
    inCheck = new Chess(fen).inCheck();
  } catch {
    inCheck = false;
  }

  // ---- Palier 1 : Radar de menace adverse ----
  if (level === 1) {
    if (inCheck) {
      return {
        level: 1,
        title: 'Palier 1 · Roi sous échec direct',
        detail: 'Votre Roi est actuellement en échec : parez l’échec (déplacement, interception ou capture de l’attaquant).',
        arrows: [],
        highlights: [],
      };
    }
    if (threatMoveUci && threatMoveUci.length >= 4 && threatFen) {
      const from = threatMoveUci.slice(0, 2);
      const to = threatMoveUci.slice(2, 4);
      const pvList = threatPvUci && threatPvUci.length > 0 ? [...threatPvUci] : [threatMoveUci];
      const sanList = pvToSan(threatFen, pvList, 4);
      const threatSan = sanList[0] ?? threatMoveUci;
      return {
        level: 1,
        title: `Palier 1 · Menace adverse : ${threatSan}`,
        detail: sanList.length > 1
          ? `Si l’adversaire rejouait immédiatement, il viserait ${sanList.join(' ')}.`
          : `Si l’adversaire avait le trait, il jouerait ${threatSan} (${from} → ${to}).`,
        arrows: [{ from, to, rank: 1, tone: 'danger', label: threatSan }],
        highlights: [],
      };
    }
    return {
      level: 1,
      title: 'Palier 1 · Radar de menace',
      detail: 'Aucune menace tactique directe détectée : cherchez à améliorer votre pièce la moins active.',
      arrows: [],
      highlights: [],
    };
  }

  // ---- Palier 2 : Pièce à mobiliser (sans la case d'arrivée) ----
  if (level === 2) {
    if (!bestMoveUci || bestMoveUci.length < 4) {
      return {
        level: 2,
        title: 'Palier 2 · Pièce à mobiliser',
        detail: 'Calcul du meilleur candidat en cours…',
        arrows: [],
        highlights: [],
      };
    }
    const from = bestMoveUci.slice(0, 2);
    const pieceLabel = describePieceAt(fen, from);
    const arrows: ArrowSpec[] = [];
    if (!inCheck && threatMoveUci && threatMoveUci.length >= 4 && threatFen) {
      const tSan = pvToSan(threatFen, [threatMoveUci], 1)[0] ?? threatMoveUci;
      arrows.push({ from: threatMoveUci.slice(0, 2), to: threatMoveUci.slice(2, 4), rank: 2, tone: 'danger', label: tSan });
    }
    return {
      level: 2,
      title: `Palier 2 · Mobilisez votre ${pieceLabel}`,
      detail: `Trouvez la meilleure case d’arrivée pour votre ${pieceLabel}.`,
      arrows,
      highlights: [{ square: from, color: '#e5c481', opacity: 0.46, badge: '?' }],
      bestMoveUci,
    };
  }

  // ---- Palier 3 : Coup complet & suite ----
  if (!bestMoveUci || bestMoveUci.length < 4) {
    return {
      level: 3,
      title: 'Palier 3 · Coup conseillé',
      detail: 'Aucun coup disponible sur cette position.',
      arrows: [],
      highlights: [],
    };
  }
  const from = bestMoveUci.slice(0, 2);
  const to = bestMoveUci.slice(2, 4);
  const pvUci = bestPvUci && bestPvUci.length > 0 ? [...bestPvUci] : [bestMoveUci];
  const pvSan = pvToSan(fen, pvUci, 8);
  const bestSan = pvSan[0] ?? bestMoveUci;

  return {
    level: 3,
    title: `Palier 3 · Coup recommandé : ${bestSan}`,
    detail: pvSan.length > 1 ? `Suite principale : ${pvSan.join(' ')}` : `Jouer ${bestSan} (${from} → ${to}).`,
    arrows: [{ from, to, rank: 0, tone: 'best', label: bestSan }],
    highlights: [{ square: from, color: '#6fd18e', opacity: 0.28 }],
    bestMoveUci,
    bestMoveSan: bestSan,
    bestPvUci: pvUci,
    bestPvSan: pvSan,
  };
}

interface BoardCell {
  type: PieceType;
  color: PieceColor;
  square: string;
  r: number;
  c: number;
}

function buildGrid(chess: Chess): Array<Array<BoardCell | null>> {
  const raw = chess.board();
  const grid: Array<Array<BoardCell | null>> = [];
  for (let r = 0; r < 8; r++) {
    const row: Array<BoardCell | null> = [];
    for (let c = 0; c < 8; c++) {
      const cell = raw[r]?.[c];
      row.push(
        cell
          ? {
              type: cell.type as PieceType,
              color: cell.color as PieceColor,
              square: toSquare(r, c),
              r,
              c,
            }
          : null,
      );
    }
    grid.push(row);
  }
  return grid;
}

function getDirectControlsFrom(grid: Array<Array<BoardCell | null>>, p: BoardCell): BoardCell[] {
  const controls: BoardCell[] = [];
  const pushCoord = (r: number, c: number) => {
    if (!inBounds(r, c)) return;
    controls.push(
      grid[r]?.[c] ?? { type: 'p', color: p.color, square: toSquare(r, c), r, c },
    );
  };
  const ray = (dirs: ReadonlyArray<readonly [number, number]>) => {
    for (const [dr, dc] of dirs) {
      let r = p.r + dr;
      let c = p.c + dc;
      while (inBounds(r, c)) {
        const hit = grid[r]?.[c];
        pushCoord(r, c);
        if (hit) break;
        r += dr;
        c += dc;
      }
    }
  };

  switch (p.type) {
    case 'p': {
      const dr = p.color === 'w' ? -1 : 1;
      pushCoord(p.r + dr, p.c - 1);
      pushCoord(p.r + dr, p.c + 1);
      break;
    }
    case 'n':
      for (const [dr, dc] of KNIGHT_OFFSETS) pushCoord(p.r + dr, p.c + dc);
      break;
    case 'k':
      for (const [dr, dc] of KING_OFFSETS) pushCoord(p.r + dr, p.c + dc);
      break;
    case 'b':
      ray(DIAG_DIRS);
      break;
    case 'r':
      ray(ORTHO_DIRS);
      break;
    case 'q':
      ray(DIAG_DIRS);
      ray(ORTHO_DIRS);
      break;
  }
  return controls;
}

/**
 * Calcule sans aucun moteur UCI le calque de « Scan visuel » :
 * - Rouge corail (`!`) : pièce en prise directe (`attaquants > 0 && défenseurs === 0`)
 *   ou attaquée par une pièce de valeur strictement moindre / plus d'attaquants que de défenseurs (`A/D`).
 * - Ambre doux (`0`) : pièce non défendue (*loose piece*, `0` défenseur et `0` attaquant, hors Roi et pions sur leur rangée initiale).
 */
export function computeTacticalScanOverlay(
  fen: string,
  perspective: PieceColor,
): TacticalScanOverlay {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return {
      highlights: [],
      summary: { ownHanging: 0, ownLoose: 0, opponentVulnerable: 0, totalHighlighted: 0 },
    };
  }

  const grid = buildGrid(chess);
  const byColorBySquare = {
    w: new Map<string, BoardCell[]>(),
    b: new Map<string, BoardCell[]>(),
  };

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = grid[r]?.[c];
      if (!piece) continue;
      for (const target of getDirectControlsFrom(grid, piece)) {
        const map = byColorBySquare[piece.color];
        const list = map.get(target.square);
        if (list) list.push(piece);
        else map.set(target.square, [piece]);
      }
    }
  }

  const highlights: SquareHighlight[] = [];
  let ownHanging = 0;
  let ownLoose = 0;
  let opponentVulnerable = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = grid[r]?.[c];
      if (!piece || piece.type === 'k') continue;

      const enemyColor: PieceColor = piece.color === 'w' ? 'b' : 'w';
      const attackers = byColorBySquare[enemyColor].get(piece.square) ?? [];
      const defenders = byColorBySquare[piece.color].get(piece.square) ?? [];
      const val = PIECE_VALUES[piece.type];
      const minAttackerVal = attackers.reduce((min, a) => Math.min(min, PIECE_VALUES[a.type]), Infinity);

      const isHanging = attackers.length > 0 && defenders.length === 0;
      const isOutnumbered = attackers.length > defenders.length && defenders.length > 0;
      const isUnderAttackByLesser = attackers.length > 0 && minAttackerVal < val;

      if (isHanging || isOutnumbered || isUnderAttackByLesser) {
        if (piece.color === perspective) ownHanging += 1;
        else opponentVulnerable += 1;

        highlights.push({
          square: piece.square,
          color: piece.color === perspective ? '#e7786a' : '#6fd18e',
          opacity: isHanging ? 0.45 : 0.34,
          badge: isHanging ? '!' : `${attackers.length}/${defenders.length}`,
        });
        continue;
      }

      // Pièce en l'air (loose piece) : 0 défenseur, hors pions restés sur leur rangée de départ (2e/7e)
      const isHomeRankPawn = piece.type === 'p' && ((piece.color === 'w' && piece.r === 6) || (piece.color === 'b' && piece.r === 1));
      if (defenders.length === 0 && attackers.length === 0 && !isHomeRankPawn) {
        if (piece.color === perspective) ownLoose += 1;
        highlights.push({
          square: piece.square,
          color: '#e8b85a',
          opacity: 0.28,
          badge: '0',
        });
      }
    }
  }

  return {
    highlights,
    summary: {
      ownHanging,
      ownLoose,
      opponentVulnerable,
      totalHighlighted: highlights.length,
    },
  };
}
