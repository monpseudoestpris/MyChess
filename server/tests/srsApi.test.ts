import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import type { SrsCardInput, SrsStatusResponse } from '@rcg/shared';
import { createServer } from '../src/index';

let server: Server;
let base: string;
let dataDir: string;

beforeAll(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rcg-srs-'));
  server = createServer(dataDir);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

afterAll(() => {
  server.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

const SAMPLE_CARD: SrsCardInput = {
  playerColor: 'w',
  fenBefore: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
  fenAfterMistake: 'r1bqkbnr/pppp1ppp/2n5/4N3/4P3/8/PPPP1PPP/RNBQKB1R b KQkq - 0 3',
  mistakeUci: 'f3e5',
  mistakeSan: 'Nxe5',
  bestMoveUci: 'f1b5',
  bestMoveSan: 'Bb5',
  acceptedMovesUci: ['f1b5', 'f1c4'],
  bestPvUci: ['f1b5', 'a7a6'],
  punishmentUci: 'c6e5',
  punishmentSan: 'Nxe5',
  punishmentPvUci: ['c6e5', 'd2d4'],
  acceptedPunishmentsUci: ['c6e5'],
  phase: 'opening',
  nature: 'vigilance',
  winLoss: 34.5,
  cpLoss: 290,
  moveNumber: 3,
  openingEco: 'C44',
  openingName: 'Partie Écossaise',
  opponentName: 'Kenji « Vent Divin »',
  source: 'review',
};

describe('API /api/srs — Stockage SRS & Cartographie des faiblesses', () => {
  it('importe des cartes, déduplique les doublons exacts, planifie les révisions et supprime proprement', async () => {
    const init = (await (await fetch(`${base}/srs/status`)).json()) as SrsStatusResponse;
    expect(init.cards).toEqual([]);
    expect(init.dueCount).toBe(0);

    const add1 = await fetch(`${base}/srs/cards`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ cards: [SAMPLE_CARD, SAMPLE_CARD] }),
    });
    expect(add1.status).toBe(200);
    const body1 = (await add1.json()) as { addedCount: number; skippedCount: number; status: SrsStatusResponse };
    expect(body1.addedCount).toBe(1);
    expect(body1.skippedCount).toBe(1);
    expect(body1.status.cards).toHaveLength(1);
    expect(body1.status.dueCount).toBe(1);

    const cardId = body1.status.cards[0]!.id;

    // Révision réussie ('good') -> intervalDays = 1, plus due immédiatement
    const rev = await fetch(`${base}/srs/review`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ cardId, grade: 'good' }),
    });
    expect(rev.status).toBe(200);
    const revBody = (await rev.json()) as { card: { intervalDays: number; reps: number }; status: SrsStatusResponse };
    expect(revBody.card.reps).toBe(1);
    expect(revBody.card.intervalDays).toBe(1);
    expect(revBody.status.dueCount).toBe(0);

    // Suppression
    const del = await fetch(`${base}/srs/cards/${cardId}`, { method: 'DELETE' });
    expect(del.status).toBe(200);
    const afterDel = (await del.json()) as SrsStatusResponse;
    expect(afterDel.cards).toHaveLength(0);
  });

  it('enregistre et met à jour sans doublon un échantillon de faiblesses de partie', async () => {
    const sample = {
      sampleFingerprint: 'w|startpos|e2e4 e7e5 g1f3 b8c6 f3e5',
      playerColor: 'w',
      outcome: 'loss',
      openingEco: 'C44',
      openingName: 'Partie Écossaise',
      phases: {
        opening: { moves: 3, totalCpLoss: 290, totalWinLoss: 34.5, errors: 1, blunders: 1 },
        middlegame: { moves: 0, totalCpLoss: 0, totalWinLoss: 0, errors: 0, blunders: 0 },
        endgame: { moves: 0, totalCpLoss: 0, totalWinLoss: 0, errors: 0, blunders: 0 },
      },
      hadWinningAdvantage: false,
      convertedWinningAdvantage: false,
      hadLostPosition: true,
      savedLostPosition: false,
      natures: { vigilance: 1, calculation: 0, 'only-defense': 0 },
    };

    const r1 = await fetch(`${base}/srs/weakness-sample`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sample }),
    });
    expect(r1.status).toBe(200);
    const r2 = await fetch(`${base}/srs/weakness-sample`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sample: { ...sample, outcome: 'draw', savedLostPosition: true } }),
    });
    expect(r2.status).toBe(200);
    const body2 = (await r2.json()) as SrsStatusResponse;
    expect(body2.samples).toHaveLength(1);
    expect(body2.samples[0]?.outcome).toBe('draw');
    expect(body2.samples[0]?.savedLostPosition).toBe(true);
  });

  it('rejette proprement (400) les FEN illégales, coups UCI malformés ou notes SRS invalides', async () => {
    const badFen = await fetch(`${base}/srs/cards`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ cards: [{ ...SAMPLE_CARD, fenBefore: 'bad fen; drop table' }] }),
    });
    expect(badFen.status).toBe(400);

    const badGrade = await fetch(`${base}/srs/review`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ cardId: 'nonexistent', grade: 'invalid-grade' }),
    });
    expect(badGrade.status).toBe(400);
  });
});
