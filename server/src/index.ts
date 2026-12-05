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
import { createApiRouter, localOnly } from './routes/apiRouter';
import { attachWebSocket } from './ws/wsServer';

export function createServer(dataDir: string): http.Server {
  const store = new EngineStore(path.join(dataDir, 'engines.json'));
  const profileStore = new ProfileStore(path.join(dataDir, 'profile.json'));
  const puzzleStore = new PuzzleStore(path.join(dataDir, 'puzzles.json'));
  const bookStore = new BookStore(path.join(dataDir, 'books.json'));
  const puzzleDb = new PuzzleDatabase();
  const app = express();
  app.disable('x-powered-by');
  const personalitiesDir = path.join(dataDir, 'personalities');
  migrateLegacyAppPersonalities(personalitiesDir);
  app.use('/api', localOnly, createApiRouter(store, personalitiesDir, profileStore, puzzleStore, puzzleDb, bookStore));
  const server = http.createServer(app);
  attachWebSocket(server, store, personalitiesDir);
  return server;
}

/** Usage : tsx src/index.ts [--port 3101] [--data <dossier>] */
function argValue(flag: string): string | undefined {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) {
  const dataDir = path.resolve(argValue('--data') ?? path.join(process.cwd(), '..', 'data'));
  const port = Number(argValue('--port') ?? 3101);
  const server = createServer(dataDir);
  server.listen(port, '127.0.0.1', () => console.log(`Serveur local sur http://127.0.0.1:${port}`));
  const shutdown = () => server.close(() => process.exit(0));
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
