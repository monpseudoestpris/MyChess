import { describe, expect, it } from 'vitest';
import { buildGameReviewReport, type PlyEval } from '@rcg/shared';
import { fenAt, fromPgn, newGame, playUci, pvToSan } from '../src/domain/chessGame';
import { buildPgnFilename, buildPgnHeaders, formatAnnotatedPgn } from '../src/domain/pgnExport';

const play = (...ucis: string[]) => ucis.reduce((g, u) => playUci(g, u) as ReturnType<typeof newGame>, newGame());

describe('pgnExport', () => {
  it('génère des en-têtes PGN complets et un nom de fichier sûr', () => {
    const headers = buildPgnHeaders({
      event: 'Partie Amicale',
      white: 'Joueur',
      black: 'Bobby Fischer',
      whiteElo: 1450,
      blackElo: 2785,
      result: '0-1',
      reason: 'checkmate',
      eco: 'B90',
      opening: 'Sicilian Defense: Najdorf',
      baseMin: 5,
      incSec: 3,
      date: '2026.12.07',
    });

    expect(headers.Event).toBe('Partie Amicale');
    expect(headers.Site).toBe('SquareOne');
    expect(headers.WhiteElo).toBe('1450');
    expect(headers.BlackElo).toBe('2785');
    expect(headers.TimeControl).toBe('300+3');
    expect(headers.ECO).toBe('B90');
    expect(headers.Termination).toContain('échec et mat');

    const fname = buildPgnFilename({
      date: '2026.12.07',
      white: 'Éléonore',
      black: 'Mikhaïl Tal',
      result: '1-0',
    });
    expect(fname).toBe('2026-12-07_Eleonore-vs-Mikhail-Tal_1-0.pgn');
  });

  it('exporte un PGN brut puis un PGN annoté Stockfish re-parsable', () => {
    const g = play('e2e4', 'f7f6', 'd2d4', 'g7g5', 'd1h5');
    const raw = formatAnnotatedPgn(g, {
      white: 'Joueur',
      black: 'Adversaire',
      result: '1-0',
      date: '2026.12.07',
    });
    expect(raw).toContain('[White "Joueur"]');
    expect(raw).toContain('1. e4 f6');
    expect(fromPgn(raw)?.moves.map((m) => m.uci)).toEqual(['e2e4', 'f7f6', 'd2d4', 'g7g5', 'd1h5']);

    const plies: PlyEval[] = [
      { ply: 0, turn: 'w', bestMove: 'e2e4', score: { kind: 'cp', value: 25 }, lines: [{ rank: 1, score: { kind: 'cp', value: 25 }, pv: ['e2e4'] }] },
      { ply: 1, turn: 'b', bestMove: 'e7e5', score: { kind: 'cp', value: -25 }, lines: [{ rank: 1, score: { kind: 'cp', value: -25 }, pv: ['e7e5'] }] },
      { ply: 2, turn: 'w', bestMove: 'd2d4', score: { kind: 'cp', value: 180 }, lines: [{ rank: 1, score: { kind: 'cp', value: 180 }, pv: ['d2d4'] }] },
      { ply: 3, turn: 'b', bestMove: 'd7d5', score: { kind: 'cp', value: -160 }, lines: [{ rank: 1, score: { kind: 'cp', value: -160 }, pv: ['d7d5'] }] },
      { ply: 4, turn: 'w', bestMove: 'd1h5', score: { kind: 'mate', value: 1 }, lines: [{ rank: 1, score: { kind: 'mate', value: 1 }, pv: ['d1h5'] }] },
      { ply: 5, turn: 'b', score: { kind: 'mate', value: 0 }, lines: [] },
    ];
    const report = buildGameReviewReport({
      engineName: 'Stockfish 16',
      preset: 'balanced',
      startTurn: 'w',
      sourceMoves: g.moves.map((m, i) => ({ uci: m.uci, san: m.san, fenBefore: fenAt(g, i) })),
      plies,
      resolveSan: (fen, uci) => pvToSan(fen, [uci], 1)[0],
    });

    const annotated = formatAnnotatedPgn(g, {
      white: 'Joueur',
      black: 'Adversaire',
      result: '1-0',
      date: '2026.12.07',
    }, report);

    expect(annotated).toContain('[%eval +0.25]');
    expect(annotated).toContain('[%eval #1]');
    expect(annotated).toContain('$');
    expect(annotated).toContain('(1... e5)');
    // Vérifie que chess.js sait relire la ligne principale du PGN annoté
    expect(fromPgn(annotated)?.moves.map((m) => m.uci)).toEqual(['e2e4', 'f7f6', 'd2d4', 'g7g5', 'd1h5']);
  });
});
