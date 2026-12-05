import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildOpeningIndex, getPositionContinuations, searchOpenings, type OpeningTuple } from '../src/domain/openings';
import {
  applyTrainerOpponentMove,
  createOpeningSession,
  defaultOpeningProgress,
  filterTrainerOpenings,
  getTrainerArrows,
  getTrainerHintSquare,
  isOpeningMastered,
  openingId,
  pickRandomOpening,
  recordOpeningResult,
  requestTrainerHint,
  revealOpeningLine,
  submitTrainerMove,
} from '../src/domain/openingTrainer';

const ecoPath = path.resolve(__dirname, '../public/openings/eco.json');
const index = buildOpeningIndex(JSON.parse(fs.readFileSync(ecoPath, 'utf8')) as OpeningTuple[]);
const ruyLopez = searchOpenings(index, 'C60 Ruy Lopez', 5).find((o) => o.name === 'Ruy Lopez')!;

describe('openingTrainer', () => {
  it('joue une ligne complète côté Blancs avec réponses adverses automatiques', () => {
    let s = createOpeningSession(ruyLopez, 'w', 'test')!;
    expect(s.status).toBe('playing');
    expect(s.lineUci).toEqual(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5']);

    // Mauvais coup refusé
    s = submitTrainerMove(s, 'd2d4');
    expect(s.status).toBe('wrong');
    expect(s.mistakes).toBe(1);
    expect(s.lastWrongSan).toBe('d4');

    // Indice niveau 1 puis niveau 2
    s = requestTrainerHint(s);
    expect(getTrainerHintSquare(s)).toBe('e2');
    expect(getTrainerArrows(s)).toEqual([]);
    s = requestTrainerHint(s);
    expect(getTrainerArrows(s)).toEqual([{ from: 'e2', to: 'e4', rank: 0, label: 'e4' }]);

    // Bon coup 1. e4 -> tour adverse (replying)
    s = submitTrainerMove(s, 'e2e4');
    expect(s.status).toBe('replying');
    s = applyTrainerOpponentMove(s);
    expect(s.status).toBe('playing');
    expect(s.moveIndex).toBe(2);

    // 2. Nf3 -> 2... Nc6 -> 3. Bb5 -> completed
    s = submitTrainerMove(s, 'g1f3');
    expect(s.status).toBe('replying');
    s = applyTrainerOpponentMove(s);
    s = submitTrainerMove(s, 'f1b5');
    expect(s.status).toBe('completed');
    expect(s.moveIndex).toBe(5);
  });

  it('démarre en replying côté Noirs et affiche la flèche directement en mode Guidé', () => {
    let s = createOpeningSession(ruyLopez, 'b', 'guided')!;
    expect(s.status).toBe('replying');
    s = applyTrainerOpponentMove(s);
    expect(s.status).toBe('playing');
    expect(getTrainerArrows(s)).toEqual([{ from: 'e7', to: 'e5', rank: 0, label: 'e5' }]);
    s = submitTrainerMove(s, 'e7e5');
    expect(s.status).toBe('replying');
  });

  it('permet de jouer les deux camps et de révéler la ligne', () => {
    let s = createOpeningSession(ruyLopez, 'both', 'test')!;
    s = submitTrainerMove(s, 'e2e4');
    expect(s.status).toBe('playing');
    s = revealOpeningLine(s);
    expect(s.status).toBe('revealed');
    expect(s.game.moves.length).toBe(5);
    expect(s.usedHint).toBe(true);
  });

  it('suit la progression, filtre par statut/volume et choisit des lignes substantielles au hasard', () => {
    let prog = defaultOpeningProgress();
    prog = recordOpeningResult(prog, ruyLopez, false, 100);
    expect(isOpeningMastered(prog.records[openingId(ruyLopez)])).toBe(false);
    expect(filterTrainerOpenings(index, { query: '', volume: 'C', status: 'to-review', progress: prog }).map((o) => o.name)).toContain('Ruy Lopez');

    prog = recordOpeningResult(prog, ruyLopez, true, 200);
    expect(isOpeningMastered(prog.records[openingId(ruyLopez)])).toBe(true);
    expect(prog.streak).toBe(1);
    expect(prog.bestStreak).toBe(1);
    expect(filterTrainerOpenings(index, { query: '', volume: 'C', status: 'mastered', progress: prog }).map((o) => o.name)).toContain('Ruy Lopez');

    const picked = pickRandomOpening(index.list, () => 0.42);
    expect(picked).not.toBeNull();
    expect(picked!.pgn.split(/\s+/).filter((t) => !/^\d+\.$/.test(t)).length).toBeGreaterThanOrEqual(4);
  });

  it('affiche les flèches de variantes en mode Guidé et pivote sur une variante jouée sur le plateau', () => {
    let s = createOpeningSession(ruyLopez, 'w', 'guided')!;
    const startConts = getPositionContinuations(index, [], 6);
    const arrows = getTrainerArrows(s, startConts, true);
    expect(arrows[0]).toEqual({ from: 'e2', to: 'e4', rank: 0, label: 'e4' });
    expect(arrows.length).toBeGreaterThan(1);
    expect(arrows[1]?.rank).toBe(1);
    expect(arrows[1]?.label).toBeTruthy();

    // En mode Guidé, jouer 1. d4 (variante alternative) pivote sans erreur vers une ouverture d4
    s = submitTrainerMove(s, 'd2d4', index);
    expect(s.status).not.toBe('wrong');
    expect(s.mistakes).toBe(0);
    expect(s.game.moves[0]?.san).toBe('d4');

    // Au-delà du livre ECO, le mode Guidé permet de continuer librement aussi loin que souhaité
    let free = createOpeningSession(ruyLopez, 'both', 'guided')!;
    for (const mv of ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5a4', 'h7h5']) {
      free = submitTrainerMove(free, mv, index);
    }
    expect(free.status).toBe('exploring');
    expect(free.game.moves.length).toBe(8);
  });
});
