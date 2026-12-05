import { describe, expect, it } from 'vitest';
import { parsePersonality, personalityToMap } from '@rcg/shared';
import { RODENT4_SPECS, RODENT5_SPECS, generateOpponent, makeRng, slugify } from '../src/domain/randomPersonality';
import { ARCHETYPES, supports, type ArchetypeId } from '../src/domain/randomArchetypes';

const both = [{ id: 'iv', dialect: 'rodent4' as const }, { id: 'v', dialect: 'rodent5' as const }, { id: 'x', dialect: 'generic-uci' as const }];
const only = (d: 'rodent4' | 'rodent5') => [{ id: d, dialect: d }];
const mapOf = (seed: number, d: 'rodent4' | 'rodent5', a: ArchetypeId | 'any' = 'any') =>
  personalityToMap(parsePersonality(generateOpponent(seed, only(d), a)!.text));

describe('randomPersonality', () => {
  it('est déterministe pour une graine et varie entre graines', () => {
    expect(generateOpponent(42, both)).toEqual(generateOpponent(42, both));
    const names = new Set(Array.from({ length: 40 }, (_, i) => generateOpponent(i + 1, both)?.name));
    expect(names.size).toBeGreaterThan(25);
  });
  it('ignore les moteurs non Rodent et renvoie null sans moteur éligible', () => {
    expect(generateOpponent(1, [{ id: 'x', dialect: 'generic-uci' }])).toBeNull();
    for (let i = 0; i < 30; i++) expect(['iv', 'v']).toContain(generateOpponent(i, both)?.engineId);
  });
  it('couvre les deux moteurs avec leurs vrais paramètres', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const o = generateOpponent(i, both)!;
      seen.add(o.dialect);
      const m = personalityToMap(parsePersonality(o.text));
      if (o.dialect === 'rodent4') {
        expect(m.get('OwnAttack')).toBe(String(o.style.aggressivity));
        expect(m.has('hceWeight')).toBe(false);
      } else {
        expect(Number(m.get('hceWeight')) + Number(m.get('nnueWeight'))).toBe(100);
        expect(m.get('OppSafety')).toBe(String(o.style.aggressivity));
        expect(m.get('OwnSafety')).toBe(String(o.style.solidity));
      }
    }
    expect(seen.size).toBe(2);
  });
  it('reste dans les plages réelles observées sur les personnalités fournies', () => {
    for (let i = 0; i < 300; i++) {
      for (const [d, specs] of [['rodent4', RODENT4_SPECS], ['rodent5', RODENT5_SPECS]] as const) {
        const m = mapOf(i * 7919 + 3, d, 'equilibre');
        for (const [name, min, , , max] of specs) {
          const v = Number(m.get(name));
          expect(Number.isFinite(v), `${d} ${name} absent`).toBe(true);
          expect(v, `${d} ${name}`).toBeGreaterThanOrEqual(min);
          expect(v, `${d} ${name}`).toBeLessThanOrEqual(max);
        }
      }
    }
  });
  it('conserve un matériel cohérent (Pion < Cavalier/Fou < Tour < Dame)', () => {
    for (let i = 0; i < 500; i++) {
      const m = mapOf(i * 104729 + 1, 'rodent4');
      for (const ph of ['Mg', 'Eg']) {
        const g = (p: string) => Number(m.get(`${p}Value${ph}`));
        expect(g('Pawn')).toBeLessThan(Math.min(g('Knight'), g('Bishop')));
        expect(Math.max(g('Knight'), g('Bishop'))).toBeLessThan(g('Rook'));
        expect(g('Rook')).toBeLessThan(g('Queen'));
      }
    }
  });
  it('archetypes : plages imposees respectees, valeurs sures et materiel coherent pour chacun', () => {
    for (const a of ARCHETYPES) {
      for (const d of ['rodent4', 'rodent5'] as const) {
        if (!supports(a, d)) continue;
        for (let i = 0; i < 120; i++) {
          const o = generateOpponent(i * 31 + 5, only(d), a.id)!;
          expect(o.archetype.id).toBe(a.id);
          const m = personalityToMap(parsePersonality(o.text));
          for (const [name, [lo, hi]] of Object.entries(a[d] ?? {})) {
            expect(Number(m.get(name)), `${a.id} ${d} ${name}`).toBeGreaterThanOrEqual(lo);
            expect(Number(m.get(name)), `${a.id} ${d} ${name}`).toBeLessThanOrEqual(hi);
          }
          for (const [name, v] of m) {
            expect(Number.isFinite(Number(v)), `${a.id} ${name}`).toBe(true);
            if (/Value(Mg|Eg)$/.test(name)) continue; // valeurs de pièces : échelle en centipions, contrôlées plus bas
            expect(Number(v), `${a.id} ${name}`).toBeLessThanOrEqual(500);
            expect(Number(v), `${a.id} ${name}`).toBeGreaterThanOrEqual(-256);
          }
          if (d === 'rodent4') {
            for (const ph of ['Mg', 'Eg']) {
              const g = (p: string) => Number(m.get(`${p}Value${ph}`));
              expect(g('Pawn'), `${a.id} pion<mineures`).toBeLessThan(Math.min(g('Knight'), g('Bishop')));
              expect(Math.max(g('Knight'), g('Bishop')), `${a.id} mineures<tour`).toBeLessThan(g('Rook'));
              expect(g('Rook'), `${a.id} tour<dame`).toBeLessThan(g('Queen'));
            }
          } else {
            expect(Number(m.get('hceWeight')) + Number(m.get('nnueWeight'))).toBe(100);
            expect(Number(m.get('hceWeight'))).toBeGreaterThanOrEqual(40);
          }
        }
      }
    }
  });
  it('archetypes : les signatures de style sont bien tranchees', () => {
    const avg = (a: ArchetypeId, d: 'rodent4' | 'rodent5', p: string) =>
      Array.from({ length: 80 }, (_, i) => Number(mapOf(i + 1, d, a).get(p))).reduce((x, y) => x + y, 0) / 80;
    expect(avg('defensif', 'rodent4', 'OppAttack')).toBeGreaterThan(avg('defensif', 'rodent4', 'OwnAttack') * 3);
    expect(avg('agressif', 'rodent4', 'OwnAttack')).toBeGreaterThan(avg('agressif', 'rodent4', 'OppAttack') * 4);
    expect(avg('pions', 'rodent4', 'KeepPawn')).toBeGreaterThan(15);
    expect(avg('echangeur', 'rodent4', 'KeepQueen')).toBeLessThan(-20);
    expect(avg('materialiste', 'rodent4', 'Material')).toBeGreaterThan(125);
    expect(avg('visseur', 'rodent4', 'Space')).toBeGreaterThan(110);
    expect(avg('pions', 'rodent5', 'OwnPawns')).toBeGreaterThan(260);
    expect(avg('agressif', 'rodent5', 'OppSafety')).toBeGreaterThan(avg('defensif', 'rodent5', 'OppSafety') * 2);
  });
  it('archetypes : le style Simplificateur exige Rodent IV, le nom reprend le theme', () => {
    expect(generateOpponent(1, only('rodent5'), 'echangeur')).toBeNull();
    expect(generateOpponent(1, [{ id: 'v', dialect: 'rodent5' }, { id: 'iv', dialect: 'rodent4' }], 'echangeur')?.engineId).toBe('iv');
    const o = generateOpponent(7, only('rodent4'), 'defensif')!;
    const defensive = ARCHETYPES.find((x) => x.id === 'defensif')!.epithets;
    expect(defensive.some((e) => o.name.endsWith(e))).toBe(true);
    const kinds = new Set(Array.from({ length: 200 }, (_, i) => generateOpponent(i + 1, both)!.archetype.id));
    expect(kinds.size).toBeGreaterThanOrEqual(6);
  });
  it('varie réellement beaucoup de paramètres (dont garder les pions et les valeurs de pièces)', () => {
    const distinct = (name: string, d: 'rodent4' | 'rodent5') => new Set(Array.from({ length: 200 }, (_, i) => mapOf(i + 1, d).get(name))).size;
    for (const p of ['KeepPawn', 'KeepQueen', 'QueenValueMg', 'KnightValueMg', 'DoubledPawnMg', 'Material', 'OwnAttack', 'Space']) {
      expect(distinct(p, 'rodent4'), p).toBeGreaterThan(4);
    }
    for (const p of ['likesClosed', 'OwnPawns', 'forwardness', 'hceWeight', 'OwnSafety']) {
      expect(distinct(p, 'rodent5'), p).toBeGreaterThan(4);
    }
  });
  it('produit des valeurs numériques et un nom de fichier valide', () => {
    for (let i = 0; i < 100; i++) {
      const o = generateOpponent(i * 7919, both)!;
      expect(o.slug).toMatch(/^[a-z0-9-]{1,40}$/);
      for (const l of parsePersonality(o.text).lines) if (l.kind === 'option') expect(Number.isFinite(Number(l.value))).toBe(true);
    }
  });
  it('slugify retire accents et symboles', () => {
    expect(slugify("Tancrède l'Intrépide")).toBe('tancrede-l-intrepide');
    expect(slugify('!!!')).toBe('perso');
    expect(makeRng(1)()).toBe(makeRng(1)());
  });
  it('tire un opening book au hasard et écrit les options UCI adaptées au dialecte', () => {
    const books = [
      { fileName: 'sicilian.bin', path: '/books/sicilian.bin', label: 'sicilian' },
      { fileName: 'french.bin', path: '/books/french.bin', label: 'french' },
      { fileName: 'gambit.bin', path: '/books/gambit.bin', label: 'gambit' },
    ];
    // Déterministe pour une graine donnée
    expect(generateOpponent(42, both, 'any', books)).toEqual(generateOpponent(42, both, 'any', books));

    // Rodent IV : GuideBookFile + MainBookFile
    const r4 = generateOpponent(7, only('rodent4'), 'any', books)!;
    expect(r4.book).toBeDefined();
    expect(books).toContainEqual(r4.book);
    const m4 = personalityToMap(parsePersonality(r4.text));
    expect(m4.get('GuideBookFile')).toBe(r4.book!.path);
    expect(m4.get('MainBookFile')).toBe(r4.book!.path);
    expect(m4.has('MainBook')).toBe(false);

    // Rodent V : GuideBook + MainBook
    const r5 = generateOpponent(7, only('rodent5'), 'any', books)!;
    expect(r5.book).toBeDefined();
    expect(books).toContainEqual(r5.book);
    const m5 = personalityToMap(parsePersonality(r5.text));
    expect(m5.get('GuideBook')).toBe(r5.book!.path);
    expect(m5.get('MainBook')).toBe(r5.book!.path);
    expect(m5.has('MainBookFile')).toBe(false);

    // Couvre plusieurs livres sur plusieurs graines
    const picked = new Set(Array.from({ length: 40 }, (_, i) => generateOpponent(i + 1, both, 'any', books)?.book?.fileName));
    expect(picked.size).toBe(books.length);

    // Sans livre, aucune option book n'est ajoutée
    const none = generateOpponent(7, only('rodent4'), 'any', [])!;
    expect(none.book).toBeUndefined();
    expect(personalityToMap(parsePersonality(none.text)).has('MainBookFile')).toBe(false);
  });
});
