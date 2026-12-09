import type { ExtractedDatabaseEndgame, PieceColor, UciScore } from '@rcg/shared';
import { pvToSan, type GameState } from './chessGame';
import type { EndgameGoal, EndgamePieceCode, EndgamePreset } from './endgameCatalog';
import { scoreForPlayer } from './endgameGenerator';
import type { EndgameBlunder, EvalSnapshot } from './endgameSession';

export type TheoreticalVerdict = 'win' | 'draw' | 'loss';

export function countTotalPiecesInFen(fen: string): number {
  const placement = fen.split(' ')[0] ?? '';
  let count = 0;
  for (const ch of placement) {
    if (/[pnbrqkPNBRQK]/.test(ch)) count++;
  }
  return count;
}

/**
 * Détermine le verdict théorique (Gain / Nulle / Défaite) du point de vue de `playerColor`
 * en combinant prioritairement `UCI_ShowWDL` (alimenté par SyzygyPath sur ≤ 5 pièces) et le score UCI.
 */
export function classifyTheoreticalVerdict(
  snap: EvalSnapshot,
  playerColor: PieceColor,
): TheoreticalVerdict {
  if (snap.wdl) {
    const [w, d, l] = snap.wdl;
    const playerWin = snap.turn === playerColor ? w : l;
    const playerLoss = snap.turn === playerColor ? l : w;
    if (playerWin >= 620 && playerWin > d && playerWin > playerLoss) return 'win';
    if (playerLoss >= 620 && playerLoss > d && playerLoss > playerWin) return 'loss';
    if (d >= 620) return 'draw';
  }

  const oriented: UciScore = scoreForPlayer(snap.score, snap.turn, playerColor);
  if (oriented.kind === 'mate') {
    if (oriented.value > 0) return 'win';
    if (oriented.value < 0) return 'loss';
    return 'loss';
  }
  if (oriented.value >= 145) return 'win';
  if (oriented.value <= -145) return 'loss';
  return 'draw';
}

/**
 * Déduit automatiquement le contrat pédagogique d'une finale réelle extraite de `.si5` :
 * - si un camp est théoriquement gagnant -> le joueur incarne ce camp avec `goal = 'win'` (Conversion)
 * - si la finale est théoriquement nulle -> le joueur incarne le camp au trait avec `goal = 'draw'` (Survie)
 */
export function inferDatabaseEndgameContract(
  extractedTurn: PieceColor,
  snap: EvalSnapshot | null,
): { playerColor: PieceColor; goal: EndgameGoal; verdictLabel: string } {
  if (!snap) {
    return {
      playerColor: extractedTurn,
      goal: 'win',
      verdictLabel: 'Conversion libre',
    };
  }
  const turnVerdict = classifyTheoreticalVerdict(snap, extractedTurn);
  if (turnVerdict === 'win') {
    return {
      playerColor: extractedTurn,
      goal: 'win',
      verdictLabel: 'Conversion d’un gain théorique',
    };
  }
  if (turnVerdict === 'loss') {
    const winner: PieceColor = extractedTurn === 'w' ? 'b' : 'w';
    return {
      playerColor: winner,
      goal: 'win',
      verdictLabel: 'Conversion d’un gain théorique',
    };
  }
  return {
    playerColor: extractedTurn,
    goal: 'draw',
    verdictLabel: 'Survie en nulle théorique',
  };
}

export function buildDatabaseEndgamePreset(
  extracted: ExtractedDatabaseEndgame,
  contractLabel: string,
): EndgamePreset {
  const placement = extracted.fen.split(' ')[0] ?? '';
  const white: EndgamePieceCode[] = [];
  const black: EndgamePieceCode[] = [];
  for (const ch of placement) {
    if (/[QRBNP]/.test(ch)) white.push(ch.toLowerCase() as EndgamePieceCode);
    else if (/[qrbnp]/.test(ch)) black.push(ch as EndgamePieceCode);
  }

  return {
    id: `db-endgame-${extracted.materialTag.toLowerCase()}`,
    group: 'technical',
    name: `Base .si5 · ${extracted.materialTag} (${extracted.pieceCount} pièces)`,
    shortLabel: extracted.materialTag,
    difficulty: extracted.pieceCount <= 5 ? 2 : 3,
    material: { white, black },
    canDefend: true,
    defaultGoal: 'win',
    verifyWithEngine: false,
    fallbackFen: extracted.fen,
    guide: {
      summary: `${contractLabel} extraite de ${extracted.summary.white} – ${extracted.summary.black} (${extracted.summary.event || 'Base locale'}, coup ${extracted.moveNumber}).`,
      principles: [
        'Activez immédiatement votre Roi : en finale à peu de pièces, le Roi vaut une pièce active.',
        'Surveillez chaque transition de pions (percée ou échange menant à une table Syzygy gagnante ou nulle).',
        'En mode survie strict, tout coup qui change le verdict théorique (WDL / Syzygy) vous ramène immédiatement au coup fautif.',
      ],
      pitfalls: [
        'Pousser un pion prématurément sans le soutien du Roi.',
        'Oublier la règle des 50 coups ou offrir un pat défensif dans une finale gagnante.',
      ],
    },
  };
}

/**
 * Détecte une bascule stricte du verdict théorique (`Gain -> Nulle/Perte` ou `Nulle -> Perte`)
 * pour les drills chirurgicaux Syzygy / WDL.
 */
export function detectStrictVerdictFlip(
  before: EvalSnapshot | null,
  after: EvalSnapshot | null,
  playerColor: PieceColor,
  goal: EndgameGoal,
  playedSan: string,
  ply: number,
  fenBefore: string,
): EndgameBlunder | null {
  if (!before || !after) return null;
  const vBefore = classifyTheoreticalVerdict(before, playerColor);
  const vAfter = classifyTheoreticalVerdict(after, playerColor);
  const bestUci = before.bestMove;
  const bestSan = bestUci ? (pvToSan(fenBefore, [bestUci], 1)[0] ?? bestUci) : undefined;

  if (goal === 'win' && vBefore === 'win' && vAfter !== 'win') {
    return {
      ply,
      playedSan,
      ...(bestUci ? { bestUci } : {}),
      ...(bestSan ? { bestSan } : {}),
      reason:
        vAfter === 'draw'
          ? `Le verdict théorique a basculé de Gain vers Nulle sur ${playedSan}.`
          : `Le verdict théorique a basculé de Gain vers Défaite sur ${playedSan}.`,
    };
  }

  if (goal === 'draw' && (vBefore === 'draw' || vBefore === 'win') && vAfter === 'loss') {
    return {
      ply,
      playedSan,
      ...(bestUci ? { bestUci } : {}),
      ...(bestSan ? { bestSan } : {}),
      reason: `Le verdict théorique a basculé de Nulle tenue vers Défaite sur ${playedSan}.`,
    };
  }

  return null;
}

/** Tronque proprement `GameState` juste avant le demi-coup fautif `faultyPly` (1-based). */
export function rewindGameBeforePly(game: GameState, faultyPly: number): GameState {
  const keep = Math.max(0, faultyPly - 1);
  return {
    startFen: game.startFen,
    moves: game.moves.slice(0, keep),
    ply: keep,
  };
}
