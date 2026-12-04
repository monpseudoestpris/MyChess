import type { Server } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import type { ClientMessage, ServerMessage } from '@rcg/shared';
import { EngineOrchestrator } from '../match/engineOrchestrator';
import type { EngineStore } from '../storage/engineStore';
import { isLocalRequest } from '../routes/apiRouter';
import { PersonalityRepository } from '../personalities/personalityRepository';
import { parsePersonality } from "@rcg/shared";

const MAX_PAYLOAD = 64 * 1024;

export function attachWebSocket(server: Server, store: EngineStore, appPersonalitiesDir: string): WebSocketServer {
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: MAX_PAYLOAD,
    verifyClient: (info: { req: { headers: { host?: string; origin?: string } } }) =>
      isLocalRequest(info.req.headers.host, info.req.headers.origin) });

  wss.on('connection', (ws: WebSocket) => {
    const send = (m: ServerMessage) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m)); };
    const orch = new EngineOrchestrator((id) => store.get(id), send, (cfg, file) => {
      const engineDir = store.personalitiesDirFor(cfg);
      const repo = new PersonalityRepository({ ...(engineDir ? { engineDir } : {}), appDir: appPersonalitiesDir });
      const out: Array<[string, string]> = [];
      for (const l of parsePersonality(repo.read(file)).lines) if (l.kind === 'option') out.push([l.name, l.value]);
      return out;
    });
    // Sérialise les messages d'une connexion pour préserver l'ordre
    let chain: Promise<void> = Promise.resolve();
    ws.on('message', (data) => {
      chain = chain.then(async () => {
        let msg: ClientMessage;
        try { msg = JSON.parse(data.toString()) as ClientMessage; } catch { return; }
        try { await orch.handle(msg); } catch (e) {
          const role = 'role' in msg ? msg.role : 'analyzer';
          send({ type: 'engine.error', role, message: e instanceof Error ? e.message : 'Erreur' });
        }
      });
    });
    ws.on('close', () => { void orch.dispose(); });
  });
  return wss;
}
