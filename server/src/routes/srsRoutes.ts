import express, { type Router } from 'express';
import { PathGuardError } from '../security/pathGuard';
import type { SrsStore } from '../storage/srsStore';

export function createSrsRouter(srsStore: SrsStore): Router {
  const r = express.Router();

  r.get('/status', (_req, res) => {
    res.json(srsStore.getStatus());
  });

  r.post('/cards', (req, res) => {
    const body = (req.body ?? {}) as { cards?: unknown };
    const result = srsStore.addCards(body.cards);
    res.json(result);
  });

  r.post('/review', (req, res) => {
    const body = (req.body ?? {}) as { cardId?: unknown; grade?: unknown };
    if (typeof body.cardId !== 'string' || !body.cardId.trim()) {
      throw new PathGuardError('Champ invalide : cardId');
    }
    const result = srsStore.reviewCard(body.cardId.trim(), body.grade);
    res.json(result);
  });

  r.delete('/cards/:id', (req, res) => {
    const id = req.params.id?.trim();
    if (!id) throw new PathGuardError('Identifiant de carte manquant');
    res.json(srsStore.deleteCard(id));
  });

  r.post('/weakness-sample', (req, res) => {
    const body = (req.body ?? {}) as { sample?: unknown };
    res.json(srsStore.recordSample(body.sample));
  });

  return r;
}
