import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { fromPgn, gotoPly } from '../src/domain/chessGame';
import { buildOpeningIndex, detectOpening, getPositionContinuations, searchOpenings, type OpeningTuple } from '../src/domain/openings';

const ecoPath = path.resolve(__dirname, '../public/openings/eco.json');
const tuples = JSON.parse(fs.readFileSync(ecoPath, 'utf8')) as OpeningTuple[];
const index = buildOpeningIndex(tuples);

describe('lichess-org/chess-openings (ECO)', () => {
  it('charge un index complet couvrant les volumes A à E', () => {
    expect(index.list.length).toBeGreaterThan(3000);
    const volumes = new Set(index.list.map((o) => o.eco[0]));
    expect(volumes).toEqual(new Set(['A', 'B', 'C', 'D', 'E']));
  });

  it('détecte les ouvertures classiques et suit la navigation dans l\'historique', () => {
    const g = fromPgn('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 Na5 10. Bc2 c5 11. d4 Qc7 12. a4')!;
    const deep = detectOpening(index, g);
    expect(deep?.eco).toMatch(/^C9/);
    expect(deep?.name).toMatch(/Ruy Lopez/i);

    const ply5 = detectOpening(index, gotoPly(g, 5));
    expect(ply5?.eco).toBe('C60');
    expect(ply5?.name).toBe('Ruy Lopez');

    expect(detectOpening(index, gotoPly(g, 0))).toBeNull();
  });

  it('reconnaît les transpositions par clé FEN normalisée', () => {
    const a = fromPgn('1. d4 Nf6 2. c4 e6 3. Nc3 Bb4')!;
    const b = fromPgn('1. c4 e6 2. d4 Nf6 3. Nc3 Bb4')!;
    const oa = detectOpening(index, a);
    const ob = detectOpening(index, b);
    expect(oa).not.toBeNull();
    expect(oa?.name).toMatch(/Nimzo-Indian/i);
    expect(ob).toEqual(oa);
  });

  it('recherche par code ECO, nom ou coups PGN', () => {
    const najdorf = searchOpenings(index, 'B90 Najdorf', 10);
    expect(najdorf.length).toBeGreaterThan(0);
    expect(najdorf[0]?.eco).toBe('B90');
    expect(najdorf[0]?.name).toMatch(/Najdorf/i);

    const byMoves = searchOpenings(index, '1. e4 c5 2. Nf3 d6', 10);
    expect(byMoves.some((o) => o.name.includes('Sicilian'))).toBe(true);
  });

  it('liste les continuations et variantes triées par richesse depuis n\'importe quelle position', () => {
    const startConts = getPositionContinuations(index, [], 10);
    expect(startConts.length).toBeGreaterThanOrEqual(4);
    expect(startConts.slice(0, 4).map((c) => c.san)).toEqual(expect.arrayContaining(['e4', 'd4']));
    expect(startConts[0]!.openingCount).toBeGreaterThanOrEqual(startConts[1]!.openingCount);

    const ruyConts = getPositionContinuations(index, ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5'], 10);
    expect(ruyConts.some((c) => c.san === 'a6')).toBe(true);
    expect(ruyConts.some((c) => c.san === 'Nf6')).toBe(true);
  });
});
