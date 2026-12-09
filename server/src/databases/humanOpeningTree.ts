import type {
  GameResultTag,
  HumanCriticalNode,
  HumanOpeningMoveStat,
  HumanOpeningPositionNode,
  HumanOpeningTreeRequest,
  HumanOpeningTreeResponse,
  LoadedGame,
  RawMoveNode,
} from '@rcg/shared';
import type { GameDatabaseReader } from './databaseCommon';

const FILES = 'abcdefgh';
const DEFAULT_MAX_GAMES = 1200;
const HARD_MAX_GAMES = 3000;
const DEFAULT_MAX_PLIES = 18;
const HARD_MAX_PLIES = 24;
const CRITICAL_MIN_NODE_GAMES = 8;
const CRITICAL_MIN_SECOND_MOVE_GAMES = 2;
const CRITICAL_SCORE_DROP_THRESHOLD = 15;

export interface MiniBoard {
  cells: string[]; // 64 cases a8..h1 (index = (7 - rank) * 8 + file)
  turn: 'w' | 'b';
  cWK: boolean;
  cWQ: boolean;
  cBK: boolean;
  cBQ: boolean;
  ep: string; // '-' ou case cible
  ply: number;
  halfMoveClock?: number;
}

function sqToIdx(sq: string): number {
  const f = FILES.indexOf(sq[0] ?? '');
  const r = Number(sq[1]) - 1;
  if (f < 0 || f > 7 || r < 0 || r > 7) return -1;
  return (7 - r) * 8 + f;
}

function idxToSq(idx: number): string {
  const r = 7 - Math.floor(idx / 8);
  const f = idx % 8;
  return `${FILES[f]}${r + 1}`;
}

export function createInitialMiniBoard(): MiniBoard {
  const startRows = [
    'rnbqkbnr',
    'pppppppp',
    '........',
    '........',
    '........',
    '........',
    'PPPPPPPP',
    'RNBQKBNR',
  ];
  const cells: string[] = [];
  for (const row of startRows) {
    for (const ch of row) cells.push(ch === '.' ? '' : ch);
  }
  return {
    cells,
    turn: 'w',
    cWK: true,
    cWQ: true,
    cBK: true,
    cBQ: true,
    ep: '-',
    ply: 0,
  };
}

export function miniBoardToFen(b: MiniBoard): { fenKey: string; fullFen: string } {
  const rows: string[] = [];
  for (let r = 0; r < 8; r++) {
    let row = '';
    let empty = 0;
    for (let c = 0; c < 8; c++) {
      const p = b.cells[r * 8 + c]!;
      if (!p) {
        empty += 1;
      } else {
        if (empty > 0) {
          row += String(empty);
          empty = 0;
        }
        row += p;
      }
    }
    if (empty > 0) row += String(empty);
    rows.push(row);
  }
  const castling =
    `${b.cWK ? 'K' : ''}${b.cWQ ? 'Q' : ''}${b.cBK ? 'k' : ''}${b.cBQ ? 'q' : ''}` || '-';
  const fenKey = `${rows.join('/')} ${b.turn} ${castling} ${b.ep}`;
  const fullMove = Math.floor(b.ply / 2) + 1;
  const hmc = b.halfMoveClock ?? 0;
  return { fenKey, fullFen: `${fenKey} ${hmc} ${fullMove}` };
}

function canPieceReach(b: MiniBoard, fromIdx: number, toIdx: number, pieceLower: string, isCapture: boolean): boolean {
  const fr = Math.floor(fromIdx / 8);
  const fc = fromIdx % 8;
  const tr = Math.floor(toIdx / 8);
  const tc = toIdx % 8;
  const dr = tr - fr;
  const dc = tc - fc;

  const clearRay = (): boolean => {
    const sr = Math.sign(dr);
    const sc = Math.sign(dc);
    let r = fr + sr;
    let c = fc + sc;
    while (r !== tr || c !== tc) {
      if (b.cells[r * 8 + c]) return false;
      r += sr;
      c += sc;
    }
    return true;
  };

  switch (pieceLower) {
    case 'p': {
      const dir = b.turn === 'w' ? -1 : 1;
      const startRow = b.turn === 'w' ? 6 : 1;
      if (!isCapture) {
        if (dc !== 0) return false;
        if (dr === dir && !b.cells[toIdx]) return true;
        if (fr === startRow && dr === 2 * dir && !b.cells[(fr + dir) * 8 + fc] && !b.cells[toIdx]) return true;
        return false;
      }
      return dr === dir && Math.abs(dc) === 1;
    }
    case 'n':
      return (Math.abs(dr) === 2 && Math.abs(dc) === 1) || (Math.abs(dr) === 1 && Math.abs(dc) === 2);
    case 'k':
      return Math.abs(dr) <= 1 && Math.abs(dc) <= 1 && (dr !== 0 || dc !== 0);
    case 'b':
      return Math.abs(dr) === Math.abs(dc) && dr !== 0 && clearRay();
    case 'r':
      return (dr === 0 || dc === 0) && (dr !== 0 || dc !== 0) && clearRay();
    case 'q':
      return ((dr === 0 || dc === 0) || Math.abs(dr) === Math.abs(dc)) && (dr !== 0 || dc !== 0) && clearRay();
    default:
      return false;
  }
}

/** Résout un coup SAN simple (pour les bases .pgn) en coup UCI sur le MiniBoard courant. */
export function sanToUciOnMiniBoard(b: MiniBoard, rawSan: string): string | null {
  const cleaned = rawSan.replace(/[+#?!]+$/g, '').trim();
  if (cleaned === 'O-O' || cleaned === '0-0') {
    return b.turn === 'w' ? 'e1g1' : 'e8g8';
  }
  if (cleaned === 'O-O-O' || cleaned === '0-0-0') {
    return b.turn === 'w' ? 'e1c1' : 'e8c8';
  }
  const m = /^([KQRBN])?([a-h])?([1-8])?(x)?([a-h][1-8])(?:=([QRBN]))?$/.exec(cleaned);
  if (!m) return null;
  const [, pieceChar, disFile, disRank, capFlag, targetSq, promoChar] = m;
  if (!targetSq) return null;
  const toIdx = sqToIdx(targetSq);
  if (toIdx < 0) return null;

  const pieceLower = (pieceChar ?? 'P').toLowerCase();
  const wantedCell = b.turn === 'w' ? pieceLower.toUpperCase() : pieceLower;
  const isCapture = Boolean(capFlag) || Boolean(b.cells[toIdx]) || (pieceLower === 'p' && targetSq === b.ep);

  for (let idx = 0; idx < 64; idx++) {
    if (b.cells[idx] !== wantedCell) continue;
    const sq = idxToSq(idx);
    if (disFile && sq[0] !== disFile) continue;
    if (disRank && sq[1] !== disRank) continue;
    if (!canPieceReach(b, idx, toIdx, pieceLower, isCapture)) continue;
    const promo = promoChar ? promoChar.toLowerCase() : '';
    return `${sq}${targetSq}${promo}`;
  }
  return null;
}

export function applyUciMoveToMiniBoard(b: MiniBoard, uci: string, sanHint?: string): string | null {
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return null;
  const fromSq = uci.slice(0, 2);
  const toSq = uci.slice(2, 4);
  const promo = uci[4];
  const fromIdx = sqToIdx(fromSq);
  const toIdx = sqToIdx(toSq);
  if (fromIdx < 0 || toIdx < 0) return null;

  const piece = b.cells[fromIdx];
  if (!piece) return null;
  const pLower = piece.toLowerCase();
  const isWhite = b.turn === 'w';
  const targetPiece = b.cells[toIdx];

  // Construit un SAN lisible si non fourni (cas SCID)
  let san = sanHint;
  if (!san) {
    if (pLower === 'k' && Math.abs((toIdx % 8) - (fromIdx % 8)) === 2) {
      san = toSq[0] === 'g' ? 'O-O' : 'O-O-O';
    } else if (pLower === 'p') {
      const cap = Boolean(targetPiece) || toSq === b.ep;
      san = `${cap ? `${fromSq[0]}x` : ''}${toSq}${promo ? `=${promo.toUpperCase()}` : ''}`;
    } else {
      san = `${pLower.toUpperCase()}${targetPiece ? 'x' : ''}${toSq}`;
    }
  }

  b.cells[fromIdx] = '';
  // Prise en passant
  if (pLower === 'p' && toSq === b.ep && !targetPiece) {
    const capRow = Math.floor(fromIdx / 8);
    const capCol = toIdx % 8;
    b.cells[capRow * 8 + capCol] = '';
  }
  // Roque
  if (pLower === 'k' && Math.abs((toIdx % 8) - (fromIdx % 8)) === 2) {
    const row = Math.floor(fromIdx / 8);
    if (toSq[0] === 'g') {
      b.cells[row * 8 + 5] = b.cells[row * 8 + 7]!;
      b.cells[row * 8 + 7] = '';
    } else if (toSq[0] === 'c') {
      b.cells[row * 8 + 3] = b.cells[row * 8 + 0]!;
      b.cells[row * 8 + 0] = '';
    }
  }

  b.cells[toIdx] = promo ? (isWhite ? promo.toUpperCase() : promo) : piece;

  // Mise à jour des droits de roque
  if (fromSq === 'e1') { b.cWK = false; b.cWQ = false; }
  if (fromSq === 'e8') { b.cBK = false; b.cBQ = false; }
  if (fromSq === 'h1' || toSq === 'h1') b.cWK = false;
  if (fromSq === 'a1' || toSq === 'a1') b.cWQ = false;
  if (fromSq === 'h8' || toSq === 'h8') b.cBK = false;
  if (fromSq === 'a8' || toSq === 'a8') b.cBQ = false;

  // Case en-passant
  if (pLower === 'p' && Math.abs(Math.floor(toIdx / 8) - Math.floor(fromIdx / 8)) === 2) {
    const epRow = (Math.floor(fromIdx / 8) + Math.floor(toIdx / 8)) / 2;
    b.ep = idxToSq(epRow * 8 + (fromIdx % 8));
  } else {
    b.ep = '-';
  }

  b.turn = isWhite ? 'b' : 'w';
  b.ply += 1;
  return san;
}

interface MutableMoveAcc {
  uci: string;
  san: string;
  games: number;
  whiteWins: number;
  draws: number;
  blackWins: number;
}

interface MutablePosAcc {
  fenKey: string;
  fullFen: string;
  turn: 'w' | 'b';
  minPly: number;
  sampleLineUci: string[];
  totalGames: number;
  moves: Map<string, MutableMoveAcc>;
}

function recordResultCounters(acc: MutableMoveAcc, result: GameResultTag): void {
  if (result === '1-0') acc.whiteWins += 1;
  else if (result === '0-1') acc.blackWins += 1;
  else if (result === '1/2-1/2') acc.draws += 1;
}

function ingestLoadedGame(
  tree: Map<string, MutablePosAcc>,
  loaded: LoadedGame,
  maxPlies: number,
): boolean {
  if (loaded.startFen && !loaded.startFen.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq')) {
    return false;
  }
  const board = createInitialMiniBoard();
  const pathUci: string[] = [];
  const limit = Math.min(maxPlies, loaded.moves.length);
  if (limit === 0) return false;

  for (let i = 0; i < limit; i++) {
    const node: RawMoveNode | undefined = loaded.moves[i];
    if (!node || node.isNull) break;

    const { fenKey, fullFen } = miniBoardToFen(board);
    const turn = board.turn;
    const uci = node.uci ?? (node.san ? sanToUciOnMiniBoard(board, node.san) : null);
    if (!uci) break;

    let posAcc = tree.get(fenKey);
    if (!posAcc) {
      posAcc = {
        fenKey,
        fullFen,
        turn,
        minPly: board.ply,
        sampleLineUci: [...pathUci],
        totalGames: 0,
        moves: new Map(),
      };
      tree.set(fenKey, posAcc);
    } else if (board.ply < posAcc.minPly) {
      posAcc.minPly = board.ply;
      posAcc.sampleLineUci = [...pathUci];
    }

    const appliedSan = applyUciMoveToMiniBoard(board, uci, node.san);
    if (!appliedSan) break;

    posAcc.totalGames += 1;
    let mvAcc = posAcc.moves.get(uci);
    if (!mvAcc) {
      mvAcc = { uci, san: appliedSan, games: 0, whiteWins: 0, draws: 0, blackWins: 0 };
      posAcc.moves.set(uci, mvAcc);
    }
    mvAcc.games += 1;
    recordResultCounters(mvAcc, loaded.result);
    pathUci.push(uci);
  }
  return pathUci.length > 0;
}

/**
 * Compile en mémoire un arbre d'ouvertures pondéré par les fréquences humaines réelles
 * sur un échantillon filtré de la base (.si5 / .si4 / .pgn), et isole les « Nœuds critiques ».
 */
export function buildHumanOpeningTree(
  reader: GameDatabaseReader,
  req: HumanOpeningTreeRequest,
): HumanOpeningTreeResponse {
  const maxGames = Math.max(10, Math.min(HARD_MAX_GAMES, Math.floor(req.maxGames ?? DEFAULT_MAX_GAMES)));
  const maxPlies = Math.max(4, Math.min(HARD_MAX_PLIES, Math.floor(req.maxPlies ?? DEFAULT_MAX_PLIES)));
  const eco = req.eco?.trim() ? req.eco.trim().toUpperCase() : undefined;

  // Collecte par pages de 200 parties sur les en-têtes filtrés
  const indices: number[] = [];
  let page = 1;
  while (indices.length < maxGames) {
    const res = reader.query({
      ...(req.minElo !== undefined ? { minElo: req.minElo } : {}),
      ...(req.maxElo !== undefined ? { maxElo: req.maxElo } : {}),
      ...(eco ? { eco } : {}),
      minPlies: 6,
      page,
      pageSize: 200,
    });
    for (const item of res.items) {
      indices.push(item.index);
      if (indices.length >= maxGames) break;
    }
    if (!res.hasMore || res.items.length === 0) break;
    page += 1;
  }

  const accTree = new Map<string, MutablePosAcc>();
  let sampledGames = 0;

  for (const idx of indices) {
    try {
      const game = reader.getGame(idx);
      if (ingestLoadedGame(accTree, game, maxPlies)) {
        sampledGames += 1;
      }
    } catch {
      /* partie corrompue ignorée */
    }
  }

  const positions: Record<string, HumanOpeningPositionNode> = {};
  const criticalCandidates: HumanCriticalNode[] = [];

  for (const pos of accTree.values()) {
    const moveStats: HumanOpeningMoveStat[] = Array.from(pos.moves.values())
      .sort((a, b) => b.games - a.games)
      .map((m) => {
        const decisiveTotal = m.whiteWins + m.draws + m.blackWins;
        const denom = decisiveTotal > 0 ? decisiveTotal : m.games;
        const moverWins = pos.turn === 'w' ? m.whiteWins : m.blackWins;
        const scoreForMoverPct = Math.round(((moverWins + 0.5 * m.draws) / denom) * 1000) / 10;
        const sharePct = Math.round((m.games / pos.totalGames) * 1000) / 10;
        return {
          uci: m.uci,
          san: m.san,
          games: m.games,
          sharePct,
          scoreForMoverPct,
          whiteWins: m.whiteWins,
          draws: m.draws,
          blackWins: m.blackWins,
        };
      });

    positions[pos.fenKey] = {
      fenKey: pos.fenKey,
      fullFen: pos.fullFen,
      turn: pos.turn,
      totalGames: pos.totalGames,
      moves: moveStats,
    };

    if (pos.totalGames >= CRITICAL_MIN_NODE_GAMES && moveStats.length >= 2) {
      const first = moveStats[0]!;
      const second = moveStats[1]!;
      if (second.games >= CRITICAL_MIN_SECOND_MOVE_GAMES) {
        const drop = Math.round((first.scoreForMoverPct - second.scoreForMoverPct) * 10) / 10;
        if (drop >= CRITICAL_SCORE_DROP_THRESHOLD) {
          criticalCandidates.push({
            fenKey: pos.fenKey,
            fullFen: pos.fullFen,
            turn: pos.turn,
            ply: pos.minPly,
            sampleLineUci: pos.sampleLineUci,
            totalGames: pos.totalGames,
            bestPopularMove: first,
            trapSecondMove: second,
            scoreDropPct: drop,
          });
        }
      }
    }
  }

  criticalCandidates.sort(
    (a, b) => b.scoreDropPct * Math.log2(b.totalGames + 1) - a.scoreDropPct * Math.log2(a.totalGames + 1),
  );

  return {
    sampledGames,
    maxPlies,
    ...(req.minElo !== undefined ? { minElo: req.minElo } : {}),
    ...(req.maxElo !== undefined ? { maxElo: req.maxElo } : {}),
    ...(eco ? { eco } : {}),
    positions,
    criticalNodes: criticalCandidates.slice(0, 12),
  };
}
