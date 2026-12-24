import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  MAX_STUDY_PLIES,
  computeOpeningStudyFingerprint,
  openingBranchKey,
  type OpeningStudySaveInput,
} from '@rcg/shared';
import { OpeningStudyStore } from '../src/storage/openingStudyStore';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
const AFTER_E4_E5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';

const tmpDirs: string[] = [];

function makeTempStore(withBuiltins = false): { store: OpeningStudyStore; filePath: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sq-opening-study-'));
  tmpDirs.push(dir);
  const filePath = path.join(dir, 'opening-studies.json');
  return { store: withBuiltins ? new OpeningStudyStore(filePath) : new OpeningStudyStore(filePath, null), filePath };
}

function sampleStudy(overrides: Partial<OpeningStudySaveInput> = {}): OpeningStudySaveInput {
  return {
    title: 'Partie Italienne',
    eco: 'C50',
    side: 'w',
    lineUci: ['e2e4', 'e7e5'],
    lineSan: ['e4', 'e5'],
    summary: {
      overview: 'Ouverture classique visant le contrôle central et un développement rapide.',
      pawnStructure: 'Centre symétrique e4/e5.',
      whitePlan: 'Développer Cf3 et Fc4 pour cibler f7.',
      blackPlan: 'Contester le centre avec Cc6 et Fc5 ou Cf6.',
    },
    moves: [
      {
        ply: 1,
        san: 'e4',
        uci: 'e2e4',
        fenAfter: AFTER_E4,
        evalText: '+0.30',
        idea: 'Prend le centre et libère la diagonale du Fou f1.',
        plan: 'Développer rapidement les pièces légères.',
        threatsOrTraps: 'Aucune menace tactique immédiate.',
      },
      {
        ply: 2,
        san: 'e5',
        uci: 'e7e5',
        fenAfter: AFTER_E4_E5,
        evalText: '+0.25',
        idea: 'Revendique une part égale du centre.',
        plan: 'Préparer Cc6 et le développement du flanc roi.',
        threatsOrTraps: 'Empêche d4 gratuit.',
      },
    ],
    hasAiCommentary: true,
    model: 'gemini-3.8-flash',
    ...overrides,
  };
}

afterEach(() => {
  for (const dir of tmpDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('OpeningStudyStore', () => {
  it('persists studies atomically and reloads from disk', () => {
    const { store, filePath } = makeTempStore();
    const saved = store.upsertStudy(sampleStudy());
    expect(saved.id).toBeTruthy();
    expect(saved.fingerprint).toBe(computeOpeningStudyFingerprint(['e2e4', 'e7e5'], 'w'));
    expect(fs.existsSync(filePath)).toBe(true);
    expect(fs.existsSync(`${filePath}.tmp`)).toBe(false);

    const reloaded = new OpeningStudyStore(filePath, null);
    const list = reloaded.list();
    expect(list).toHaveLength(1);
    expect(list[0]?.title).toBe('Partie Italienne');
    expect(reloaded.getById(saved.id)?.moves).toHaveLength(2);
  });

  it('deduplicates by (lineUci, side) and preserves branches when requested', () => {
    const { store } = makeTempStore();
    const created = store.upsertStudy(sampleStudy());
    store.upsertBranch(created.id, {
      ply: 1,
      uci: 'c7c5',
      san: 'c5',
      fenBefore: AFTER_E4,
      fenAfter: 'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
      verdict: 'solid',
      evalText: '+0.28',
      idea: 'Défense Sicilienne asymétrique.',
      refutationOrPlan: 'Les Blancs préparent Cf3 puis d4.',
      bestReplySan: 'Cf3',
    });

    const regenerated = store.upsertStudy(
      sampleStudy({
        title: 'Partie Italienne (MAJ)',
        preserveBranches: true,
      }),
    );
    expect(regenerated.id).toBe(created.id);
    expect(regenerated.title).toBe('Partie Italienne (MAJ)');
    expect(Object.entries(regenerated.branches).map(([k]) => k)).toEqual([openingBranchKey(1, 'c7c5')]);
    expect(store.list()).toHaveLength(1);
  });

  it('deletes studies cleanly', () => {
    const { store } = makeTempStore();
    const created = store.upsertStudy(sampleStudy());
    expect(store.deleteStudy(created.id)).toEqual({ deleted: true });
    expect(store.getById(created.id)).toBeNull();
    expect(store.deleteStudy(created.id)).toEqual({ deleted: false });
  });

  it('loads the 26 extended built-in opening studies and falls back by side or ECO prefix', () => {
    const { store } = makeTempStore(true);
    const list = store.list();
    expect(list.length).toBeGreaterThanOrEqual(26);
    expect(list.every((i) => i.builtin === true && i.plyCount >= 9)).toBe(true);

    const italianAsWhite = store.findByFingerprint(
      computeOpeningStudyFingerprint(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4'], 'w'),
    );
    expect(italianAsWhite).not.toBeNull();
    expect(italianAsWhite?.eco).toBe('C50');
    expect(italianAsWhite?.moves.length).toBeGreaterThanOrEqual(10);
    expect(italianAsWhite?.moves.every((m) => m.idea.length > 0 && m.plan.length > 0 && m.threatsOrTraps.length > 0)).toBe(true);
    expect(italianAsWhite?.moves[4]?.topReplies?.length).toBeGreaterThan(0);

    const englishFromRoot = store.findByFingerprint(
      computeOpeningStudyFingerprint(['c2c4'], 'w'),
    );
    expect(englishFromRoot?.eco).toBe('A10');
    expect(englishFromRoot?.moves.length).toBe(10);
  });

  it('rejects invalid UCI, invalid FEN, and over-limit plies', () => {
    const { store } = makeTempStore();
    expect(() => store.upsertStudy(sampleStudy({ lineUci: ['invalid', 'e7e5'] }))).toThrow();
    expect(() =>
      store.upsertStudy(
        sampleStudy({
          moves: [
            { ...sampleStudy().moves[0]!, fenAfter: 'not-a-fen' },
            sampleStudy().moves[1]!,
          ],
        }),
      ),
    ).toThrow();

    const tooManyUci = Array.from({ length: MAX_STUDY_PLIES + 1 }, () => 'e2e4');
    const tooManySan = Array.from({ length: MAX_STUDY_PLIES + 1 }, () => 'e4');
    expect(() => store.upsertStudy(sampleStudy({ lineUci: tooManyUci, lineSan: tooManySan }))).toThrow();

    const created = store.upsertStudy(sampleStudy());
    expect(() =>
      store.upsertBranch(created.id, {
        ply: 99,
        uci: 'c7c5',
        san: 'c5',
        fenBefore: START_FEN,
        fenAfter: AFTER_E4,
        verdict: 'solid',
        evalText: '+0.20',
        idea: 'x',
        refutationOrPlan: 'y',
      }),
    ).toThrow();
  });
});
