import type { GameReviewReport, PieceColor, ReviewedMove, UciScore } from '@rcg/shared';
import { scoreForPlayer } from '@rcg/shared';
import { START_FEN, fenAt, pvToSan, toPgn, type GameResult, type GameState, type GameStatus } from './chessGame';

export interface PgnMetadata {
  event?: string;
  site?: string;
  date?: string;
  white?: string;
  black?: string;
  whiteElo?: number;
  blackElo?: number;
  result?: GameResult;
  reason?: GameStatus['reason'];
  eco?: string;
  opening?: string;
  baseMin?: number;
  incSec?: number;
}

const TERMINATION_LABELS: Record<NonNullable<GameStatus['reason']>, string> = {
  checkmate: 'Normal (échec et mat)',
  stalemate: 'Normal (pat)',
  repetition: 'Normal (triple répétition)',
  'fifty-moves': 'Normal (règle des 50 coups)',
  insufficient: 'Normal (matériel insuffisant)',
  timeout: 'Temps écoulé',
  resign: 'Abandon',
};

const NAG_CODES: Record<Exclude<ReviewedMove['nag'], ''>, string> = {
  '!': '$1',
  '?!': '$6',
  '?': '$2',
  '??': '$4',
};

function todayPgnDate(): string {
  return new Date().toISOString().slice(0, 10).replace(/-/g, '.');
}

function escapeTagValue(value: string): string {
  return value.replace(/[\r\n\0]+/g, ' ').replace(/\\/g, '\\\\').replace(/"/g, '\\"').trim();
}

export function buildPgnHeaders(meta: PgnMetadata = {}): Record<string, string> {
  const headers: Record<string, string> = {
    Event: meta.event?.trim() || 'Partie SquareOne',
    Site: meta.site?.trim() || 'SquareOne',
    Date: meta.date?.trim() || todayPgnDate(),
    Round: '-',
    White: meta.white?.trim() || 'Blancs',
    Black: meta.black?.trim() || 'Noirs',
    Result: meta.result ?? '*',
  };
  if (meta.whiteElo !== undefined && Number.isFinite(meta.whiteElo)) {
    headers.WhiteElo = String(Math.round(meta.whiteElo));
  }
  if (meta.blackElo !== undefined && Number.isFinite(meta.blackElo)) {
    headers.BlackElo = String(Math.round(meta.blackElo));
  }
  if (meta.eco?.trim()) headers.ECO = meta.eco.trim();
  if (meta.opening?.trim()) headers.Opening = meta.opening.trim();
  if (meta.baseMin !== undefined) {
    if (meta.baseMin > 0) {
      const inc = Math.max(0, Math.round(meta.incSec ?? 0));
      headers.TimeControl = `${Math.round(meta.baseMin * 60)}+${inc}`;
    } else {
      headers.TimeControl = '-';
    }
  }
  if (meta.reason) {
    headers.Termination = TERMINATION_LABELS[meta.reason];
  }
  return headers;
}

function parseFenStartState(fen: string): { turn: PieceColor; moveNumber: number } {
  const parts = fen.trim().split(/\s+/);
  const turn: PieceColor = parts[1] === 'b' ? 'b' : 'w';
  const rawMoveNum = Number.parseInt(parts[5] ?? '1', 10);
  return {
    turn,
    moveNumber: Number.isFinite(rawMoveNum) && rawMoveNum > 0 ? rawMoveNum : 1,
  };
}

function formatEvalComment(score: UciScore, turn: PieceColor): string {
  const oriented = scoreForPlayer(score, turn, 'w');
  if (oriented.kind === 'mate') {
    if (oriented.value === 0) return turn === 'b' ? '[%eval #1]' : '[%eval #-1]';
    return oriented.value > 0 ? `[%eval #${oriented.value}]` : `[%eval #-${Math.abs(oriented.value)}]`;
  }
  const pawns = (oriented.value / 100).toFixed(2);
  return `[%eval ${oriented.value > 0 ? '+' : ''}${pawns}]`;
}

function formatSanSequence(sans: readonly string[], startNumber: number, startTurn: PieceColor): string {
  const tokens: string[] = [];
  let moveNum = startNumber;
  let turn: PieceColor = startTurn;
  for (let i = 0; i < sans.length; i++) {
    const san = sans[i]!;
    if (turn === 'w') {
      tokens.push(`${moveNum}. ${san}`);
      turn = 'b';
    } else {
      if (i === 0) tokens.push(`${moveNum}... ${san}`);
      else tokens.push(san);
      turn = 'w';
      moveNum++;
    }
  }
  return tokens.join(' ');
}

function renderHeaderBlock(headers: Record<string, string>, startFen: string): string[] {
  const merged: Record<string, string> = { ...headers };
  if (startFen !== START_FEN) {
    merged.SetUp = '1';
    merged.FEN = startFen;
  }
  return Object.entries(merged).map(([k, v]) => `[${k} "${escapeTagValue(v)}"]`);
}

/**
 * Formate une partie en PGN complet (brut si `report` est absent, ou annoté avec
 * NAGs `$1`/`$6`/`$2`/`$4`, évaluations `[%eval ...]` et variantes Stockfish).
 */
export function formatAnnotatedPgn(
  game: GameState,
  meta: PgnMetadata = {},
  report?: GameReviewReport | null,
): string {
  const headers = buildPgnHeaders(meta);
  if (!report) {
    return toPgn(game, headers);
  }

  const headerLines = renderHeaderBlock(headers, game.startFen);
  const byPly = new Map<number, ReviewedMove>();
  for (const m of report.moves) byPly.set(m.ply, m);

  const { turn: startTurn, moveNumber: startNum } = parseFenStartState(game.startFen);
  let turn: PieceColor = startTurn;
  let moveNum = startNum;
  let needBlackEllipsis = startTurn === 'b';
  const tokens: string[] = [];

  for (let i = 0; i < game.moves.length; i++) {
    const ply = i + 1;
    const mv = game.moves[i]!;
    const fenBefore = fenAt(game, i);
    const rev = byPly.get(ply);

    if (turn === 'w') {
      tokens.push(`${moveNum}. ${mv.san}`);
      needBlackEllipsis = false;
    } else {
      if (i === 0 || needBlackEllipsis) {
        tokens.push(`${moveNum}... ${mv.san}`);
        needBlackEllipsis = false;
      } else {
        tokens.push(mv.san);
      }
    }

    if (rev) {
      if (rev.nag) tokens.push(NAG_CODES[rev.nag]);

      const comments: string[] = [];
      if (rev.evalAfter) {
        comments.push(formatEvalComment(rev.evalAfter, rev.evalAfterTurn));
      }
      if (comments.length > 0) {
        tokens.push(`{ ${comments.join(' ')} }`);
        if (turn === 'w') needBlackEllipsis = true;
      }

      const isError =
        rev.classification === 'inaccuracy' ||
        rev.classification === 'mistake' ||
        rev.classification === 'blunder';
      if (isError && rev.bestPvUci && rev.bestPvUci.length > 0) {
        const bestSans = pvToSan(fenBefore, rev.bestPvUci, 4);
        if (bestSans.length > 0) {
          tokens.push(`(${formatSanSequence(bestSans, moveNum, turn)})`);
          if (turn === 'w') needBlackEllipsis = true;
        }
      }
    }

    if (turn === 'w') {
      turn = 'b';
    } else {
      turn = 'w';
      moveNum++;
    }
  }

  const result = headers.Result || '*';
  tokens.push(result);

  const body = tokens.join(' ').trim();
  return `${headerLines.join('\n')}\n\n${body}\n`;
}

function slugPart(raw: string, fallback: string): string {
  const normalized = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized.slice(0, 32) || fallback;
}

export function buildPgnFilename(meta: PgnMetadata = {}): string {
  const datePart = (meta.date?.trim() || todayPgnDate()).replace(/\./g, '-');
  const whitePart = slugPart(meta.white ?? '', 'Blancs');
  const blackPart = slugPart(meta.black ?? '', 'Noirs');
  const res = meta.result === '1-0' ? '1-0' : meta.result === '0-1' ? '0-1' : meta.result === '1/2-1/2' ? 'nulle' : 'partie';
  return `${datePart}_${whitePart}-vs-${blackPart}_${res}.pgn`;
}

export function downloadPgnFile(pgn: string, filename: string): void {
  const safeName = filename.endsWith('.pgn') ? filename : `${filename}.pgn`;
  const blob = new Blob([pgn], { type: 'application/x-chess-pgn;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  a.style.display = 'none';
  document.body.appendChild(a);
  try {
    a.click();
  } finally {
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
