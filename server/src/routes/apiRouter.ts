import express, { type NextFunction, type Request, type Response, type Router } from 'express';
import type { EngineConfig } from '@rcg/shared';
import { EngineStore, detectDialect } from '../storage/engineStore';
import { PersonalityRepository } from '../personalities/personalityRepository';
import { PathGuardError } from '../security/pathGuard';
import { UciEngineProcess } from '../uci/uciProcess';
import { RODENT_CATALOG } from '../personalities/rodentCatalog';

const LOCAL_HOST_RE = /^(127\.0\.0\.1|localhost)(:\d+)?$/;

/** Anti DNS-rebinding / CSRF : Host et Origin doivent être locaux. */
export function isLocalRequest(host: string | undefined, origin: string | undefined): boolean {
  if (!host || !LOCAL_HOST_RE.test(host)) return false;
  if (!origin) return true;
  try { return LOCAL_HOST_RE.test(new URL(origin).host); } catch { return false; }
}

export function localOnly(req: Request, res: Response, next: NextFunction): void {
  if (!isLocalRequest(req.headers.host, req.headers.origin)) { res.status(403).json({ error: 'forbidden' }); return; }
  next();
}

const str = (v: unknown, field: string): string => {
  if (typeof v !== 'string' || !v) throw new PathGuardError(`Champ invalide : ${field}`);
  return v;
};

export function createApiRouter(store: EngineStore, appPersonalitiesDir: string): Router {
  const r = express.Router();
  r.use(express.json({ limit: '300kb' }));

  const repoFor = (id: string): { repo: PersonalityRepository; cfg: EngineConfig } => {
    const cfg = store.get(id);
    if (!cfg) throw new PathGuardError('Moteur inconnu');
    const engineDir = store.personalitiesDirFor(cfg);
    return { cfg, repo: new PersonalityRepository({ ...(engineDir ? { engineDir } : {}), appDir: appPersonalitiesDir }) };
  };

  r.get('/engines', (_req, res) => { res.json(store.list()); });

  r.post('/engines', (req, res) => {
    const b = req.body as Partial<EngineConfig>;
    const cfg = store.add({
      name: str(b.name, 'name'),
      binaryPath: str(b.binaryPath, 'binaryPath'),
      args: Array.isArray(b.args) ? b.args.map(String) : [],
      dialect: b.dialect ?? detectDialect(b.name, b.binaryPath),
      ...(b.personalitiesDir ? { personalitiesDir: b.personalitiesDir } : {}),
      ...(b.allOptions ? { allOptions: true } : {}),
    });
    res.status(201).json(cfg);
  });

  r.delete('/engines/:id', (req, res) => { store.remove(req.params.id as string); res.status(204).end(); });

  r.patch('/engines/:id', (req, res) => {
    const b = req.body as { name?: unknown; dialect?: unknown; allOptions?: unknown; personalitiesDir?: unknown };
    const patch: Partial<Omit<EngineConfig, 'id'>> = {};
    if (typeof b.name === 'string' && b.name.trim()) patch.name = b.name.trim();
    if (b.dialect !== undefined) {
      if (b.dialect !== 'rodent4' && b.dialect !== 'rodent5' && b.dialect !== 'generic-uci') throw new PathGuardError('Type de moteur invalide');
      patch.dialect = b.dialect;
    }
    if (typeof b.allOptions === 'boolean') patch.allOptions = b.allOptions;
    if (typeof b.personalitiesDir === 'string') patch.personalitiesDir = b.personalitiesDir;
    res.json(store.update(req.params.id as string, patch));
  });

  /** Lance le moteur brièvement pour lire id + options UCI. */
  r.post('/engines/:id/inspect', async (req, res) => {
    const cfg = store.get(req.params.id as string);
    if (!cfg) throw new PathGuardError('Moteur inconnu');
    const args = [...cfg.args, ...(cfg.dialect === 'rodent5' && cfg.allOptions ? ['alloptions'] : [])];
    const p = new UciEngineProcess({ binaryPath: cfg.binaryPath, args, handshakeTimeoutMs: 8000 });
    try {
      await p.start();
      res.json({ identity: p.identity, options: p.options, dialect: detectDialect(p.identity.name, cfg.binaryPath) });
    } finally { await p.quit(); }
  });

  r.get('/catalog/:dialect', (req, res) => {
    res.json(RODENT_CATALOG.filter((c) => (c.dialects as string[]).includes(req.params.dialect as string)));
  });

  r.get('/engines/:id/personalities', (req, res) => { res.json(repoFor(req.params.id as string).repo.list()); });
  r.get('/engines/:id/personalities/:file', (req, res) => {
    res.json({ content: repoFor(req.params.id as string).repo.read(req.params.file as string) });
  });
  r.put('/engines/:id/personalities/:file', (req, res) => {
    const b = req.body as { content?: unknown; target?: unknown; registerBasicIni?: unknown; displayName?: unknown };
    const target = b.target === 'engine' ? 'engine' : 'app';
    const { repo, cfg } = repoFor(req.params.id as string);
    if (typeof b.content !== 'string') throw new PathGuardError('Champ invalide : content');
    repo.write(req.params.file as string, b.content, target);
    if (b.registerBasicIni && target === 'engine' && cfg.dialect === 'rodent4') {
      repo.registerInBasicIni(str(b.displayName ?? req.params.file, 'displayName'), req.params.file as string);
    }
    res.status(204).end();
  });
  r.delete('/engines/:id/personalities/:file', (req, res) => {
    const target = req.query.target === 'engine' ? 'engine' : 'app';
    repoFor(req.params.id as string).repo.remove(req.params.file as string, target);
    res.status(204).end();
  });

  r.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : 'Erreur';
    const expected = err instanceof PathGuardError || (err instanceof Error && !(err instanceof TypeError || err instanceof ReferenceError));
    res.status(expected ? 400 : 500).json({ error: message });
  });
  return r;
}
