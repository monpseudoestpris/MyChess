import { describe, expect, it } from 'vitest';
import {
  fenAt, fromFen, fromPgn, gotoPly, legalTargets, needsPromotion, newGame, playUci, pvToSan, statusAt, toPgn, undo,
} from '../src/domain/chessGame';
import { formatClock, initClock, pause, press, remaining, start } from '../src/domain/clockController';

const play = (...ucis: string[]) => ucis.reduce((g, u) => playUci(g, u) as ReturnType<typeof newGame>, newGame());

describe('chessGame', () => {
  it('joue, navigue et annule', () => {
    let g = play('e2e4', 'e7e5', 'g1f3');
    expect(g.moves.map((m) => m.san)).toEqual(['e4', 'e5', 'Nf3']);
    g = gotoPly(g, 1);
    expect(fenAt(g)).toContain('4P3');
    expect(undo(play('e2e4', 'e7e5'), true).moves).toHaveLength(0);
  });
  it('tronque la suite si on joue depuis le passé', () => {
    const g = playUci(gotoPly(play('e2e4', 'e7e5'), 1), 'c7c5');
    expect(g?.moves.map((m) => m.uci)).toEqual(['e2e4', 'c7c5']);
  });
  it('refuse un coup illégal', () => {
    expect(playUci(newGame(), 'e2e5')).toBeNull();
    expect(playUci(newGame(), 'zz')).toBeNull();
  });
  it('détecte mat du berger', () => {
    const g = play('e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7');
    expect(statusAt(g)).toMatchObject({ result: '1-0', reason: 'checkmate' });
  });
  it('détecte répétition triple', () => {
    const g = play('g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8');
    expect(statusAt(g)).toMatchObject({ result: '1/2-1/2', reason: 'repetition' });
  });
  it('promotion et cibles légales', () => {
    const g = fromFen('8/P7/8/8/8/8/8/k6K w - - 0 1')!;
    expect(needsPromotion(g, 'a7', 'a8')).toBe(true);
    expect(legalTargets(newGame(), 'e2').sort()).toEqual(['e3', 'e4']);
  });
  it('round-trip PGN et FEN', () => {
    const g = play('e2e4', 'e7e5', 'g1f3');
    const back = fromPgn(toPgn(g));
    expect(back?.moves.map((m) => m.uci)).toEqual(['e2e4', 'e7e5', 'g1f3']);
    expect(fromFen('garbage')).toBeNull();
  });
  it('pvToSan', () => {
    expect(pvToSan(fenAt(newGame()), ['e2e4', 'e7e5', 'zzzz'])).toEqual(['e4', 'e5']);
  });
});

describe('clockController', () => {
  const cfg = { baseMs: 60_000, incrementMs: 2000 };
  it('décompte, incrément et pause', () => {
    let s = start(initClock(cfg), 'w', 1000);
    expect(remaining(s, 'w', 6000)).toBe(55_000);
    s = press(s, 'w', cfg, 6000);
    expect(s.w).toBe(57_000);
    expect(s.running).toBe('b');
    s = pause(s, 11_000);
    expect(s.b).toBe(55_000);
    expect(s.running).toBeNull();
  });
  it('formate', () => {
    expect(formatClock(65_000)).toBe('1:05');
    expect(formatClock(4_200)).toBe('0:04.2');
  });
});
