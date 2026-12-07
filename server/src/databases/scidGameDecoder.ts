import type { RawMoveNode } from '@rcg/shared';

type Color = 0 | 1; // 0 = White, 1 = Black
type PieceKind = 'k' | 'q' | 'r' | 'b' | 'n' | 'p';

const ENCODE_NAG = 11;
const ENCODE_COMMENT = 12;
const ENCODE_START_MARKER = 13;
const ENCODE_END_MARKER = 14;
const ENCODE_END_GAME = 15;

const KING_DIFFS = [0, -9, -8, -7, -1, 1, 7, 8, 9];
const KNIGHT_DIFFS = [0, -17, -15, -10, -6, 6, 10, 15, 17];
const PAWN_DIFFS = [7, 8, 9, 7, 8, 9, 7, 8, 9, 7, 8, 9, 7, 8, 9, 16];
const PAWN_PROMOS: ReadonlyArray<PieceKind | undefined> = [
  undefined, undefined, undefined,
  'q', 'q', 'q',
  'r', 'r', 'r',
  'b', 'b', 'b',
  'n', 'n', 'n',
  undefined,
];

const COMMON_TAGS: ReadonlyArray<string> = [
  'WhiteCountry', 'BlackCountry', 'Annotator', 'PlyCount',
  'EventDate', 'Opening', 'Variation', 'Setup',
  'Source', 'SetUp', 'FEN', 'WhiteTitle', 'BlackTitle', 'TimeControl',
];

const FILES = 'abcdefgh';

function sqToAlgebraic(sq: number): string {
  return `${FILES[sq & 7]}${(sq >> 3) + 1}`;
}

interface SidePieces {
  count: number;
  squares: Int8Array; // 16 slots, -1 if empty
  kinds: Array<PieceKind | null>; // 16 slots
}

interface BoardState {
  side: Color;
  /** Pour chaque case 0..63 : index dans le camp (0..15), ou -1 si vide. */
  sqSlot: Int8Array;
  /** Pour chaque case 0..63 : couleur (0=W, 1=B), ou -1 si vide. */
  sqColor: Int8Array;
  pieces: [SidePieces, SidePieces];
}

function cloneBoard(b: BoardState): BoardState {
  return {
    side: b.side,
    sqSlot: Int8Array.from(b.sqSlot),
    sqColor: Int8Array.from(b.sqColor),
    pieces: [
      { count: b.pieces[0].count, squares: Int8Array.from(b.pieces[0].squares), kinds: [...b.pieces[0].kinds] },
      { count: b.pieces[1].count, squares: Int8Array.from(b.pieces[1].squares), kinds: [...b.pieces[1].kinds] },
    ],
  };
}

function makeEmptyBoard(side: Color): BoardState {
  const sqSlot = new Int8Array(64).fill(-1);
  const sqColor = new Int8Array(64).fill(-1);
  const mkSide = (): SidePieces => ({
    count: 0,
    squares: new Int8Array(16).fill(-1),
    kinds: new Array<PieceKind | null>(16).fill(null),
  });
  return { side, sqSlot, sqColor, pieces: [mkSide(), mkSide()] };
}

function addPiece(b: BoardState, color: Color, slot: number, sq: number, kind: PieceKind): void {
  const sp = b.pieces[color];
  sp.squares[slot] = sq;
  sp.kinds[slot] = kind;
  if (slot + 1 > sp.count) sp.count = slot + 1;
  b.sqSlot[sq] = slot;
  b.sqColor[sq] = color;
}

/** Position initiale standard SCID (Roi en 0, pièces rangée arrière en 1..7, pions a..h en 8..15). */
function makeStandardBoard(): BoardState {
  const b = makeEmptyBoard(0);
  const wLayout: Array<[number, PieceKind]> = [
    [4, 'k'], [0, 'r'], [1, 'n'], [2, 'b'], [3, 'q'], [5, 'b'], [6, 'n'], [7, 'r'],
    [8, 'p'], [9, 'p'], [10, 'p'], [11, 'p'], [12, 'p'], [13, 'p'], [14, 'p'], [15, 'p'],
  ];
  const bLayout: Array<[number, PieceKind]> = [
    [60, 'k'], [56, 'r'], [57, 'n'], [58, 'b'], [59, 'q'], [61, 'b'], [62, 'n'], [63, 'r'],
    [48, 'p'], [49, 'p'], [50, 'p'], [51, 'p'], [52, 'p'], [53, 'p'], [54, 'p'], [55, 'p'],
  ];
  wLayout.forEach(([sq, kind], slot) => addPiece(b, 0, slot, sq, kind));
  bLayout.forEach(([sq, kind], slot) => addPiece(b, 1, slot, sq, kind));
  return b;
}

/** Construit l'état SCID depuis une FEN (Roi réservé au slot 0, autres pièces dans l'ordre a1..h8). */
function makeBoardFromFen(fen: string): BoardState {
  const parts = fen.trim().split(/\s+/);
  const placement = parts[0] ?? '';
  const side: Color = parts[1] === 'b' ? 1 : 0;
  const b = makeEmptyBoard(side);

  const ranks = placement.split('/');
  const pending: [Array<[number, PieceKind]>, Array<[number, PieceKind]>] = [[], []];
  const kings: [number, number] = [-1, -1];

  for (let r = 0; r < 8 && r < ranks.length; r++) {
    const rankIdx = 7 - r;
    let fileIdx = 0;
    for (const ch of ranks[r]!) {
      if (ch >= '1' && ch <= '8') {
        fileIdx += ch.charCodeAt(0) - 48;
      } else {
        const color: Color = ch === ch.toUpperCase() ? 0 : 1;
        const kind = ch.toLowerCase() as PieceKind;
        const sq = (rankIdx << 3) | fileIdx;
        if (kind === 'k') kings[color] = sq;
        else pending[color].push([sq, kind]);
        fileIdx++;
      }
    }
  }

  for (const color of [0, 1] as const) {
    // SCID ordonne les pièces hors-roi par indice de case croissant (a1=0 .. h8=63)
    pending[color].sort((a, c) => a[0] - c[0]);
    if (kings[color] >= 0) {
      addPiece(b, color, 0, kings[color], 'k');
    }
    let slot = 1;
    for (const [sq, kind] of pending[color]) {
      if (slot >= 16) break;
      addPiece(b, color, slot++, sq, kind);
    }
  }
  return b;
}

function removeCapturedPiece(b: BoardState, enemy: Color, capSq: number): void {
  const capSlot = b.sqSlot[capSq]!;
  if (capSlot < 0 || b.sqColor[capSq] !== enemy) return;
  const sp = b.pieces[enemy];
  const lastSlot = sp.count - 1;
  b.sqSlot[capSq] = -1;
  b.sqColor[capSq] = -1;

  if (capSlot !== lastSlot && lastSlot >= 0) {
    const movedSq = sp.squares[lastSlot]!;
    const movedKind = sp.kinds[lastSlot]!;
    sp.squares[capSlot] = movedSq;
    sp.kinds[capSlot] = movedKind;
    if (movedSq >= 0) b.sqSlot[movedSq] = capSlot;
  }
  if (lastSlot >= 0) {
    sp.squares[lastSlot] = -1;
    sp.kinds[lastSlot] = null;
    sp.count = lastSlot;
  }
}

function movePieceOnBoard(b: BoardState, color: Color, slot: number, from: number, to: number, newKind?: PieceKind): void {
  const sp = b.pieces[color];
  b.sqSlot[from] = -1;
  b.sqColor[from] = -1;
  sp.squares[slot] = to;
  if (newKind) sp.kinds[slot] = newKind;
  b.sqSlot[to] = slot;
  b.sqColor[to] = color;
}

function applyMove(
  b: BoardState,
  slot: number,
  from: number,
  to: number,
  promo?: PieceKind,
  castle?: 'kingside' | 'queenside',
): void {
  const color = b.side;
  const enemy: Color = color === 0 ? 1 : 0;
  const kind = b.pieces[color].kinds[slot];

  // Capture directe sur la case destination
  if (b.sqColor[to] === enemy) {
    removeCapturedPiece(b, enemy, to);
  } else if (kind === 'p' && (from & 7) !== (to & 7)) {
    // Prise en passant : pion adverse sur (file destination, rank départ)
    const epSq = (from & 56) | (to & 7);
    if (b.sqColor[epSq] === enemy) {
      removeCapturedPiece(b, enemy, epSq);
    }
  }

  movePieceOnBoard(b, color, slot, from, to, promo);

  // Déplacement de la tour en cas de roque
  if (castle) {
    const rankBase = color === 0 ? 0 : 56;
    const rookFrom = castle === 'kingside' ? rankBase + 7 : rankBase;
    const rookTo = castle === 'kingside' ? rankBase + 5 : rankBase + 3;
    const rookSlot = b.sqSlot[rookFrom]!;
    if (rookSlot >= 0 && b.sqColor[rookFrom] === color) {
      movePieceOnBoard(b, color, rookSlot, rookFrom, rookTo);
    }
  }

  b.side = enemy;
}

export interface DecodedScidGame {
  extraTags: Record<string, string>;
  startFen?: string;
  rootComment?: string;
  moves: RawMoveNode[];
}

interface CommentTarget {
  kind: 'root' | 'node';
  node?: RawMoveNode;
}

/** Décode un buffer binaire de partie SCID (.sg4 ou .sg5) en arbre de coups UCI + commentaires + NAGs + RAV. */
export function decodeScidGameBuffer(buf: Buffer): DecodedScidGame {
  let pos = 0;
  const len = buf.length;
  const extraTags: Record<string, string> = {};

  // 1. Extra tags
  while (pos < len) {
    const tagLen = buf[pos++]!;
    if (tagLen === 0) break;
    if (tagLen === 255) {
      // EventDate compact sur 3 octets
      pos += 3;
      continue;
    }
    let tagName: string;
    if (tagLen > 240) {
      tagName = COMMON_TAGS[tagLen - 241] ?? `Tag${tagLen}`;
    } else {
      if (pos + tagLen > len) break;
      tagName = buf.toString('utf8', pos, pos + tagLen);
      pos += tagLen;
    }
    if (pos >= len) break;
    const valLen = buf[pos++]!;
    if (pos + valLen > len) break;
    const val = buf.toString('utf8', pos, pos + valLen);
    pos += valLen;
    extraTags[tagName] = val;
  }

  // 2. Flags + éventuelle FEN initiale
  let startFen: string | undefined;
  if (pos < len) {
    const flags = buf[pos++]!;
    if ((flags & 1) !== 0) {
      const nul = buf.indexOf(0, pos);
      if (nul !== -1) {
        startFen = buf.toString('utf8', pos, nul).trim() || undefined;
        pos = nul + 1;
      }
    }
  }

  const rootBoard = startFen ? makeBoardFromFen(startFen) : makeStandardBoard();
  const commentTargets: CommentTarget[] = [];

  // 3. Flux binaire de coups (récursif pour les RAV)
  const decodeSequence = (board: BoardState, isRoot: boolean): RawMoveNode[] => {
    const seq: RawMoveNode[] = [];
    let prevBoardSnapshot: BoardState | null = null;

    while (pos < len) {
      const byte = buf[pos++]!;
      const pieceNum = (byte >> 4) & 0x0f;
      const val = byte & 0x0f;

      if (pieceNum === 0 && val >= ENCODE_NAG) {
        if (val === ENCODE_NAG) {
          if (pos < len) {
            const nag = buf[pos++]!;
            const last = seq[seq.length - 1];
            if (last && nag > 0) (last.nags ??= []).push(nag);
          }
          continue;
        }
        if (val === ENCODE_COMMENT) {
          const last = seq[seq.length - 1];
          if (last) commentTargets.push({ kind: 'node', node: last });
          else if (isRoot) commentTargets.push({ kind: 'root' });
          continue;
        }
        if (val === ENCODE_START_MARKER) {
          const branchBoard = prevBoardSnapshot ? cloneBoard(prevBoardSnapshot) : cloneBoard(board);
          const variation = decodeSequence(branchBoard, false);
          const last = seq[seq.length - 1];
          if (last && variation.length > 0) {
            (last.variations ??= []).push(variation);
          }
          continue;
        }
        if (val === ENCODE_END_MARKER) {
          if (!isRoot) break;
          continue;
        }
        if (val === ENCODE_END_GAME) {
          break;
        }
      }

      prevBoardSnapshot = cloneBoard(board);

      // Coup nul (pieceNum === 0 && val === 0)
      if (pieceNum === 0 && val === 0) {
        board.side = board.side === 0 ? 1 : 0;
        seq.push({ isNull: true, san: '--' });
        continue;
      }

      const sp = board.pieces[board.side];
      const from = sp.squares[pieceNum]!;
      const kind = sp.kinds[pieceNum];
      if (from < 0 || !kind) {
        // Flux corrompu ou désynchronisé : on arrête proprement cette séquence
        break;
      }

      let to = -1;
      let promo: PieceKind | undefined;
      let castle: 'kingside' | 'queenside' | undefined;

      if (kind === 'k') {
        if (val === 9) {
          to = from - 2;
          castle = 'queenside';
        } else if (val === 10) {
          to = from + 2;
          castle = 'kingside';
        } else if (val >= 1 && val <= 8) {
          to = from + KING_DIFFS[val]!;
        }
      } else if (kind === 'n') {
        if (val >= 1 && val <= 8) to = from + KNIGHT_DIFFS[val]!;
      } else if (kind === 'r') {
        to = val >= 8 ? ((val - 8) << 3) | (from & 7) : (from & 56) | val;
      } else if (kind === 'b') {
        const fdiff = (val & 7) - (from & 7);
        to = val < 8 ? from + fdiff * 9 : from - fdiff * 7;
      } else if (kind === 'q') {
        if (val === (from & 7)) {
          if (pos >= len) break;
          to = buf[pos++]! - 64;
        } else if (val < 8) {
          to = (from & 56) | val;
        } else {
          to = ((val - 8) << 3) | (from & 7);
        }
      } else if (kind === 'p') {
        const diff = PAWN_DIFFS[val]!;
        to = board.side === 0 ? from + diff : from - diff;
        promo = PAWN_PROMOS[val];
      }

      if (to < 0 || to > 63) break;

      const uci = sqToAlgebraic(from) + sqToAlgebraic(to) + (promo ?? '');
      applyMove(board, pieceNum, from, to, promo, castle);
      seq.push({ uci });
    }
    return seq;
  };

  const moves = decodeSequence(rootBoard, true);

  // 4. Lecture des commentaires NUL-terminés en fin de flux
  let rootComment: string | undefined;
  for (const target of commentTargets) {
    if (pos >= len) break;
    const nul = buf.indexOf(0, pos);
    const end = nul === -1 ? len : nul;
    const text = buf.toString('utf8', pos, end).trim();
    pos = nul === -1 ? len : nul + 1;
    if (!text) continue;
    if (target.kind === 'root') {
      rootComment = rootComment ? `${rootComment}\n${text}` : text;
    } else if (target.node) {
      target.node.comment = target.node.comment ? `${target.node.comment}\n${text}` : text;
    }
  }

  return {
    extraTags,
    ...(startFen ? { startFen } : {}),
    ...(rootComment ? { rootComment } : {}),
    moves,
  };
}
