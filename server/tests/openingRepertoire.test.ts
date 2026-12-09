import { describe, expect, it } from 'vitest';
import { OFFICIAL_SPECS } from '../src/personalities/officialRegistry';
import {
  isDedicatedBookPath,
  listAllRepertoireEntries,
  maxRepertoirePliesForElo,
  pickRepertoireMove,
  resolveOpeningEntry,
  selectMatchRepertoirePlan,
  TEMPERAMENT_SECONDARY_OPENINGS,
} from '../src/personalities/openingRepertoire';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const UCI_RE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

describe('openingRepertoire', () => {
  it('couvre 100 % des ouvertures favorites des 133 personnalités officielles', () => {
    const missing: string[] = [];
    for (const spec of OFFICIAL_SPECS) {
      for (const label of spec.favoriteOpenings) {
        if (!resolveOpeningEntry(label)) missing.push(`${spec.id}: ${label}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('ne contient que des coups UCI syntaxiquement valides et non dégénérés', () => {
    for (const [key, entry] of listAllRepertoireEntries()) {
      expect(entry.lines.length, `${key} doit avoir au moins une ligne`).toBeGreaterThan(0);
      for (const line of entry.lines) {
        expect(line.length, `${key} ligne vide`).toBeGreaterThanOrEqual(4);
        for (const uci of line) {
          expect(uci, `${key}: ${uci}`).toMatch(UCI_RE);
          expect(uci.slice(0, 2)).not.toBe(uci.slice(2, 4));
        }
      }
    }
  });

  it('filtre strictement par couleur Blancs vs Noirs', () => {
    const mixed = ['Ouverture Anglaise', 'Défense Nimzo-Indienne'] as const;

    // En Blancs : doit jouer l'Anglaise (1.c4), jamais 1.d4 issu de la Nimzo-Indienne
    const whiteMove = pickRepertoireMove({
      role: 'white',
      fen: START_FEN,
      moves: [],
      favoriteOpenings: mixed,
      elo: 2000,
      rng: () => 0,
    });
    expect(whiteMove?.uci).toBe('c2c4');
    expect(whiteMove?.openingLabel).toBe('Ouverture Anglaise');

    // En Noirs sur 1.d4 : joue la Nimzo-Indienne (1...Cf6)
    const blackVsD4 = pickRepertoireMove({
      role: 'black',
      fen: START_FEN,
      moves: ['d2d4'],
      favoriteOpenings: mixed,
      elo: 2000,
      rng: () => 0,
    });
    expect(blackVsD4?.uci).toBe('g8f6');
    expect(blackVsD4?.openingLabel).toBe('Défense Nimzo-Indienne');

    // En Noirs sur 1.e4 : aucune défense contre 1.e4 dans ce répertoire -> délègue au moteur
    const blackVsE4 = pickRepertoireMove({
      role: 'black',
      fen: START_FEN,
      moves: ['e2e4'],
      favoriteOpenings: mixed,
      elo: 2000,
      rng: () => 0,
    });
    expect(blackVsE4).toBeNull();
  });

  it('refuse de jouer si ce n’est pas le trait du camp ou sur une FEN personnalisée', () => {
    const ops = ['Partie Italienne', 'Défense Sicilienne'] as const;

    // Blancs sur demi-coup impair -> null
    expect(pickRepertoireMove({
      role: 'white',
      fen: START_FEN,
      moves: ['e2e4'],
      favoriteOpenings: ops,
      elo: 1800,
    })).toBeNull();

    // Noirs sur demi-coup pair -> null
    expect(pickRepertoireMove({
      role: 'black',
      fen: START_FEN,
      moves: [],
      favoriteOpenings: ops,
      elo: 1800,
    })).toBeNull();

    // FEN non standard -> null
    expect(pickRepertoireMove({
      role: 'white',
      fen: '8/8/8/4k3/8/8/4P3/4K3 w - - 0 1',
      moves: [],
      favoriteOpenings: ops,
      elo: 1800,
    })).toBeNull();
  });

  it('adapte la profondeur du répertoire au niveau Elo', () => {
    expect(maxRepertoirePliesForElo(950)).toBe(4);
    expect(maxRepertoirePliesForElo(1300)).toBe(6);
    expect(maxRepertoirePliesForElo(1750)).toBe(8);
    expect(maxRepertoirePliesForElo(2100)).toBe(10);
    expect(maxRepertoirePliesForElo(2500)).toBe(12);

    const ops = ['Partie Italienne'] as const;
    // À 950 Elo (plafond 4 plies), au ply 4 (coup 3 des Blancs) on laisse le moteur calculer
    expect(pickRepertoireMove({
      role: 'white',
      fen: START_FEN,
      moves: ['e2e4', 'e7e5', 'g1f3', 'b8c6'],
      favoriteOpenings: ops,
      elo: 950,
    })).toBeNull();

    // À 1800 Elo (plafond 8 plies), au ply 4 les Blancs jouent 3.Fc4
    expect(pickRepertoireMove({
      role: 'white',
      fen: START_FEN,
      moves: ['e2e4', 'e7e5', 'g1f3', 'b8c6'],
      favoriteOpenings: ops,
      elo: 1800,
      rng: () => 0,
    })?.uci).toBe('f1c4');
  });

  it('distingue les vrais livres dédiés des livres génériques ou vides', () => {
    expect(isDedicatedBookPath('players/petrosian.bin')).toBe(true);
    expect(isDedicatedBookPath('books/ph-tal2.bin')).toBe(true);
    expect(isDedicatedBookPath('guide/solid.bin')).toBe(true);
    expect(isDedicatedBookPath('rodent.bin')).toBe(false);
    expect(isDedicatedBookPath('books/rodent.bin')).toBe(false);
    expect(isDedicatedBookPath('books/empty.bin')).toBe(false);
    expect(isDedicatedBookPath('')).toBe(false);
  });

  it('vérifie que chaque pool de tempérament résout des ouvertures valides de la bonne couleur', () => {
    for (const [tag, pools] of Object.entries(TEMPERAMENT_SECONDARY_OPENINGS)) {
      for (const label of pools.w) {
        const entry = resolveOpeningEntry(label);
        expect(entry, `${tag}.w -> ${label}`).toBeDefined();
        expect(entry?.side, `${tag}.w -> ${label} doit être Blancs`).toBe('w');
      }
      for (const label of pools.b) {
        const entry = resolveOpeningEntry(label);
        expect(entry, `${tag}.b -> ${label}`).toBeDefined();
        expect(entry?.side, `${tag}.b -> ${label} doit être Noirs`).toBe('b');
      }
    }
  });

  it('tire un plan de partie varié (favori / style tempérament / libre) avec profondeur variable', () => {
    const seq = (vals: number[]) => {
      let i = 0;
      return () => vals[i++] ?? 0;
    };

    // < 0.65 -> favori
    const fav = selectMatchRepertoirePlan({
      role: 'white',
      favoriteOpenings: ['Gambit du Roi', 'Défense Sicilienne'],
      temperamentTag: 'agressif',
      elo: 2000,
      rng: seq([0.2, 0.5]),
    });
    expect(fav?.source).toBe('favorite');
    expect(fav?.openings).toEqual(['Gambit du Roi', 'Défense Sicilienne']);
    expect(fav?.maxPlies).toBeGreaterThanOrEqual(4);
    expect(fav?.maxPlies).toBeLessThanOrEqual(10);

    // 0.65..0.85 -> ouverture secondaire du tempérament, en excluant la favorite déjà présente
    const sec = selectMatchRepertoirePlan({
      role: 'white',
      favoriteOpenings: ['Gambit du Roi', 'Défense Sicilienne'],
      temperamentTag: 'agressif',
      elo: 2000,
      rng: seq([0.7, 0.0, 0.0]),
    });
    expect(sec?.source).toBe('temperament');
    expect(sec?.temperamentTag).toBe('agressif');
    expect(sec?.openings).toHaveLength(1);
    expect(sec?.openings[0]).not.toBe('Gambit du Roi');
    expect(resolveOpeningEntry(sec?.openings[0] as string)?.side).toBe('w');

    // >= 0.85 -> libre (null)
    const free = selectMatchRepertoirePlan({
      role: 'black',
      favoriteOpenings: ['Gambit du Roi', 'Défense Sicilienne'],
      temperamentTag: 'agressif',
      elo: 2000,
      rng: seq([0.9]),
    });
    expect(free).toBeNull();

    // Respect de maxPliesOverride dans pickRepertoireMove
    expect(pickRepertoireMove({
      role: 'white',
      fen: START_FEN,
      moves: ['e2e4', 'e7e5'],
      favoriteOpenings: ['Partie Italienne'],
      elo: 2400,
      maxPliesOverride: 2,
    })).toBeNull();

    // strictFavorite force à 100 % les ouvertures caricaturées (même si rng >= 0.95)
    const strictPlan = selectMatchRepertoirePlan({
      role: 'white',
      favoriteOpenings: ['Promenade Royale (2.Re2)', 'Contre-Promenade Royale (2...Re7)'],
      temperamentTag: 'romantique',
      elo: 1260,
      strictFavorite: true,
      maxPliesOverride: 12,
      rng: () => 0.99,
    });
    expect(strictPlan).toEqual({
      source: 'favorite',
      openings: ['Promenade Royale (2.Re2)', 'Contre-Promenade Royale (2...Re7)'],
      maxPlies: 12,
    });
  });
});
