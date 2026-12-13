import { describe, expect, it } from 'vitest';
import { DEFAULT_AI_LOCATION, DEFAULT_AI_MODEL, DEFAULT_AI_VOICE } from '@rcg/shared';
import {
  DEFAULT_AI_STATUS,
  loadAutoSpeakPref,
  loadCoachPersonaPref,
  saveAutoSpeakPref,
  saveCoachPersonaPref,
} from '../src/state/useAiCoach';
import { buildEnrichedAiPositionContext } from '../src/domain/aiPositionContext';

describe('useAiCoach defaults & localStorage helpers', () => {
  it('defaults to unavailable and offline-safe status with serious male voice', () => {
    expect(DEFAULT_AI_STATUS.configured).toBe(false);
    expect(DEFAULT_AI_STATUS.available).toBe(false);
    expect(DEFAULT_AI_STATUS.model).toBe(DEFAULT_AI_MODEL);
    expect(DEFAULT_AI_STATUS.location).toBe(DEFAULT_AI_LOCATION);
    expect(DEFAULT_AI_STATUS.voiceEnabled).toBe(true);
    expect(DEFAULT_AI_STATUS.voiceName).toBe(DEFAULT_AI_VOICE);
    expect(DEFAULT_AI_STATUS.hasApiKey).toBe(false);
  });

  it('handles missing window/localStorage gracefully without throwing', () => {
    expect(loadAutoSpeakPref()).toBe(false);
    expect(loadCoachPersonaPref()).toBeNull();
    expect(() => saveAutoSpeakPref(false)).not.toThrow();
    expect(() => saveCoachPersonaPref('gm-r4-tal')).not.toThrow();
    expect(() => saveCoachPersonaPref(null)).not.toThrow();
  });

  it('enriches on-demand AI context with full game moves, Stockfish MultiPV lines and evaluations', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    const ctx = buildEnrichedAiPositionContext({
      fen,
      sideToMove: 'b',
      playedSan: 'e4',
      gameMovesSan: ['e4'],
      currentEval: {
        ply: 1,
        turn: 'b',
        depth: 14,
        score: { kind: 'cp', value: -35 },
        bestMove: 'c7c5',
        lines: [
          { rank: 1, depth: 14, score: { kind: 'cp', value: -35 }, pv: ['c7c5', 'g1f3'] },
          { rank: 2, depth: 14, score: { kind: 'cp', value: -42 }, pv: ['e7e5', 'g1f3'] },
        ],
      },
    });

    expect(ctx.evalAfterText).toBe('+0.35');
    expect(ctx.bestSan).toBe('c5');
    expect(ctx.gameMovesSan).toEqual(['e4']);
    expect(ctx.alternatives).toHaveLength(2);
    expect(ctx.alternatives?.[0]?.pvSan).toEqual(['c5', 'Nf3']);
  });
});
