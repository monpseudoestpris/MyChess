import { describe, expect, it } from 'vitest';
import type { PlyEval } from '@rcg/shared';
import {
  buildCascadingHint,
  computePositionSharpness,
  computeTacticalScanOverlay,
  detectOpponentSlip,
  invertFenTurnForThreatRadar,
} from '../src/domain/intuitionAssist';
import {
  DEFAULT_INTUITION_PREFS,
  loadIntuitionPrefs,
  saveIntuitionPrefs,
} from '../src/state/useIntuitionAssist';

describe('intuitionAssist — Radar de menaces (inversion du trait)', () => {
  it('inverse le trait et purge la case en-passant sur une position légale sans échec', () => {
    const afterE4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1';
    const flipped = invertFenTurnForThreatRadar(afterE4);
    expect(flipped).toBe('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2');
  });

  it('retourne null si le camp au trait est déjà en échec ou si la partie est terminée', () => {
    // Roi blanc en échec par la dame noire en h4
    const inCheckFen = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';
    expect(invertFenTurnForThreatRadar(inCheckFen)).toBeNull();
    // Mat du berger
    const mateFen = 'r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4';
    expect(invertFenTurnForThreatRadar(mateFen)).toBeNull();
    expect(invertFenTurnForThreatRadar('fen-invalide')).toBeNull();
  });
});

describe('intuitionAssist — Tranchant WDL & Moment Critique', () => {
  it('distingue une position +0.4 ultra-tranchante (WDL 48/12/40) d’une position +0.4 calme (WDL 10/86/4)', () => {
    const sharp = computePositionSharpness({
      wdl: [480, 120, 400],
      turn: 'w',
      lines: [
        { rank: 1, score: { kind: 'cp', value: 40 }, pv: ['e4e5'] },
        { rank: 2, score: { kind: 'cp', value: 15 }, pv: ['f1e2'] },
      ],
    });
    const calm = computePositionSharpness({
      wdl: [100, 860, 40],
      turn: 'w',
      lines: [
        { rank: 1, score: { kind: 'cp', value: 40 }, pv: ['a2a3'] },
        { rank: 2, score: { kind: 'cp', value: 32 }, pv: ['h2h3'] },
      ],
    });

    expect(sharp.level).toBe('sharp');
    expect(sharp.label).toBe('Tranchante');
    expect(sharp.sharpnessScore).toBeGreaterThanOrEqual(75);
    expect(calm.level).toBe('calm');
    expect(calm.label).toBe('Calme');
    expect(calm.sharpnessScore).toBeLessThan(25);
  });

  it('allume le voyant critique sur une défense unique (0.0 vs -2.8) mais pas sur deux gains larges (+7.0 vs +4.8)', () => {
    const onlyDefense = computePositionSharpness({
      turn: 'b',
      lines: [
        { rank: 1, score: { kind: 'cp', value: 0 }, pv: ['g8f8'] },
        { rank: 2, score: { kind: 'cp', value: -280 }, pv: ['g8h8'] },
      ],
    });
    expect(onlyDefense.isCritical).toBe(true);
    expect(onlyDefense.winGap).toBeGreaterThanOrEqual(23);

    const easyWin = computePositionSharpness({
      turn: 'w',
      lines: [
        { rank: 1, score: { kind: 'cp', value: 700 }, pv: ['d1d8'] },
        { rank: 2, score: { kind: 'cp', value: 480 }, pv: ['e4e5'] },
      ],
    });
    expect(easyWin.isCritical).toBe(false);
  });
});

describe('intuitionAssist — Chasse aux erreurs naturelles (detectOpponentSlip)', () => {
  it('signale une opportunité lorsque le coup adverse fait bondir le Win% du joueur >= 15%', () => {
    const prevPlyEval: PlyEval = {
      ply: 11,
      turn: 'b',
      score: { kind: 'cp', value: 10 }, // léger avantage noir avant leur gaffe
      lines: [{ rank: 1, score: { kind: 'cp', value: 10 }, pv: ['f8e7'] }],
    };
    const currentPlyEval: PlyEval = {
      ply: 12,
      turn: 'w',
      score: { kind: 'cp', value: 230 }, // après la faute noire, Blancs ont +2.30 sur 1 seul coup
      lines: [
        { rank: 1, score: { kind: 'cp', value: 230 }, pv: ['f3e5'] },
        { rank: 2, score: { kind: 'cp', value: 15 }, pv: ['d2d3'] },
      ],
    };

    const slip = detectOpponentSlip({
      prevPlyEval,
      currentPlyEval,
      humanColor: 'w',
    });
    expect(slip.triggered).toBe(true);
    expect(slip.winGain).toBeGreaterThanOrEqual(20);
    expect(slip.requiresPrecisePunishment).toBe(true);
  });

  it('ne déclenche rien sur un coup adverse solide', () => {
    const prevPlyEval: PlyEval = {
      ply: 3,
      turn: 'b',
      score: { kind: 'cp', value: -25 },
      lines: [{ rank: 1, score: { kind: 'cp', value: -25 }, pv: ['b8c6'] }],
    };
    const currentPlyEval: PlyEval = {
      ply: 4,
      turn: 'w',
      score: { kind: 'cp', value: 30 },
      lines: [{ rank: 1, score: { kind: 'cp', value: 30 }, pv: ['f1b5'] }],
    };
    expect(detectOpponentSlip({ prevPlyEval, currentPlyEval, humanColor: 'w' }).triggered).toBe(false);
  });
});

describe('intuitionAssist — Indices en cascade (3 paliers)', () => {
  const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
  const threatFen = invertFenTurnForThreatRadar(fen)!;

  it('dévoile progressivement la menace (1), la pièce seule (2), puis le coup complet (3)', () => {
    const step1 = buildCascadingHint({
      level: 1,
      fen,
      bestMoveUci: 'f3g5',
      bestPvUci: ['f3g5', 'd7d5'],
      threatFen,
      threatMoveUci: 'f8c5',
      threatPvUci: ['f8c5', 'e1g1'],
    });
    expect(step1.arrows).toHaveLength(1);
    expect(step1.arrows[0]?.tone).toBe('danger');
    expect(step1.highlights).toHaveLength(0);
    expect(step1.bestMoveUci).toBeUndefined();

    const step2 = buildCascadingHint({
      level: 2,
      fen,
      bestMoveUci: 'f3g5',
      threatFen,
      threatMoveUci: 'f8c5',
    });
    expect(step2.highlights).toEqual([
      { square: 'f3', color: '#e5c481', opacity: 0.46, badge: '?' },
    ]);
    expect(step2.title).toContain('Cavalier en f3');
    expect(step2.bestMoveSan).toBeUndefined();

    const step3 = buildCascadingHint({
      level: 3,
      fen,
      bestMoveUci: 'f3g5',
      bestPvUci: ['f3g5', 'd7d5'],
    });
    expect(step3.bestMoveSan).toBe('Ng5');
    expect(step3.arrows[0]).toMatchObject({ from: 'f3', to: 'g5', tone: 'best', label: 'Ng5' });
  });
});

describe('intuitionAssist — Calque géométrique Scan visuel', () => {
  it('repère les pièces en prise directe (!) et les pièces non défendues (0) sans moteur', () => {
    // Cavalier blanc en e5 attaqué par c6 et non défendu ; fou blanc en a4 non défendu ni attaqué
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4N3/B7/8/PPPP1PPP/RNBQK2R w KQkq - 0 4';
    const scan = computeTacticalScanOverlay(fen, 'w');

    const e5 = scan.highlights.find((h) => h.square === 'e5');
    const a4 = scan.highlights.find((h) => h.square === 'a4');
    expect(e5).toMatchObject({ square: 'e5', badge: '!', color: '#e7786a' });
    expect(a4).toMatchObject({ square: 'a4', badge: '0', color: '#e8b85a' });
    expect(scan.summary.ownHanging).toBeGreaterThanOrEqual(1);
    expect(scan.summary.ownLoose).toBeGreaterThanOrEqual(1);
  });
});

describe('useIntuitionAssist — Persistance & repli CSP', () => {
  it('sauvegarde, recharge et résiste à un localStorage bloqué (SecurityError)', () => {
    const mem = new Map<string, string>();
    const store = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => { mem.set(k, v); },
    };
    saveIntuitionPrefs({ liveSignalsEnabled: true, opponentSlipEnabled: false, hideEvalBar: true }, store);
    expect(loadIntuitionPrefs(store)).toEqual({
      liveSignalsEnabled: true,
      opponentSlipEnabled: false,
      hideEvalBar: true,
    });

    const brokenStore = {
      getItem: () => { throw new Error('SecurityError'); },
      setItem: () => { throw new Error('SecurityError'); },
    };
    expect(() => saveIntuitionPrefs(DEFAULT_INTUITION_PREFS, brokenStore)).not.toThrow();
    expect(loadIntuitionPrefs(brokenStore)).toEqual(DEFAULT_INTUITION_PREFS);
  });
});
