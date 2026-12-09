import { describe, expect, it } from 'vitest';
import { newGame, playUci } from '../src/domain/chessGame';
import {
  classifyTheoreticalVerdict,
  countTotalPiecesInFen,
  detectStrictVerdictFlip,
  inferDatabaseEndgameContract,
  rewindGameBeforePly,
} from '../src/domain/endgameDrill';

describe('endgameDrill WDL / Syzygy survival logic (Pack D-T3)', () => {
  it('counts pieces in FEN and classifies WDL tablebase verdicts accurately', () => {
    const lucenaFen = '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1';
    expect(countTotalPiecesInFen(lucenaFen)).toBe(5);

    const winSnap = {
      score: { kind: 'cp' as const, value: 450 },
      turn: 'w' as const,
      wdl: [1000, 0, 0] as const,
      bestMove: 'c1c4',
    };
    expect(classifyTheoreticalVerdict(winSnap, 'w')).toBe('win');
    expect(classifyTheoreticalVerdict(winSnap, 'b')).toBe('loss');

    // Cursed win / 50-move draw where cp looks positive (+190) but Syzygy WDL says [0, 1000, 0] !
    const cursedDrawSnap = {
      score: { kind: 'cp' as const, value: 190 },
      turn: 'b' as const,
      wdl: [0, 1000, 0] as const,
    };
    expect(classifyTheoreticalVerdict(cursedDrawSnap, 'w')).toBe('draw');

    const flip = detectStrictVerdictFlip(
      winSnap,
      cursedDrawSnap,
      'w',
      'win',
      'Rc2?',
      1,
      lucenaFen,
    );
    expect(flip).not.toBeNull();
    expect(flip?.bestSan).toBe('Rc4');
    expect(flip?.reason).toContain('Gain vers Nulle');
  });

  it('infers conversion vs survival contracts and rewinds cleanly before faulty ply', () => {
    const blackWinSnap = {
      score: { kind: 'cp' as const, value: -500 },
      turn: 'w' as const,
      wdl: [0, 0, 1000] as const,
    };
    const contract = inferDatabaseEndgameContract('w', blackWinSnap);
    expect(contract.playerColor).toBe('b');
    expect(contract.goal).toBe('win');

    const drawSnap = {
      score: { kind: 'cp' as const, value: 0 },
      turn: 'b' as const,
      wdl: [0, 1000, 0] as const,
    };
    const drawContract = inferDatabaseEndgameContract('b', drawSnap);
    expect(drawContract.playerColor).toBe('b');
    expect(drawContract.goal).toBe('draw');

    let g = newGame('1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1');
    g = playUci(g, 'c1c2')!;
    g = playUci(g, 'a2c2')!;
    expect(g.ply).toBe(2);
    const rewound = rewindGameBeforePly(g, 1);
    expect(rewound.ply).toBe(0);
    expect(rewound.moves).toHaveLength(0);
  });
});
