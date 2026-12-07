import { describe, expect, it } from 'vitest';
import { hasOnlyKing } from '../src/domain/chessGame';
import { describeGameResult } from '../src/domain/gameResultSummary';

describe('hasOnlyKing', () => {
  it('détecte un roi seul pour les Blancs ou les Noirs', () => {
    expect(hasOnlyKing('8/8/8/4k3/8/8/4P3/4K3 w - - 0 1', 'b')).toBe(true);
    expect(hasOnlyKing('8/8/8/4k3/8/8/4P3/4K3 w - - 0 1', 'w')).toBe(false);
    expect(hasOnlyKing('r3b2R/2p3k1/p3p3/3pK3/1p6/1P6/P1P4P/8 w - - 5 33', 'b')).toBe(false);
  });
});

describe('describeGameResult', () => {
  it('retourne null si la partie est en cours', () => {
    expect(describeGameResult({
      status: { result: '*', inCheck: false },
      whiteName: 'Joueur',
      blackName: 'Napoléon Bonaparte',
      humanColor: 'w',
      turnAtEnd: 'w',
      usesClock: true,
    })).toBeNull();
  });

  it('explique clairement une défaite au temps contre un adversaire moteur', () => {
    const summary = describeGameResult({
      status: { result: '0-1', reason: 'timeout', inCheck: false },
      whiteName: 'Joueur',
      blackName: 'Napoléon Bonaparte',
      humanColor: 'w',
      turnAtEnd: 'w',
      usesClock: true,
    });
    expect(summary).not.toBeNull();
    expect(summary?.tone).toBe('loss');
    expect(summary?.headline).toBe('Napoléon Bonaparte gagne');
    expect(summary?.scoreLabel).toBe('0 – 1');
    expect(summary?.reasonTitle).toContain('Temps écoulé');
    expect(summary?.explanation).toContain('0:00');
    expect(summary?.explanation).toContain('sans échec et mat');
    expect(summary?.tip).toContain('Sans pendule');
  });

  it('explique une victoire humaine par échec et mat', () => {
    const summary = describeGameResult({
      status: { result: '1-0', reason: 'checkmate', inCheck: true },
      whiteName: 'Joueur',
      blackName: 'Napoléon Bonaparte',
      humanColor: 'w',
      turnAtEnd: 'b',
      usesClock: false,
    });
    expect(summary?.tone).toBe('win');
    expect(summary?.headline).toBe('Victoire !');
    expect(summary?.subline).toContain('Napoléon Bonaparte');
    expect(summary?.reasonTitle).toBe('Échec et mat');
    expect(summary?.explanation).toContain('roi noir');
  });

  it('explique les nulles (pat, répétition, 50 coups, matériel insuffisant)', () => {
    const stalemate = describeGameResult({
      status: { result: '1/2-1/2', reason: 'stalemate', inCheck: false },
      whiteName: 'Alice',
      blackName: 'Bob',
      humanColor: null,
      turnAtEnd: 'b',
      usesClock: false,
    });
    expect(stalemate?.tone).toBe('draw');
    expect(stalemate?.scoreLabel).toBe('½ – ½');
    expect(stalemate?.reasonTitle).toBe('Pat');
    expect(stalemate?.explanation).toContain('Bob');

    const rep = describeGameResult({
      status: { result: '1/2-1/2', reason: 'repetition', inCheck: false },
      whiteName: 'Alice',
      blackName: 'Bob',
      humanColor: null,
      turnAtEnd: 'w',
      usesClock: false,
    });
    expect(rep?.reasonTitle).toBe('Triple répétition');

    const fifty = describeGameResult({
      status: { result: '1/2-1/2', reason: 'fifty-moves', inCheck: false },
      whiteName: 'Alice',
      blackName: 'Bob',
      humanColor: null,
      turnAtEnd: 'w',
      usesClock: false,
    });
    expect(fifty?.reasonTitle).toBe('Règle des 50 coups');

    const insuff = describeGameResult({
      status: { result: '1/2-1/2', reason: 'insufficient', inCheck: false },
      whiteName: 'Alice',
      blackName: 'Bob',
      humanColor: null,
      turnAtEnd: 'w',
      usesClock: false,
    });
    expect(insuff?.reasonTitle).toBe('Matériel insuffisant');
  });
});
