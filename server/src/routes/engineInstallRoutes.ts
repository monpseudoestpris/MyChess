import express, { type Router } from 'express';
import type { Lc0WeightPackId } from '@rcg/shared';
import { PathGuardError } from '../security/pathGuard';
import { isInstallableEngineId, isLc0WeightPackId } from '../engines/engineCatalog';
import type { EngineInstallerService } from '../engines/engineInstaller';

export function createEngineInstallRouter(installer: EngineInstallerService): Router {
  const r = express.Router();

  r.get('/status', (_req, res) => {
    res.json(installer.getSnapshot());
  });

  r.get('/events', (req, res) => {
    res.status(200);
    res.setHeader('content-type', 'text/event-stream; charset=utf-8');
    res.setHeader('cache-control', 'no-cache, no-transform');
    res.setHeader('connection', 'keep-alive');
    res.flushHeaders?.();

    const send = (event: string, data: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    send('snapshot', installer.getSnapshot());
    const off = installer.subscribe((job) => {
      send('job', job);
    });

    const heartbeat = setInterval(() => {
      res.write(': ping\n\n');
    }, 25_000);
    heartbeat.unref();

    req.on('close', () => {
      clearInterval(heartbeat);
      off();
    });
  });

  r.post('/', (req, res) => {
    const b = (req.body ?? {}) as {
      engineId?: unknown;
      installDir?: unknown;
      lc0Weights?: unknown;
      lc0ReuseExistingBinary?: unknown;
      lc0UseRocm?: unknown;
    };
    if (!isInstallableEngineId(b.engineId)) {
      throw new PathGuardError('Moteur installable invalide (attendu : stockfish, rodent4, rodent5 ou lc0)');
    }
    if (b.installDir !== undefined && typeof b.installDir !== 'string') {
      throw new PathGuardError('Champ invalide : installDir');
    }
    let lc0Weights: Lc0WeightPackId[] | undefined;
    if (b.lc0Weights !== undefined) {
      if (!Array.isArray(b.lc0Weights) || !b.lc0Weights.every(isLc0WeightPackId)) {
        throw new PathGuardError('Packs de poids Lc0 invalides (attendus : maia, t1, t3)');
      }
      lc0Weights = b.lc0Weights;
    }
    const job = installer.startInstall({
      engineId: b.engineId,
      ...(typeof b.installDir === 'string' && b.installDir.trim() ? { installDir: b.installDir.trim() } : {}),
      ...(lc0Weights ? { lc0Weights } : {}),
      ...(b.lc0ReuseExistingBinary === true ? { lc0ReuseExistingBinary: true } : {}),
      ...(b.lc0UseRocm === true ? { lc0UseRocm: true } : {}),
    });
    res.status(202).json(job);
  });

  r.post('/:engineId/cancel', (req, res) => {
    const engineId = req.params.engineId as string;
    if (!isInstallableEngineId(engineId)) {
      throw new PathGuardError('Moteur installable inconnu');
    }
    res.json({ cancelled: installer.cancel(engineId) });
  });

  return r;
}
