/**
 * Détecteur rapide d'échec et mat sur un buffer binaire de partie SCID (.sg4 / .sg5).
 * Décode uniquement la ligne principale (ignore RAV, commentaires, NAG) sans allocations
 * de chaînes, puis vérifie l'échec et mat sur la position finale (prise en passant incluse).
 */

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

const KNIGHT_DELTAS: ReadonlyArray<readonly [number, number]> = [
  [-2, -1], [-2, 1], [-1, -2], [-1, 2],
  [1, -2], [1, 2], [2, -1], [2, 1],
];
const KING_DELTAS: ReadonlyArray<readonly [number, number]> = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1], [0, 1],
  [1, -1], [1, 0], [1, 1],
];
const ORTHO_DIRS: ReadonlyArray<readonly [number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAG_DIRS: ReadonlyArray<readonly [number, number]> = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

// Codage compact par case : 0 = vide, >0 = Blancs, <0 = Noirs
const P_KING = 1;
const P_QUEEN = 2;
const P_ROOK = 3;
const P_BISHOP = 4;
const P_KNIGHT = 5;
const P_PAWN = 6;

const KIND_TO_CODE: Readonly<Record<PieceKind, number>> = {
  k: P_KING,
  q: P_QUEEN,
  r: P_ROOK,
  b: P_BISHOP,
  n: P_KNIGHT,
  p: P_PAWN,
};

interface SidePieces {
  count: number;
  squares: Int8Array;
  kinds: Array<PieceKind | null>;
}

interface FastBoard {
  side: Color;
  sqSlot: Int8Array;
  sqColor: Int8Array;
  pieces: [SidePieces, SidePieces];
  epSq: number; // 0..63 ou -1
}

function makeEmptyBoard(side: Color, epSq = -1): FastBoard {
  const sqSlot = new Int8Array(64).fill(-1);
  const sqColor = new Int8Array(64).fill(-1);
  const mkSide = (): SidePieces => ({
    count: 0,
    squares: new Int8Array(16).fill(-1),
    kinds: new Array<PieceKind | null>(16).fill(null),
  });
  return { side, sqSlot, sqColor, pieces: [mkSide(), mkSide()], epSq };
}

function addPiece(b: FastBoard, color: Color, slot: number, sq: number, kind: PieceKind): void {
  const sp = b.pieces[color];
  sp.squares[slot] = sq;
  sp.kinds[slot] = kind;
  if (slot + 1 > sp.count) sp.count = slot + 1;
  b.sqSlot[sq] = slot;
  b.sqColor[sq] = color;
}

function makeStandardBoard(): FastBoard {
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

function parseAlgebraicSquare(s: string | undefined): number {
  if (!s || s.length !== 2) return -1;
  const f = s.charCodeAt(0) - 97;
  const r = s.charCodeAt(1) - 49;
  if (f < 0 || f > 7 || r < 0 || r > 7) return -1;
  return (r << 3) | f;
}

function makeBoardFromFen(fen: string): FastBoard {
  const parts = fen.trim().split(/\s+/);
  const placement = parts[0] ?? '';
  const side: Color = parts[1] === 'b' ? 1 : 0;
  const epSq = parseAlgebraicSquare(parts[3]);
  const b = makeEmptyBoard(side, epSq);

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
    pending[color].sort((a, c) => a[0] - c[0]);
    if (kings[color] >= 0) addPiece(b, color, 0, kings[color], 'k');
    let slot = 1;
    for (const [sq, kind] of pending[color]) {
      if (slot >= 16) break;
      addPiece(b, color, slot++, sq, kind);
    }
  }
  return b;
}

function removeCapturedPiece(b: FastBoard, enemy: Color, capSq: number): void {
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

function movePiece(b: FastBoard, color: Color, slot: number, from: number, to: number, newKind?: PieceKind): void {
  const sp = b.pieces[color];
  b.sqSlot[from] = -1;
  b.sqColor[from] = -1;
  sp.squares[slot] = to;
  if (newKind) sp.kinds[slot] = newKind;
  b.sqSlot[to] = slot;
  b.sqColor[to] = color;
}

function applyMove(
  b: FastBoard,
  slot: number,
  from: number,
  to: number,
  promo?: PieceKind,
  castle?: 'kingside' | 'queenside',
): void {
  const color = b.side;
  const enemy: Color = color === 0 ? 1 : 0;
  const kind = b.pieces[color].kinds[slot];

  if (b.sqColor[to] === enemy) {
    removeCapturedPiece(b, enemy, to);
  } else if (kind === 'p' && (from & 7) !== (to & 7)) {
    const epCapSq = (from & 56) | (to & 7);
    if (b.sqColor[epCapSq] === enemy) {
      removeCapturedPiece(b, enemy, epCapSq);
    }
  }

  movePiece(b, color, slot, from, to, promo);

  if (castle) {
    const rankBase = color === 0 ? 0 : 56;
    const rookFrom = castle === 'kingside' ? rankBase + 7 : rankBase;
    const rookTo = castle === 'kingside' ? rankBase + 5 : rankBase + 3;
    const rookSlot = b.sqSlot[rookFrom]!;
    if (rookSlot >= 0 && b.sqColor[rookFrom] === color) {
      movePiece(b, color, rookSlot, rookFrom, rookTo);
    }
  }

  b.epSq = kind === 'p' && Math.abs(to - from) === 16 ? ((from + to) >> 1) : -1;
  b.side = enemy;
}

function buildCells(b: FastBoard): Int8Array {
  const cells = new Int8Array(64);
  for (const color of [0, 1] as const) {
    const sign = color === 0 ? 1 : -1;
    const sp = b.pieces[color];
    for (let i = 0; i < sp.count; i++) {
      const sq = sp.squares[i]!;
      const kind = sp.kinds[i];
      if (sq >= 0 && kind) {
        cells[sq] = sign * KIND_TO_CODE[kind];
      }
    }
  }
  return cells;
}

/** Vrai si la case `sq` est attaquée par le camp `attacker` (0=Blancs, 1=Noirs). */
export function isSquareAttacked(cells: Int8Array, sq: number, attacker: Color): boolean {
  const sign = attacker === 0 ? 1 : -1;
  const f = sq & 7;
  const r = sq >> 3;

  // Pions attaquants
  const pawnRank = attacker === 0 ? r - 1 : r + 1;
  if (pawnRank >= 0 && pawnRank <= 7) {
    const pawnCode = sign * P_PAWN;
    if (f > 0 && cells[(pawnRank << 3) | (f - 1)] === pawnCode) return true;
    if (f < 7 && cells[(pawnRank << 3) | (f + 1)] === pawnCode) return true;
  }

  // Cavaliers
  const knightCode = sign * P_KNIGHT;
  for (const [df, dr] of KNIGHT_DELTAS) {
    const nf = f + df;
    const nr = r + dr;
    if (nf >= 0 && nf <= 7 && nr >= 0 && nr <= 7 && cells[(nr << 3) | nf] === knightCode) return true;
  }

  // Roi adverse
  const kingCode = sign * P_KING;
  for (const [df, dr] of KING_DELTAS) {
    const nf = f + df;
    const nr = r + dr;
    if (nf >= 0 && nf <= 7 && nr >= 0 && nr <= 7 && cells[(nr << 3) | nf] === kingCode) return true;
  }

  // Tours & Dames (orthogonales)
  const rookCode = sign * P_ROOK;
  const queenCode = sign * P_QUEEN;
  for (const [df, dr] of ORTHO_DIRS) {
    let nf = f + df;
    let nr = r + dr;
    while (nf >= 0 && nf <= 7 && nr >= 0 && nr <= 7) {
      const c = cells[(nr << 3) | nf]!;
      if (c !== 0) {
        if (c === rookCode || c === queenCode) return true;
        break;
      }
      nf += df;
      nr += dr;
    }
  }

  // Fous & Dames (diagonales)
  const bishopCode = sign * P_BISHOP;
  for (const [df, dr] of DIAG_DIRS) {
    let nf = f + df;
    let nr = r + dr;
    while (nf >= 0 && nf <= 7 && nr >= 0 && nr <= 7) {
      const c = cells[(nr << 3) | nf]!;
      if (c !== 0) {
        if (c === bishopCode || c === queenCode) return true;
        break;
      }
      nf += df;
      nr += dr;
    }
  }

  return false;
}

/** Vrai si le camp `defender` (actuellement en échec) dispose d'au moins un coup légal. */
function hasAnyLegalEscape(cells: Int8Array, defender: Color, kingSq: number, epSq: number): boolean {
  const sign = defender === 0 ? 1 : -1;
  const attacker: Color = defender === 0 ? 1 : 0;

  const tryMove = (from: number, to: number, nextKingSq: number, epCapSq = -1): boolean => {
    const savedFrom = cells[from]!;
    const savedTo = cells[to]!;
    const savedEp = epCapSq >= 0 ? cells[epCapSq]! : 0;
    cells[from] = 0;
    cells[to] = savedFrom;
    if (epCapSq >= 0) cells[epCapSq] = 0;

    const safe = !isSquareAttacked(cells, nextKingSq, attacker);

    cells[from] = savedFrom;
    cells[to] = savedTo;
    if (epCapSq >= 0) cells[epCapSq] = savedEp;
    return safe;
  };

  for (let sq = 0; sq < 64; sq++) {
    const c = cells[sq]!;
    if (c * sign <= 0) continue;
    const absKind = Math.abs(c);
    const f = sq & 7;
    const r = sq >> 3;

    if (absKind === P_KING) {
      for (const [df, dr] of KING_DELTAS) {
        const nf = f + df;
        const nr = r + dr;
        if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
        const to = (nr << 3) | nf;
        if (cells[to]! * sign > 0) continue;
        if (tryMove(sq, to, to)) return true;
      }
    } else if (absKind === P_KNIGHT) {
      for (const [df, dr] of KNIGHT_DELTAS) {
        const nf = f + df;
        const nr = r + dr;
        if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
        const to = (nr << 3) | nf;
        if (cells[to]! * sign > 0) continue;
        if (tryMove(sq, to, kingSq)) return true;
      }
    } else if (absKind === P_PAWN) {
      const dir = defender === 0 ? 1 : -1;
      const startRank = defender === 0 ? 1 : 6;
      const nr = r + dir;
      if (nr >= 0 && nr <= 7) {
        // Avance simple
        const fwd1 = (nr << 3) | f;
        if (cells[fwd1] === 0) {
          if (tryMove(sq, fwd1, kingSq)) return true;
          // Avance double
          if (r === startRank) {
            const fwd2 = ((r + 2 * dir) << 3) | f;
            if (cells[fwd2] === 0 && tryMove(sq, fwd2, kingSq)) return true;
          }
        }
        // Captures diagonales & prise en passant
        for (const df of [-1, 1] as const) {
          const nf = f + df;
          if (nf < 0 || nf > 7) continue;
          const to = (nr << 3) | nf;
          if (cells[to]! * sign < 0) {
            if (tryMove(sq, to, kingSq)) return true;
          } else if (to === epSq && cells[to] === 0) {
            const epCapSq = (r << 3) | nf;
            if (cells[epCapSq] === -sign * P_PAWN && tryMove(sq, to, kingSq, epCapSq)) return true;
          }
        }
      }
    } else {
      const dirs = absKind === P_ROOK
        ? ORTHO_DIRS
        : absKind === P_BISHOP
          ? DIAG_DIRS
          : [...ORTHO_DIRS, ...DIAG_DIRS];
      for (const [df, dr] of dirs) {
        let nf = f + df;
        let nr = r + dr;
        while (nf >= 0 && nf <= 7 && nr >= 0 && nr <= 7) {
          const to = (nr << 3) | nf;
          const target = cells[to]!;
          if (target * sign > 0) break;
          if (tryMove(sq, to, kingSq)) return true;
          if (target !== 0) break;
          nf += df;
          nr += dr;
        }
      }
    }
  }

  return false;
}

export interface ScidMateCheck {
  isMate: boolean;
  winner?: 'w' | 'b';
  plyCount: number;
}

/** Décode la ligne principale d'un buffer .sg4/.sg5 et détermine si elle finit par un échec et mat. */
export function detectScidCheckmate(buf: Buffer): ScidMateCheck {
  let pos = 0;
  const len = buf.length;

  // 1. Sauter les extra tags
  while (pos < len) {
    const tagLen = buf[pos++]!;
    if (tagLen === 0) break;
    if (tagLen === 255) {
      pos += 3;
      continue;
    }
    if (tagLen <= 240) {
      if (pos + tagLen > len) return { isMate: false, plyCount: 0 };
      pos += tagLen;
    }
    if (pos >= len) return { isMate: false, plyCount: 0 };
    const valLen = buf[pos++]!;
    if (pos + valLen > len) return { isMate: false, plyCount: 0 };
    pos += valLen;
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

  const board = startFen ? makeBoardFromFen(startFen) : makeStandardBoard();
  let plyCount = 0;
  let corrupted = false;

  // 3. Décodage de la ligne principale uniquement (RAV sautées en O(1))
  while (pos < len) {
    const byte = buf[pos++]!;
    const pieceNum = (byte >> 4) & 0x0f;
    const val = byte & 0x0f;

    if (pieceNum === 0 && val >= ENCODE_NAG) {
      if (val === ENCODE_NAG) {
        if (pos < len) pos++;
        continue;
      }
      if (val === ENCODE_COMMENT) continue;
      if (val === ENCODE_START_MARKER) {
        // Sauter la variante imbriquée : un 2e octet de dame diagonale vaut 64..127 (nibble haut 4..7),
        // jamais 0x0b..0x0f ; seul ENCODE_NAG (0x0b) consomme un octet suivant arbitraire.
        let depth = 1;
        while (pos < len && depth > 0) {
          const b = buf[pos++]!;
          if (b === ENCODE_NAG) {
            if (pos < len) pos++;
          } else if (b === ENCODE_START_MARKER) {
            depth++;
          } else if (b === ENCODE_END_MARKER) {
            depth--;
          } else if (b === ENCODE_END_GAME) {
            depth = 0;
            pos = len;
            break;
          }
        }
        continue;
      }
      if (val === ENCODE_END_MARKER) continue;
      if (val === ENCODE_END_GAME) break;
    }

    // Coup nul
    if (pieceNum === 0 && val === 0) {
      board.side = board.side === 0 ? 1 : 0;
      board.epSq = -1;
      plyCount++;
      continue;
    }

    const sp = board.pieces[board.side];
    const from = sp.squares[pieceNum]!;
    const kind = sp.kinds[pieceNum];
    if (from < 0 || !kind) {
      corrupted = true;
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
        if (pos >= len) { corrupted = true; break; }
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

    if (to < 0 || to > 63) {
      corrupted = true;
      break;
    }

    applyMove(board, pieceNum, from, to, promo, castle);
    plyCount++;
  }

  if (corrupted || plyCount === 0) {
    return { isMate: false, plyCount };
  }

  const defender = board.side;
  const attacker: Color = defender === 0 ? 1 : 0;
  const kingSq = board.pieces[defender].squares[0]!;
  if (kingSq < 0) return { isMate: false, plyCount };

  const cells = buildCells(board);
  if (!isSquareAttacked(cells, kingSq, attacker)) {
    return { isMate: false, plyCount };
  }
  if (hasAnyLegalEscape(cells, defender, kingSq, board.epSq)) {
    return { isMate: false, plyCount };
  }
  return {
    isMate: true,
    winner: attacker === 0 ? 'w' : 'b',
    plyCount,
  };
}
