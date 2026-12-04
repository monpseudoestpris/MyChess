import { describe, expect, it } from 'vitest';
import { parsePersonality, personalityToMap } from '@rcg/shared';
import { generateOpponent, makeRng, slugify } from '../src/domain/randomPersonality';

const both = [{ id: 'iv', dialect: 'rodent4' as const }, { id: 'v', dialect: 'rodent5' as const }, { id: 'x', dialect: 'generic-uci' as const }];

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
  it('produit des valeurs numériques sûres et un nom de fichier valide', () => {
    for (let i = 0; i < 100; i++) {
      const o = generateOpponent(i * 7919, both)!;
      expect(o.slug).toMatch(/^[a-z0-9-]{1,40}$/);
      for (const l of parsePersonality(o.text).lines) {
        if (l.kind === 'option') {
          expect(Number.isFinite(Number(l.value))).toBe(true);
          expect(Math.abs(Number(l.value))).toBeLessThanOrEqual(450);
        }
      }
    }
  });
  it('slugify retire accents et symboles', () => {
    expect(slugify("Tancrède l'Intrépide")).toBe('tancrede-l-intrepide');
    expect(slugify('!!!')).toBe('perso');
    expect(makeRng(1)()).toBe(makeRng(1)());
  });
});
