import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { EngineStore } from './storage/engineStore';
import { ProfileStore } from './storage/profileStore';
import { PuzzleStore } from './storage/puzzleStore';
import { BookStore } from './storage/bookStore';
import { PuzzleDatabase } from './puzzles/puzzleDatabase';
import { migrateLegacyAppPersonalities } from './personalities/personalityRepository';
import { createApiRouter } from './routes/apiRouter';
import {
  createNetworkGuard,
  generateRandomPin,
  listLanAddresses,
  type NetworkGuard,
  type NetworkMode,
} from './security/networkGuard';
import { attachWebSocket } from './ws/wsServer';

export interface ServerOptions {
  mode?: NetworkMode;
  allowedHosts?: readonly string[];
  pin?: string;
  staticDir?: string;
}

function createAuthRouter(guard: NetworkGuard): express.Router {
  const r = express.Router();
  r.get('/auth/status', (req, res) => {
    res.json({
      pinRequired: guard.pinRequired,
      authenticated: guard.isAuthenticated(req.headers.cookie),
    });
  });
  r.post('/auth/unlock', express.json({ limit: '4kb' }), (req, res) => {
    const body = (req.body ?? {}) as { pin?: unknown };
    const candidate = typeof body.pin === 'string' ? body.pin : '';
    const clientIp = req.socket.remoteAddress ?? 'unknown';
    const result = guard.unlock(candidate, clientIp);
    if (!result.ok) {
      if (result.rateLimited) {
        res.status(429).json({ error: 'Trop de tentatives, réessayez dans 1 minute' });
        return;
      }
      res.status(401).json({ error: 'Code PIN incorrect' });
      return;
    }
    if (result.cookie) res.setHeader('Set-Cookie', result.cookie);
    res.json({ ok: true });
  });
  return r;
}

export function createServer(dataDir: string, options: ServerOptions = {}): http.Server {
  const store = new EngineStore(path.join(dataDir, 'engines.json'));
  const profileStore = new ProfileStore(path.join(dataDir, 'profile.json'));
  const puzzleStore = new PuzzleStore(path.join(dataDir, 'puzzles.json'));
  const bookStore = new BookStore(path.join(dataDir, 'books.json'));
  const puzzleDb = new PuzzleDatabase();
  const guard = createNetworkGuard({
    mode: options.mode ?? 'local',
    allowedHosts: options.allowedHosts,
    pin: options.pin,
  });

  const app = express();
  app.disable('x-powered-by');
  const personalitiesDir = path.join(dataDir, 'personalities');
  migrateLegacyAppPersonalities(personalitiesDir);

  app.use(
    '/api',
    guard.hostMiddleware,
    createAuthRouter(guard),
    guard.pinMiddleware,
    createApiRouter(store, personalitiesDir, profileStore, puzzleStore, puzzleDb, bookStore),
  );

  if (options.staticDir) {
    const resolvedStatic = path.resolve(options.staticDir);
    const indexHtml = path.join(resolvedStatic, 'index.html');
    if (fs.existsSync(indexHtml)) {
      app.use(
        guard.hostMiddleware,
        express.static(resolvedStatic, {
          index: 'index.html',
          setHeaders: (res, filePath) => {
            if (filePath.endsWith('index.html')) {
              res.setHeader('Cache-Control', 'no-cache');
            }
          },
        }),
      );
      app.get('*', guard.hostMiddleware, (req, res, next) => {
        if (req.path.startsWith('/api') || req.path.startsWith('/ws')) {
          next();
          return;
        }
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexHtml);
      });
    }
  }

  const server = http.createServer(app);
  attachWebSocket(server, store, personalitiesDir, guard);
  return server;
}

/** Usage : tsx src/index.ts [--port 3101] [--data <dossier>] [--lan] [--host 0.0.0.0] [--allow-host <hote>] [--pin [code]] [--serve-web [dir]] */
function argValue(flag: string): string | undefined {
  const i = process.argv.indexOf(flag);
  if (i < 0) return undefined;
  const next = process.argv[i + 1];
  return next && !next.startsWith('--') ? next : undefined;
}

function argValues(flag: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < process.argv.length; i++) {
    if (process.argv[i] === flag) {
      const next = process.argv[i + 1];
      if (next && !next.startsWith('--')) out.push(next);
    }
  }
  return out;
}

function hasFlag(flag: string): boolean {
  return process.argv.includes(flag);
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) {
  const dataDir = path.resolve(argValue('--data') ?? path.join(process.cwd(), '..', 'data'));
  const port = Number(argValue('--port') ?? 3101);
  const explicitHost = argValue('--host');
  const lanMode = hasFlag('--lan') || Boolean(explicitHost && explicitHost !== '127.0.0.1' && explicitHost !== '::1');
  const listenHost = explicitHost ?? (lanMode ? '0.0.0.0' : '127.0.0.1');
  const allowedHosts = argValues('--allow-host');

  let pin: string | undefined;
  let generatedPin = false;
  if (hasFlag('--pin')) {
    const rawPin = argValue('--pin');
    if (!rawPin || rawPin === 'auto') {
      pin = generateRandomPin();
      generatedPin = true;
    } else {
      pin = rawPin;
    }
  }

  const defaultWebDist = path.resolve(process.cwd(), '..', 'web', 'dist');
  let staticDir: string | undefined;
  if (hasFlag('--serve-web')) {
    staticDir = path.resolve(argValue('--serve-web') ?? defaultWebDist);
  } else if (lanMode && fs.existsSync(path.join(defaultWebDist, 'index.html'))) {
    staticDir = defaultWebDist;
  }

  const server = createServer(dataDir, {
    mode: lanMode ? 'lan' : 'local',
    allowedHosts,
    pin,
    staticDir,
  });

  server.listen(port, listenHost, () => {
    if (!lanMode) {
      console.log(`Serveur local sur http://${listenHost}:${port}`);
    } else {
      console.log(`Serveur SquareOne (LAN) prêt sur le port ${port} :`);
      console.log(`  Local : http://127.0.0.1:${port}`);
      const lanIps = listLanAddresses();
      for (const ip of lanIps) {
        console.log(`  LAN   : http://${ip}:${port}`);
      }
      if (lanIps.length === 0) {
        console.log(`  LAN   : http://<ip-de-cette-machine>:${port}`);
      }
      if (staticDir) {
        console.log(`  Web   : servi depuis ${staticDir}`);
      }
    }
    if (pin) {
      console.log(`  PIN   : ${pin}${generatedPin ? ' (généré automatiquement)' : ''}`);
    }
  });

  const shutdown = () => server.close(() => process.exit(0));
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
