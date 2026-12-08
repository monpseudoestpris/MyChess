import { Chess } from 'chess.js';
import {
  scoreToPlayerCp,
  type PieceColor,
  type PieceType,
  type PlyEval,
  type ReviewedMove,
  type UciScore,
} from '@rcg/shared';
import { estimatePvMaterialDelta } from './pvExplorer';

export type DangerSeverity = 'critical' | 'high' | 'medium';
export type DangerKind = 'mate' | 'refutation' | 'tactic' | 'hanging' | 'under-attack' | 'check';

export interface SideDanger {
  id: string;
  /** Camp qui SUBIT le danger (ex. 'w' = danger qui menace les Blancs) */
  threatenedSide: PieceColor;
  severity: DangerSeverity;
  kind: DangerKind;
  title: string;
  detail?: string;
  /** Flèche directe sur le plateau (attaquant -> cible, ou premier coup de la menace) */
  arrow?: { from: string; to: string; label?: string };
  /** PV complète de la menace (jouable jusqu'au bout sur le plateau) */
  pvUci?: string[];
  baseFen?: string;
  score?: UciScore;
  scoreTurn?: PieceColor;
}

export interface PositionDangers {
  /** Dangers qui pèsent sur les Blancs */
  white: SideDanger[];
  /** Dangers qui pèsent sur les Noirs */
  black: SideDanger[];
}

const PIECE_VALUES: Record<PieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

const PIECE_NAMES_FR: Record<PieceType, string> = {
  p: 'Pion',
  n: 'Cavalier',
  b: 'Fou',
  r: 'Tour',
  q: 'Dame',
  k: 'Roi',
};

const FILES = 'abcdefgh';

interface CellPiece {
  type: PieceType;
  color: PieceColor;
  square: string;
  r: number;
  c: number;
}

const KNIGHT_OFFSETS: ReadonlyArray<[number, number]> = [
  [-2, -1], [-2, 1], [-1, -2], [-1, 2],
  [1, -2], [1, 2], [2, -1], [2, 1],
];
const KING_OFFSETS: ReadonlyArray<[number, number]> = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1], [0, 1],
  [1, -1], [1, 0], [1, 1],
];
const DIAG_DIRS: ReadonlyArray<[number, number]> = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ORTHO_DIRS: ReadonlyArray<[number, number]> = [[-1, 0], [1, 0], [0, -1], [0, 1]];

function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

/** Retourne toutes les pièces de couleur `byColor` qui attaquent (ou défendent) la case `(tr, tc)`. */
function findSquareAttackers(
  grid: Array<Array<CellPiece | null>>,
  tr: number,
  tc: number,
  byColor: PieceColor,
): CellPiece[] {
  const out: CellPiece[] = [];

  // 1. Pions : un pion blanc attaque vers r-1 (donc vient de r+1), un pion noir attaque vers r+1 (vient de r-1)
  const pawnRow = byColor === 'w' ? tr + 1 : tr - 1;
  for (const dc of [-1, 1]) {
    const pc = tc + dc;
    if (inBounds(pawnRow, pc)) {
      const cell = grid[pawnRow]?.[pc];
      if (cell && cell.color === byColor && cell.type === 'p') out.push(cell);
    }
  }

  // 2. Cavaliers
  for (const [dr, dc] of KNIGHT_OFFSETS) {
    const r = tr + dr;
    const c = tc + dc;
    if (inBounds(r, c)) {
      const cell = grid[r]?.[c];
      if (cell && cell.color === byColor && cell.type === 'n') out.push(cell);
    }
  }

  // 3. Roi
  for (const [dr, dc] of KING_OFFSETS) {
    const r = tr + dr;
    const c = tc + dc;
    if (inBounds(r, c)) {
      const cell = grid[r]?.[c];
      if (cell && cell.color === byColor && cell.type === 'k') out.push(cell);
    }
  }

  // 4. Rayons diagonaux (Fou / Dame)
  for (const [dr, dc] of DIAG_DIRS) {
    let r = tr + dr;
    let c = tc + dc;
    while (inBounds(r, c)) {
      const cell = grid[r]?.[c];
      if (cell) {
        if (cell.color === byColor && (cell.type === 'b' || cell.type === 'q')) out.push(cell);
        break;
      }
      r += dr;
      c += dc;
    }
  }

  // 5. Rayons orthogonaux (Tour / Dame)
  for (const [dr, dc] of ORTHO_DIRS) {
    let r = tr + dr;
    let c = tc + dc;
    while (inBounds(r, c)) {
      const cell = grid[r]?.[c];
      if (cell) {
        if (cell.color === byColor && (cell.type === 'r' || cell.type === 'q')) out.push(cell);
        break;
      }
      r += dr;
      c += dc;
    }
  }

  return out;
}

function severityRank(s: DangerSeverity): number {
  if (s === 'critical') return 0;
  if (s === 'high') return 1;
  return 2;
}

function materialGainLabel(delta: number): string | undefined {
  if (delta >= 8) return 'gagne la Dame';
  if (delta >= 5) return 'gagne une Tour';
  if (delta >= 3) return 'gagne une pièce';
  if (delta >= 2) return 'gagne la qualité / matériel';
  if (delta >= 1) return 'gagne un pion';
  return undefined;
}

/**
 * Analyse les dangers sur la position `fen` pour LES DEUX CÔTÉS (Blancs et Noirs) :
 * - Dangers issus de l'évaluation moteur (mat forcé, réfutation d'une erreur, suite tactique forte)
 * - Dangers tactiques directs sur l'échiquier (mat en 1, échec, pièces en prise non défendues,
 *   pièces attaquées par une pièce de moindre valeur).
 */
export function analyzePositionDangers(input: {
  fen: string;
  plyEval?: PlyEval | null;
  currentMove?: ReviewedMove | null;
}): PositionDangers {
  const { fen, plyEval, currentMove } = input;
  const white: SideDanger[] = [];
  const black: SideDanger[] = [];

  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return { white, black };
  }

  const turn: PieceColor = chess.turn();
  const opp: PieceColor = turn === 'w' ? 'b' : 'w';
  const pushFor = (side: PieceColor, d: SideDanger) => {
    (side === 'w' ? white : black).push(d);
  };

  // 1. Échec au roi immédiat pour le camp au trait
  if (chess.inCheck()) {
    pushFor(turn, {
      id: `check-${turn}`,
      threatenedSide: turn,
      severity: 'high',
      kind: 'check',
      title: 'Roi en échec',
      detail: 'Parade immédiate obligatoire',
    });
  }

  // 2. Mat en 1 immédiat disponible pour le camp au trait (menace critique pour l'adversaire `opp`)
  const legal = chess.moves({ verbose: true });
  const mateInOne = legal.find((m) => m.san.endsWith('#'));
  if (mateInOne) {
    const uci = mateInOne.from + mateInOne.to + (mateInOne.promotion ?? '');
    pushFor(opp, {
      id: `mate1-${opp}-${uci}`,
      threatenedSide: opp,
      severity: 'critical',
      kind: 'mate',
      title: `Mat en 1 : ${mateInOne.san}`,
      detail: `${turn === 'w' ? 'Les Blancs' : 'Les Noirs'} matent immédiatement`,
      arrow: { from: mateInOne.from, to: mateInOne.to, label: mateInOne.san },
      pvUci: [uci],
      baseFen: fen,
      score: { kind: 'mate', value: 1 },
      scoreTurn: turn,
    });
  }

  // 3. Menaces moteur depuis plyEval (camp au trait `turn` menaçant `opp`)
  const topLine = plyEval?.lines.find((l) => l.rank === 1) ?? plyEval?.lines[0];
  const topPv = topLine?.pv && topLine.pv.length > 0
    ? topLine.pv
    : plyEval?.bestMove
      ? [plyEval.bestMove]
      : [];
  const topScore = topLine?.score ?? plyEval?.score;
  if (topScore && topPv.length > 0 && !mateInOne) {
    const firstUci = topPv[0]!;
    const arrow = firstUci.length >= 4
      ? { from: firstUci.slice(0, 2), to: firstUci.slice(2, 4) }
      : undefined;

    if (topScore.kind === 'mate' && topScore.value > 0) {
      pushFor(opp, {
        id: `engine-mate-${opp}-${firstUci}`,
        threatenedSide: opp,
        severity: 'critical',
        kind: 'mate',
        title: `Mat forcé en ${topScore.value}`,
        detail: `Suite imparable (${topPv.length} demi-coups)`,
        ...(arrow ? { arrow } : {}),
        pvUci: topPv,
        baseFen: fen,
        score: topScore,
        scoreTurn: turn,
      });
    } else {
      const cpForTurn = scoreToPlayerCp(topScore, turn, turn);
      const isPlayedError = Boolean(
        currentMove &&
        currentMove.side === opp &&
        (currentMove.classification === 'inaccuracy' ||
          currentMove.classification === 'mistake' ||
          currentMove.classification === 'blunder'),
      );
      const matDelta = estimatePvMaterialDelta(fen, topPv, turn, 8);
      const gainText = materialGainLabel(matDelta);

      if (isPlayedError) {
        pushFor(opp, {
          id: `engine-refutation-${opp}-${firstUci}`,
          threatenedSide: opp,
          severity: currentMove?.classification === 'blunder' ? 'critical' : 'high',
          kind: 'refutation',
          title: 'Réfutation adverse',
          detail: gainText
            ? `Punit l'erreur et ${gainText}`
            : `Ligne punitive sur ${topPv.length} demi-coups`,
          ...(arrow ? { arrow } : {}),
          pvUci: topPv,
          baseFen: fen,
          score: topScore,
          scoreTurn: turn,
        });
      } else if (cpForTurn >= 150 || matDelta >= 2) {
        pushFor(opp, {
          id: `engine-tactic-${opp}-${firstUci}`,
          threatenedSide: opp,
          severity: cpForTurn >= 350 || matDelta >= 3 ? 'high' : 'medium',
          kind: 'tactic',
          title: gainText ? `Menace tactique (${gainText})` : 'Pression tactique forte',
          detail: `Suite moteur (${topPv.length} demi-coups)`,
          ...(arrow ? { arrow } : {}),
          pvUci: topPv,
          baseFen: fen,
          score: topScore,
          scoreTurn: turn,
        });
      }
    }
  }

  // 4. Dangers statiques/tactiques sur l'échiquier pour LES DEUX CÔTÉS (Blancs ET Noirs)
  const rawBoard = chess.board();
  const grid: Array<Array<CellPiece | null>> = rawBoard.map((row, r) =>
    row.map((cell, c) =>
      cell
        ? {
            type: cell.type as PieceType,
            color: cell.color as PieceColor,
            square: `${FILES[c]}${8 - r}`,
            r,
            c,
          }
        : null,
    ),
  );

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = grid[r]?.[c];
      if (!piece || piece.type === 'k') continue;

      const enemyColor: PieceColor = piece.color === 'w' ? 'b' : 'w';
      const attackers = findSquareAttackers(grid, r, c, enemyColor);
      if (attackers.length === 0) continue;

      const defenders = findSquareAttackers(grid, r, c, piece.color);
      attackers.sort((a, b) => PIECE_VALUES[a.type] - PIECE_VALUES[b.type]);
      const weakestAttacker = attackers[0]!;
      const pieceVal = PIECE_VALUES[piece.type];
      const attackerVal = PIECE_VALUES[weakestAttacker.type];

      if (defenders.length === 0) {
        // Pièce non défendue en prise (ignorer pion isolé peu prioritaire si pas au trait, mais signaler pièces >= 3 ou pion si au trait de l'attaquant)
        if (pieceVal >= 3 || enemyColor === turn) {
          pushFor(piece.color, {
            id: `hanging-${piece.color}-${piece.square}`,
            threatenedSide: piece.color,
            severity: pieceVal >= 5 ? 'high' : 'medium',
            kind: 'hanging',
            title: `${PIECE_NAMES_FR[piece.type]} ${piece.square} en prise`,
            detail: `Attaqué par ${PIECE_NAMES_FR[weakestAttacker.type]} ${weakestAttacker.square}, non défendu`,
            arrow: { from: weakestAttacker.square, to: piece.square },
          });
        }
      } else if (attackerVal < pieceVal) {
        // Pièce attaquée par une pièce de valeur strictement inférieure
        pushFor(piece.color, {
          id: `under-attack-${piece.color}-${piece.square}`,
          threatenedSide: piece.color,
          severity: pieceVal - attackerVal >= 4 ? 'high' : 'medium',
          kind: 'under-attack',
          title: `${PIECE_NAMES_FR[piece.type]} ${piece.square} menacé`,
          detail: `Attaqué par ${PIECE_NAMES_FR[weakestAttacker.type]} ${weakestAttacker.square} (pièce moindre)`,
          arrow: { from: weakestAttacker.square, to: piece.square },
        });
      }
    }
  }

  const sortAndTrim = (list: SideDanger[]) =>
    list
      .sort((a, b) => severityRank(a.severity) - severityRank(b.severity))
      .slice(0, 4);

  return {
    white: sortAndTrim(white),
    black: sortAndTrim(black),
  };
}
