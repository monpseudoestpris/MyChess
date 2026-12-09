import express, { type Router } from 'express';
import type { SyzygyPackId } from '@rcg/shared';
import { PathGuardError } from '../security/pathGuard';
import { isSyzygyPackId, type SyzygyInstallerService } from '../engines/syzygyInstaller';

export function createSyzygyRouter(syzygy: SyzygyInstallerService): Router {
  const r = express.Router();

  r.get('/status', (_req, res) => {
    res.json(syzygy.getSnapshot());
  });

  r.post('/install', (req, res) => {
    const b = (req.body ?? {}) as { packs?: unknown; targetDir?: unknown };
    let packs: SyzygyPackId[] | undefined;
    if (b.packs !== undefined) {
      if (!Array.isArray(b.packs) || b.packs.length === 0 || !b.packs.every(isSyzygyPackId)) {
        throw new PathGuardError('Packs Syzygy invalides (attendus : 3-4, 5)');
      }
      packs = b.packs;
    }
    if (b.targetDir !== undefined && typeof b.targetDir !== 'string') {
      throw new PathGuardError('Champ invalide : targetDir');
    }
    const snap = syzygy.startInstall({
      ...(packs ? { packs } : {}),
      ...(typeof b.targetDir === 'string' && b.targetDir.trim() ? { targetDir: b.targetDir.trim() } : {}),
    });
    res.status(202).json(snap);
  });

  r.post('/cancel', (_req, res) => {
    res.json({ cancelled: syzygy.cancel(), status: syzygy.getSnapshot() });
  });

  r.post('/configure', (req, res) => {
    const b = (req.body ?? {}) as { targetDir?: unknown };
    if (typeof b.targetDir !== 'string' || !b.targetDir.trim()) {
      throw new PathGuardError('Champ requis : targetDir');
    }
    res.json(syzygy.configureExistingDirectory(b.targetDir.trim()));
  });

  return r;
}
