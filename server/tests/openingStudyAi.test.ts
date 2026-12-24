import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { AiConfigStore } from '../src/ai/aiConfigStore';
import { AiCoachService } from '../src/ai/aiCoachService';
import { AiRequestAbortedError, AiServiceError, type VertexGenerateRequest, type VertexTextGenerator } from '../src/ai/vertexClient';

const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
const AFTER_E4_E5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
const AFTER_E4_C5 = 'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';

const tmpDirs: string[] = [];

function makeConfigStore(enabled = true, configured = true): AiConfigStore {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sq-ai-opening-'));
  tmpDirs.push(dir);
  const store = new AiConfigStore(
    path.join(dir, 'ai.json'),
    configured ? { GOOGLE_CLOUD_PROJECT: 'demo-proj' } : {},
    () => null,
  );
  store.update({ enabled });
  return store;
}

afterEach(() => {
  for (const d of tmpDirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

const SAMPLE_STUDY_REQ = {
  title: 'Partie Italienne',
  eco: 'C50',
  side: 'w' as const,
  lineUci: ['e2e4', 'e7e5'],
  lineSan: ['e4', 'e5'],
  plies: [
    {
      ply: 1,
      san: 'e4',
      uci: 'e2e4',
      fenAfter: AFTER_E4,
      evalText: '+0.30',
      topReplies: [{ san: 'e5', evalText: '+0.25' }],
    },
    {
      ply: 2,
      san: 'e5',
      uci: 'e7e5',
      fenAfter: AFTER_E4_E5,
      evalText: '+0.25',
      topReplies: [{ san: 'Cf3', evalText: '+0.30' }],
    },
  ],
};

const SAMPLE_BRANCH_REQ = {
  title: 'Partie Italienne',
  eco: 'C50',
  side: 'w' as const,
  lineSanBefore: ['e4'],
  ply: 1,
  branchSan: 'c5',
  branchUci: 'c7c5',
  expectedSan: 'e5',
  fenBefore: AFTER_E4,
  fenAfter: AFTER_E4_C5,
  evalBeforeText: '+0.30',
  evalAfterText: '+0.28',
  cpDelta: -2,
  bestReplySan: 'Cf3',
  pvSan: ['Cf3', 'd6', 'd4'],
};

describe('AiCoachService opening study & branch', () => {
  it('anchors prompt on stockfish_facts and parses markdown-fenced JSON for opening-study', async () => {
    let capturedReq: VertexGenerateRequest | null = null;
    const mockClient: VertexTextGenerator = {
      async generate(_cfg, req) {
        capturedReq = req;
        return {
          model: 'gemini-3.8-flash',
          latencyMs: 320,
          text: [
            '```json',
            JSON.stringify({
              summary: {
                overview: 'Jeu ouvert classique.',
                pawnStructure: 'Symétrique e4/e5.',
                whitePlan: 'Attaquer f7 rapidement.',
                blackPlan: 'Développer Cc6 et contester d4.',
              },
              moves: [
                { ply: 1, idea: 'Prend le centre.', plan: 'Sortir Cf3 et Fc4.', threatsOrTraps: 'Aucune.' },
                { ply: 2, idea: 'Répond au centre.', plan: 'Tenir e5.', threatsOrTraps: 'Empêche d4 libre.' },
              ],
            }),
            '```',
          ].join('\n'),
        };
      },
    };

    const service = new AiCoachService(makeConfigStore(true, true), mockClient);
    const res = await service.generateOpeningStudy(SAMPLE_STUDY_REQ);

    expect(capturedReq).not.toBeNull();
    expect(capturedReq!.contents[0]?.text).toContain('<stockfish_facts>');
    expect(capturedReq!.contents[0]?.text).toContain('Eval: +0.30');
    expect(res.summary.overview).toBe('Jeu ouvert classique.');
    expect(res.moves).toHaveLength(2);
    expect(res.moves[0]?.idea).toBe('Prend le centre.');
    expect(res.moves[1]?.san).toBe('e5');
  });

  it('parses opening-branch JSON and returns verdict + Stockfish reply', async () => {
    const mockClient: VertexTextGenerator = {
      async generate() {
        return {
          model: 'gemini-3.8-flash',
          latencyMs: 180,
          text: JSON.stringify({
            verdict: 'transposition',
            idea: 'Bascule dans la Défense Sicilienne pour combattre d4.',
            refutationOrPlan: 'Répondre par Cf3 puis d4 pour ouvrir le centre.',
          }),
        };
      },
    };

    const service = new AiCoachService(makeConfigStore(true, true), mockClient);
    const res = await service.generateOpeningBranch(SAMPLE_BRANCH_REQ);
    expect(res.verdict).toBe('transposition');
    expect(res.bestReplySan).toBe('Cf3');
    expect(res.idea).toContain('Sicilienne');
  });

  it('returns AiServiceError(invalid) when model returns non-JSON', async () => {
    const mockClient: VertexTextGenerator = {
      async generate() {
        return { model: 'gemini-3.8-flash', latencyMs: 100, text: 'Voici une explication sans JSON.' };
      },
    };
    const service = new AiCoachService(makeConfigStore(true, true), mockClient);
    await expect(service.generateOpeningStudy(SAMPLE_STUDY_REQ)).rejects.toMatchObject({
      code: 'invalid',
      httpStatus: 502,
    });
  });

  it('propagates AiRequestAbortedError without setting lastErrorCode', async () => {
    const store = makeConfigStore(true, true);
    const mockClient: VertexTextGenerator = {
      async generate() {
        throw new AiRequestAbortedError();
      },
    };
    const service = new AiCoachService(store, mockClient);
    await expect(service.generateOpeningStudy(SAMPLE_STUDY_REQ)).rejects.toBeInstanceOf(AiRequestAbortedError);
    expect(store.getStatus().lastErrorCode).toBeNull();
  });

  it('rejects with 503 when AI is disabled or unconfigured', async () => {
    const mockClient: VertexTextGenerator = {
      async generate() {
        throw new Error('should not be called');
      },
    };
    const disabledService = new AiCoachService(makeConfigStore(false, true), mockClient);
    await expect(disabledService.generateOpeningBranch(SAMPLE_BRANCH_REQ)).rejects.toBeInstanceOf(AiServiceError);

    const unconfiguredService = new AiCoachService(makeConfigStore(true, false), mockClient);
    await expect(unconfiguredService.generateOpeningStudy(SAMPLE_STUDY_REQ)).rejects.toMatchObject({
      code: 'unconfigured',
      httpStatus: 503,
    });
  });
});
