import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { RODENT_CATALOG } from '../src/personalities/rodentCatalog';
import {
  OFFICIAL_PERSONALITIES,
  OFFICIAL_SPECS,
  listOfficialByDialect,
  renderOfficialPersonalityFile,
} from '../src/personalities/officialRegistry';

const DATA = path.resolve(__dirname, '../../data/personalities');
const PUBLIC_DIR = path.resolve(__dirname, '../../web/public');

describe('rodentCatalog & 133 personnalités officielles (Cercle + Grands Maîtres + Célébrités + Fantasy)', () => {
  it('chaque réglage (spin/check) a une description et ses effets bas/haut', () => {
    for (const it of RODENT_CATALOG.filter((c) => c.type !== 'string')) {
      expect(it.description.trim(), it.name).not.toBe('');
      expect(it.effect?.low.trim(), it.name).toBeTruthy();
      expect(it.effect?.high.trim(), it.name).toBeTruthy();
    }
  });

  it('pas de doublon nom × dialecte dans le catalogue', () => {
    const keys = RODENT_CATALOG.flatMap((c) => c.dialects.map((d) => `${d}:${c.name}`));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('186 personnalités officielles uniques (93 R4 + 76 R5 + 17 Lc0) dont 20 Débutants, 26 Grands Maîtres, 32 Célébrités, 12 Fantasy, 16 Extrêmes, 17 Réseaux Lc0 et 63 Le Cercle', () => {
    expect(OFFICIAL_PERSONALITIES).toHaveLength(186);
    expect(new Set(OFFICIAL_PERSONALITIES.map((p) => p.id)).size).toBe(186);
    expect(new Set(OFFICIAL_PERSONALITIES.map((p) => p.name)).size).toBe(186);
    expect(new Set(OFFICIAL_PERSONALITIES.map((p) => p.fileName)).size).toBe(186);

    const beginners = OFFICIAL_PERSONALITIES.filter((p) => p.collection === 'beginner');
    expect(beginners).toHaveLength(20);
    for (const b of beginners) {
      expect(b.elo, b.id).toBeLessThan(800);
      expect(b.elo, b.id).toBeGreaterThanOrEqual(250);
      expect(b.league, b.id).toBe('debutant');
      expect(b.searchLimit, b.id).toBeDefined();
    }

    const gms = OFFICIAL_PERSONALITIES.filter((p) => p.collection === 'grandmaster');
    expect(gms).toHaveLength(26);

    const celebs = OFFICIAL_PERSONALITIES.filter((p) => p.collection === 'celebrity');
    expect(celebs).toHaveLength(32);

    const fantasy = OFFICIAL_PERSONALITIES.filter((p) => p.collection === 'fantasy');
    expect(fantasy).toHaveLength(12);

    const extremes = OFFICIAL_PERSONALITIES.filter((p) => p.collection === 'extreme');
    expect(extremes).toHaveLength(16);

    const maia = OFFICIAL_PERSONALITIES.filter((p) => p.collection === 'maia');
    expect(maia).toHaveLength(17);

    const r4 = listOfficialByDialect('rodent4');
    const r5 = listOfficialByDialect('rodent5');
    const lc0 = listOfficialByDialect('lc0');
    expect(r4).toHaveLength(93);
    expect(r5).toHaveLength(76);
    expect(lc0).toHaveLength(17);

    const cercleR4 = new Map<string, number>();
    for (const p of r4.filter((m) => !m.collection || m.collection === 'cercle')) {
      cercleR4.set(p.league, (cercleR4.get(p.league) ?? 0) + 1);
    }
    expect(cercleR4.get('cafe')).toBe(6);
    expect(cercleR4.get('club')).toBe(7);
    expect(cercleR4.get('tournoi')).toBe(6);
    expect(cercleR4.get('maitre')).toBe(6);
    expect(cercleR4.get('elite')).toBe(6);

    const cercleR5 = new Map<string, number>();
    for (const p of r5.filter((m) => !m.collection || m.collection === 'cercle')) {
      cercleR5.set(p.league, (cercleR5.get(p.league) ?? 0) + 1);
    }
    expect(cercleR5.get('cafe')).toBe(6);
    expect(cercleR5.get('club')).toBe(6);
    expect(cercleR5.get('tournoi')).toBe(6);
    expect(cercleR5.get('maitre')).toBe(6);
    expect(cercleR5.get('elite')).toBe(8);
  });

  it.each(['rodent4', 'rodent5'] as const)('fichiers & spécifications %s : portraits, options connues, Elo verrouillé et plages valides', (dialect) => {
    const dir = path.join(DATA, dialect);
    const expected = OFFICIAL_SPECS.filter((s) => s.dialect === dialect);
    for (const spec of expected) {
      const portraitAbs = path.join(PUBLIC_DIR, spec.portraitUrl.replace(/^\//, ''));
      expect(fs.existsSync(portraitAbs), spec.portraitUrl).toBe(true);
      expect(fs.statSync(portraitAbs).size, spec.portraitUrl).toBeGreaterThan(4096);

      const content = spec.collection === 'grandmaster'
        ? renderOfficialPersonalityFile(spec)
        : (() => {
            const filePath = path.join(dir, spec.fileName);
            expect(fs.existsSync(filePath), spec.fileName).toBe(true);
            return fs.readFileSync(filePath, 'utf8');
          })();

      const found = new Map<string, string>();
      for (const m of content.matchAll(/setoption name (.+?) value (\S+)/g)) {
        const name = m[1]!;
        const value = m[2]!;
        found.set(name, value);
        const item = RODENT_CATALOG.find((c) => c.name === name && c.dialects.includes(dialect));
        expect(item, `${spec.fileName}: ${name}`).toBeDefined();
        if (item?.type === 'spin') {
          const v = Number(value);
          expect(v >= (item.min ?? -Infinity) && v <= (item.max ?? Infinity), `${spec.fileName}: ${name}=${value}`).toBe(true);
        }
        if (item?.type === 'check') expect(['true', 'false'], `${spec.fileName}: ${name}`).toContain(value);
      }
      if (spec.unboundedStrength) {
        expect(found.get('UCI_LimitStrength'), spec.fileName).toBe('false');
      } else {
        expect(found.get('UCI_LimitStrength'), spec.fileName).toBe('true');
        expect(found.get('UCI_Elo'), spec.fileName).toBe(String(Math.max(800, spec.elo)));
      }
      if (dialect === 'rodent5') {
        expect(Number(found.get('hceWeight')), `${spec.fileName}: hceWeight`).toBeGreaterThan(0);
      }
    }
  });
});
