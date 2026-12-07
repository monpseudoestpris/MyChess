import { describe, expect, it } from 'vitest';
import type { LoadedGame } from '@rcg/shared';
import {
  buildGameTree,
  getEndOfLineNodeId,
  getNextNodeId,
  getPrevNodeId,
  treeToGameState,
  treeToPgn,
} from '../src/domain/gameTree';

const SAMPLE_PGN_GAME: LoadedGame = {
  index: 0,
  summary: {
    index: 0,
    white: 'Carlsen, Magnus',
    black: 'Firouzja, Alireza',
    whiteElo: 2830,
    blackElo: 2759,
    event: 'Wijk aan Zee',
    site: 'NED',
    date: '2024.01.20',
    year: 2024,
    round: '7',
    result: '1-0',
    eco: 'C65',
  },
  headers: {
    Event: 'Wijk aan Zee',
    White: 'Carlsen, Magnus',
    Black: 'Firouzja, Alireza',
    Result: '1-0',
  },
  rootComment: 'Partie modèle',
  moves: [
    { san: 'e4', nags: [1] },
    { san: 'e5' },
    {
      san: 'Nf3',
      variations: [[{ san: 'f4', comment: 'Gambit du Roi' }, { san: 'exf4' }]],
    },
    { san: 'Nc6' },
  ],
  result: '1-0',
};

describe('gameTree', () => {
  it('builds a full SAN/UCI/FEN tree with RAV branching and supports navigation', () => {
    const tree = buildGameTree(SAMPLE_PGN_GAME);
    expect(tree.mainline).toHaveLength(4);
    expect(tree.nodes.root?.comment).toBe('Partie modèle');

    const n1 = tree.mainline[0]!;
    const n2 = tree.mainline[1]!;
    const n3 = tree.mainline[2]!;
    const n4 = tree.mainline[3]!;

    expect(tree.nodes[n1]).toMatchObject({ san: 'e4', uci: 'e2e4', nags: [1] });
    expect(tree.nodes[n2]?.children).toHaveLength(2); // Nf3 + f4 RAV
    const ravStartId = tree.nodes[n2]!.children[1]!;
    expect(tree.nodes[ravStartId]).toMatchObject({ san: 'f4', uci: 'f2f4', comment: 'Gambit du Roi' });

    expect(getNextNodeId(tree, 'root')).toBe(n1);
    expect(getPrevNodeId(tree, ravStartId)).toBe(n2);
    expect(getEndOfLineNodeId(tree, 'root')).toBe(n4);

    const gs = treeToGameState(tree, ravStartId);
    expect(gs.moves.map((m) => m.san)).toEqual(['e4', 'e5', 'f4']);

    const pgn = treeToPgn(tree);
    expect(pgn).toContain('[White "Carlsen, Magnus"]');
    expect(pgn).toContain('1. e4 $1 e5 2. Nf3 (2. f4 {Gambit du Roi} exf4) 2... Nc6 1-0');
  });

  it('builds a tree from UCI moves (SCID format) and custom start FEN', () => {
    const scidGame: LoadedGame = {
      index: 4,
      summary: {
        index: 4, white: 'A', black: 'B', event: 'E', site: 'S', date: '2024.01.01', round: '1', result: '*',
      },
      headers: { White: 'A', Black: 'B', Result: '*' },
      startFen: '8/4P3/8/8/4k3/8/8/4K3 w - - 0 1',
      moves: [{ uci: 'e7e8q' }, { uci: 'e4d4' }],
      result: '*',
    };
    const tree = buildGameTree(scidGame);
    expect(tree.mainline).toHaveLength(2);
    expect(tree.nodes[tree.mainline[0]!]?.san).toBe('e8=Q+');
    expect(tree.nodes[tree.mainline[0]!]?.inCheck).toBe(true);
    expect(tree.nodes[tree.mainline[1]!]?.san).toBe('Kd4');
  });
});
