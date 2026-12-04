import type { ClientMessage, EngineConfig, PersonalityCatalogItem, PersonalityFileInfo, ServerMessage, UciIdentity, UciOption } from '@rcg/shared';

async function req<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${url}`, {
    method,
    ...(body !== undefined ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) {
    const e = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(e.error ?? `Erreur HTTP ${res.status}`);
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

export interface InspectResult { identity: UciIdentity; options: UciOption[]; dialect: EngineConfig['dialect'] }

export const api = {
  listEngines: () => req<EngineConfig[]>('GET', '/engines'),
  addEngine: (e: Omit<EngineConfig, 'id'>) => req<EngineConfig>('POST', '/engines', e),
  removeEngine: (id: string) => req<void>('DELETE', `/engines/${id}`),
  updateEngine: (id: string, patch: Partial<Pick<EngineConfig, 'name' | 'dialect' | 'allOptions' | 'personalitiesDir'>>) =>
    req<EngineConfig>('PATCH', `/engines/${id}`, patch),
  inspect: (id: string) => req<InspectResult>('POST', `/engines/${id}/inspect`, {}),
  catalog: (dialect: string) => req<PersonalityCatalogItem[]>('GET', `/catalog/${dialect}`),
  listPersonalities: (id: string) => req<PersonalityFileInfo[]>('GET', `/engines/${id}/personalities`),
  readPersonality: (id: string, file: string) =>
    req<{ content: string }>('GET', `/engines/${id}/personalities/${encodeURIComponent(file)}`).then((r) => r.content),
  savePersonality: (id: string, file: string, content: string, target: 'engine' | 'app', registerBasicIni = false) =>
    req<void>('PUT', `/engines/${id}/personalities/${encodeURIComponent(file)}`, { content, target, registerBasicIni, displayName: file.replace(/\.txt$/i, '') }),
  deletePersonality: (id: string, file: string, target: 'engine' | 'app') =>
    req<void>('DELETE', `/engines/${id}/personalities/${encodeURIComponent(file)}?target=${target}`),
};

type Listener = (m: ServerMessage) => void;

/** Client WebSocket avec reconnexion automatique (backoff borné). */
export class WsClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<Listener>();
  private queue: string[] = [];
  private retry = 0;
  private closed = false;

  connect(): void {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}/ws`);
    this.ws = ws;
    ws.onopen = () => { this.retry = 0; for (const q of this.queue.splice(0)) ws.send(q); };
    ws.onmessage = (e) => {
      try { const m = JSON.parse(String(e.data)) as ServerMessage; for (const l of this.listeners) l(m); } catch { /* message invalide ignoré */ }
    };
    ws.onclose = () => {
      if (this.closed) return;
      setTimeout(() => this.connect(), Math.min(5000, 300 * 2 ** this.retry++));
    };
  }

  send(m: ClientMessage): void {
    const s = JSON.stringify(m);
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(s);
    else this.queue.push(s);
  }

  subscribe(l: Listener): () => void {
    this.listeners.add(l);
    return () => { this.listeners.delete(l); };
  }

  close(): void { this.closed = true; this.ws?.close(); }
}
