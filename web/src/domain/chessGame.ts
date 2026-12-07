import { Chess, type Move } from 'chess.js';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export interface PlayedMove {
  uci: string;
  san: string;
  fen: string; // position après le coup
  from: string;
  to: string;
}

export type GameResult = '1-0' | '0-1' | '1/2-1/2' | '*';
export interface GameStatus {
  result: GameResult;
  reason?: 'checkmate' | 'stalemate' | 'repetition' | 'fifty-moves' | 'insufficient' | 'timeout' | 'resign';
  inCheck: boolean;
}

export interface GameState {
  readonly startFen: string;
  readonly moves: readonly PlayedMove[];
  /** nombre de demi-coups affichés (0..moves.length) */
  readonly ply: number;
}

export const newGame = (startFen = START_FEN): GameState => ({ startFen, moves: [], ply: 0 });

export const fenAt = (g: GameState, ply = g.ply): string =>
  ply === 0 ? g.startFen : (g.moves[ply - 1] as PlayedMove).fen;

export const turnAt = (g: GameState, ply = g.ply): 'w' | 'b' => (fenAt(g, ply).split(' ')[1] === 'b' ? 'b' : 'w');

export const isAtLive = (g: GameState): boolean => g.ply === g.moves.length;

export const uciMoves = (g: GameState): string[] => g.moves.slice(0, g.ply).map((m) => m.uci);

export function legalMoves(g: GameState): Move[] {
  return new Chess(fenAt(g)).moves({ verbose: true });
}

export function legalTargets(g: GameState, from: string): string[] {
  return new Chess(fenAt(g)).moves({ verbose: true, square: from as never }).map((m) => m.to);
}

export function needsPromotion(g: GameState, from: string, to: string): boolean {
  return legalMoves(g).some((m) => m.from === from && m.to === to && m.promotion);
}

/** Joue un coup UCI (e2e4, e7e8q) sur la position affichée. Tronque la suite si on était dans le passé. */
export function playUci(g: GameState, uci: string): GameState | null {
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return null;
  const chess = new Chess(fenAt(g));
  let mv: Move;
  try {
    mv = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), ...(uci[4] ? { promotion: uci[4] } : {}) });
  } catch { return null; }
  const played: PlayedMove = { uci, san: mv.san, fen: chess.fen(), from: mv.from, to: mv.to };
  const moves = [...g.moves.slice(0, g.ply), played];
  return { startFen: g.startFen, moves, ply: moves.length };
}

export const gotoPly = (g: GameState, ply: number): GameState =>
  ({ ...g, ply: Math.max(0, Math.min(g.moves.length, ply)) });

/** Annule le dernier coup (ou la paire de coups si `pair`). */
export function undo(g: GameState, pair = false): GameState {
  const n = Math.max(0, g.moves.length - (pair ? 2 : 1));
  return { startFen: g.startFen, moves: g.moves.slice(0, n), ply: n };
}

export function statusAt(g: GameState, ply = g.ply): GameStatus {
  const chess = new Chess(fenAt(g, ply));
  const inCheck = chess.inCheck();
  if (chess.isCheckmate()) return { result: chess.turn() === 'w' ? '0-1' : '1-0', reason: 'checkmate', inCheck };
  if (chess.isStalemate()) return { result: '1/2-1/2', reason: 'stalemate', inCheck };
  if (chess.isInsufficientMaterial()) return { result: '1/2-1/2', reason: 'insufficient', inCheck };
  if (chess.isThreefoldRepetition() || repetitionCount(g, ply) >= 3) return { result: '1/2-1/2', reason: 'repetition', inCheck };
  if (chess.isDraw()) return { result: '1/2-1/2', reason: 'fifty-moves', inCheck };
  return { result: '*', inCheck };
}

/** Retourne vrai si `side` ne possède plus que son roi seul (impossible de mater au temps). */
export function hasOnlyKing(fen: string, side: 'w' | 'b'): boolean {
  const board = fen.split(' ')[0] ?? '';
  const otherPieces = side === 'w' ? /[QRBNP]/ : /[qrbnp]/;
  const ownKing = side === 'w' ? 'K' : 'k';
  return board.includes(ownKing) && !otherPieces.test(board);
}

/** chess.js ne voit pas l'historique via FEN : on compte les répétitions nous-mêmes. */
function repetitionCount(g: GameState, ply: number): number {
  const key = (f: string) => f.split(' ').slice(0, 4).join(' ');
  const target = key(fenAt(g, ply));
  let n = 0;
  for (let i = 0; i <= ply; i++) if (key(fenAt(g, i)) === target) n++;
  return n;
}

export function toPgn(g: GameState, headers: Record<string, string> = {}): string {
  const chess = new Chess(g.startFen);
  for (const m of g.moves) chess.move({ from: m.from, to: m.to, ...(m.uci[4] ? { promotion: m.uci[4] } : {}) });
  for (const [k, v] of Object.entries(headers)) chess.setHeader(k, v);
  if (g.startFen !== START_FEN) { chess.setHeader('SetUp', '1'); chess.setHeader('FEN', g.startFen); }
  return chess.pgn();
}

export function fromPgn(pgn: string): GameState | null {
  const chess = new Chess();
  try { chess.loadPgn(pgn); } catch { return null; }
  const headerFen = chess.getHeaders()['FEN'];
  const start = headerFen ? headerFen : START_FEN;
  let g = newGame(start);
  for (const m of chess.history({ verbose: true })) {
    const next = playUci(g, m.from + m.to + (m.promotion ?? ''));
    if (!next) return null;
    g = next;
  }
  return g;
}

export function fromFen(fen: string): GameState | null {
  try { new Chess(fen); } catch { return null; }
  return newGame(fen);
}

/** Convertit une variante UCI (pv) en SAN depuis une FEN, en s'arrêtant au premier coup illégal. */
export function pvToSan(fen: string, pv: string[], max = 8): string[] {
  const chess = new Chess(fen);
  const out: string[] = [];
  for (const u of pv.slice(0, max)) {
    try { out.push(chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), ...(u[4] ? { promotion: u[4] } : {}) }).san); }
    catch { break; }
  }
  return out;
}
