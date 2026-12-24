import express, { type Router } from 'express';
import { PathGuardError } from '../security/pathGuard';
import type { OpeningStudyStore } from '../storage/openingStudyStore';

export function createOpeningStudyRouter(store: OpeningStudyStore): Router {
  const r = express.Router();

  r.get('/', (_req, res) => {
    res.json({ studies: store.list() });
  });

  r.get('/by-fingerprint', (req, res) => {
    const fp = typeof req.query.fp === 'string' ? req.query.fp.trim() : '';
    if (!fp) throw new PathGuardError('Paramètre fp manquant');
    const study = store.findByFingerprint(fp);
    res.json({ study });
  });

  r.get('/:id', (req, res) => {
    const id = req.params.id?.trim();
    if (!id) throw new PathGuardError('Identifiant d’étude manquant');
    const study = store.getById(id);
    if (!study) {
      res.status(404).json({ error: 'Étude introuvable' });
      return;
    }
    res.json({ study });
  });

  r.post('/', (req, res) => {
    const study = store.upsertStudy(req.body);
    res.json({ study });
  });

  r.post('/:id/branches', (req, res) => {
    const id = req.params.id?.trim();
    if (!id) throw new PathGuardError('Identifiant d’étude manquant');
    const study = store.upsertBranch(id, req.body);
    res.json({ study });
  });

  r.delete('/:id', (req, res) => {
    const id = req.params.id?.trim();
    if (!id) throw new PathGuardError('Identifiant d’étude manquant');
    res.json(store.deleteStudy(id));
  });

  return r;
}
