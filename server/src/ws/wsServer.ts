import path from 'node:path';
import type { Server } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import type { ClientMessage, EngineConfig, ServerMessage } from '@rcg/shared';
import { EngineOrchestrator } from '../match/engineOrchestrator';
import { GameReviewer } from '../analysis/gameReviewer';
import type { EngineStore } from '../storage/engineStore';
import { createNetworkGuard, type NetworkGuard } from '../security/networkGuard';
import { createEnginePersonalityRepo } from '../personalities/personalityRepository';
import { parsePersonality } from "@rcg/shared";

const MAX_PAYLOAD = 64 * 1024;

export function attachWebSocket(
  server: Server,
  store: EngineStore,
  appPersonalitiesDir: string,
  guard: NetworkGuard = createNetworkGuard({ mode: 'local' }),
): WebSocketServer {
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: MAX_PAYLOAD,
    verifyClient: (info: { req: { headers: { host?: string; origin?: string; cookie?: string } } }) =>
      guard.verifyWsHeaders(info.req.headers) });

  wss.on('connection', (ws: WebSocket) => {
    const send = (m: ServerMessage) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m)); };
    const loadPersonality = (cfg: EngineConfig, file: string): Array<[string, string]> => {
      const engineDir = store.personalitiesDirFor(cfg);
      const repo = createEnginePersonalityRepo(appPersonalitiesDir, cfg, engineDir);
      const out: Array<[string, string]> = [];
      for (const l of parsePersonality(repo.read(file)).lines) if (l.kind === 'option') out.push([l.name, l.value]);
      return out;
    };
    const orch = new EngineOrchestrator((id) => store.get(id), send, loadPersonality, path.dirname(appPersonalitiesDir));
    const reviewer = new GameReviewer((id) => store.get(id), send, { loadPersonality });
    const styleReviewer = new GameReviewer((id) => store.get(id), send, { loadPersonality });
    // Sérialise les messages de partie pour préserver l'ordre ; les contrôles de bilan
    // restent hors file bloquante pour permettre une annulation immédiate (`review.stop`).
    let chain: Promise<void> = Promise.resolve();
    ws.on('message', (data) => {
      let msg: ClientMessage;
      try { msg = JSON.parse(data.toString()) as ClientMessage; } catch { return; }
      if (msg.type === 'review.start') {
        if (msg.slot === 'style') void styleReviewer.start(msg);
        else void reviewer.start(msg);
        return;
      }
      if (msg.type === 'review.stop') {
        void reviewer.stop(msg.reviewId);
        void styleReviewer.stop(msg.reviewId);
        return;
      }
      chain = chain.then(async () => {
        try { await orch.handle(msg); } catch (e) {
          const role = 'role' in msg ? msg.role : 'analyzer';
          send({ type: 'engine.error', role, message: e instanceof Error ? e.message : 'Erreur' });
        }
      });
    });
    ws.on('close', () => {
      void orch.dispose();
      void reviewer.dispose();
      void styleReviewer.dispose();
    });
  });
  return wss;
}
