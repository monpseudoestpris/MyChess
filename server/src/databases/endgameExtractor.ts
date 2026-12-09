import type {
  ExtractDatabaseEndgameRequest,
  ExtractedDatabaseEndgame,
  LoadedGame,
} from '@rcg/shared';
import type { GameDatabaseReader } from './databaseCommon';
import {
  applyUciMoveToMiniBoard,
  createInitialMiniBoard,
  miniBoardToFen,
  sanToUciOnMiniBoard,
  type MiniBoard,
} from './humanOpeningTree';

const PIECE_RANK_ORDER = ['Q', 'R', 'B', 'N', 'P'];

function countAndTagBoard(b: MiniBoard): {
  pieceCount: number;
  hasBothKings: boolean;
  materialTag: string;
} {
  let whiteKing = false;
  let blackKing = false;
  const whiteOther: string[] = [];
  const blackOther: string[] = [];

  for (const cell of b.cells) {
    if (!cell) continue;
    if (cell === 'K') whiteKing = true;
    else if (cell === 'k') blackKing = true;
    else if (cell === cell.toUpperCase()) whiteOther.push(cell);
    else blackOther.push(cell.toUpperCase());
  }

  const sortSide = (arr: string[]) =>
    arr.sort((a, c) => PIECE_RANK_ORDER.indexOf(a) - PIECE_RANK_ORDER.indexOf(c)).join('');

  const wStr = `K${sortSide(whiteOther)}`;
  const bStr = `K${sortSide(blackOther)}`;
  const materialTag = wStr.length >= bStr.length ? `${wStr}v${bStr}` : `${bStr}v${wStr}`;

  return {
    pieceCount: (whiteKing ? 1 : 0) + (blackKing ? 1 : 0) + whiteOther.length + blackOther.length,
    hasBothKings: whiteKing && blackKing,
    materialTag,
  };
}

export function extractEndgameFromLoadedGame(
  loaded: LoadedGame,
  maxPieces: number,
): ExtractedDatabaseEndgame | null {
  if (loaded.startFen || loaded.moves.length < 24) return null;
  const board = createInitialMiniBoard();
  board.halfMoveClock = 0;

  let prevCount = 32;
  for (let i = 0; i < loaded.moves.length; i++) {
    const node = loaded.moves[i]!;
    if (node.isNull) return null;
    const uci = node.uci ?? (node.san ? sanToUciOnMiniBoard(board, node.san) : null);
    if (!uci) return null;

    // Détection pion avant d'appliquer le coup pour l'horloge des 50 coups
    const fromFile = 'abcdefgh'.indexOf(uci[0] ?? '');
    const fromRank = Number(uci[1]) - 1;
    const movingCell =
      fromFile >= 0 && fromRank >= 0 ? board.cells[(7 - fromRank) * 8 + fromFile] : '';
    const isPawnMove = movingCell === 'P' || movingCell === 'p';

    const san = applyUciMoveToMiniBoard(board, uci, node.san);
    if (!san) return null;

    const info = countAndTagBoard(board);
    if (!info.hasBothKings) return null;

    const wasCapture = info.pieceCount < prevCount;
    board.halfMoveClock = isPawnMove || wasCapture ? 0 : (board.halfMoveClock ?? 0) + 1;
    prevCount = info.pieceCount;

    const remainingPlies = loaded.moves.length - 1 - i;
    if (info.pieceCount >= 3 && info.pieceCount <= maxPieces && remainingPlies >= 4) {
      const { fullFen } = miniBoardToFen(board);
      return {
        fen: fullFen,
        turn: board.turn,
        pieceCount: info.pieceCount,
        materialTag: info.materialTag,
        ply: board.ply,
        moveNumber: Math.floor(board.ply / 2) + 1,
        summary: loaded.summary,
      };
    }
  }
  return null;
}

/**
 * Parcourt un échantillon aléatoire rapide de la base ouverte pour extraire une vraie finale
 * comportant entre 3 et `maxPieces` pièces (3..7) avec au moins 4 demi-coups restants.
 */
export function extractRandomEndgameFromDatabase(
  reader: GameDatabaseReader,
  req: ExtractDatabaseEndgameRequest = {},
  rng: () => number = Math.random,
): ExtractedDatabaseEndgame | null {
  const maxPieces = Math.max(3, Math.min(7, req.maxPieces ?? 5));
  const total = reader.info().totalGames;
  if (total <= 0) return null;

  const maxAttempts = Math.min(total, 180);
  const startOffset = Math.floor(rng() * total);
  // Pas premier avec `total` ou balayage pseudo-aléatoire borné sans doublons
  const tried = new Set<number>();

  // 1) Essai rapide via pickRandom filtré sur des parties longues (>= 60 demi-coups)
  for (let k = 0; k < 28; k++) {
    const picked = reader.pickRandom(
      {
        minPlies: 60,
        ...(req.minElo !== undefined ? { minElo: req.minElo } : {}),
      },
      rng,
    );
    if (!picked || tried.has(picked.index)) continue;
    tried.add(picked.index);
    try {
      const loaded = reader.getGame(picked.index);
      const found = extractEndgameFromLoadedGame(loaded, maxPieces);
      if (found) return found;
    } catch {
      /* partie malformée ignorée */
    }
  }

  // 2) Balayage linéaire déterministe à partir d'un offset aléatoire (pour les bases sans plyCount indexé comme PGN)
  for (let step = 0; step < maxAttempts; step++) {
    const idx = (startOffset + step * 7) % total;
    if (tried.has(idx)) continue;
    tried.add(idx);
    try {
      const loaded = reader.getGame(idx);
      if (req.minElo !== undefined) {
        const w = loaded.summary.whiteElo ?? 0;
        const b = loaded.summary.blackElo ?? 0;
        if (w < req.minElo && b < req.minElo) continue;
      }
      const found = extractEndgameFromLoadedGame(loaded, maxPieces);
      if (found) return found;
    } catch {
      /* partie malformée ignorée */
    }
  }

  return null;
}
