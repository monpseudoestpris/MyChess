import type {
  ClientMessage, CompetitionMatchRecord, CompetitionOpponent, EloUpdateResult,
  EngineConfig, LichessPuzzle, OpeningBooksConfig, PersonalityCatalogItem, PersonalityFileInfo, PlayerProfile,
  PuzzleFilter, PuzzleProgress, PuzzleResultInput, PuzzleResultResponse, PuzzleStatusResponse,
  ServerMessage, UciIdentity, UciOption,
} from '@rcg/shared';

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
export interface FsEntry { name: string; path: string; isDir: boolean; isExec: boolean }
export interface FsListResult {
  dir: string;
  parent: string | null;
  shortcuts: Array<{ label: string; path: string }>;
  entries: FsEntry[];
}

export const api = {
  listEngines: () => req<EngineConfig[]>('GET', '/engines'),
  detectStockfish: () => req<{ found: boolean; engine?: EngineConfig }>('POST', '/engines/detect-stockfish', {}),
  addEngine: (e: Omit<EngineConfig, 'id'>) => req<EngineConfig>('POST', '/engines', e),
  removeEngine: (id: string) => req<void>('DELETE', `/engines/${id}`),
  updateEngine: (id: string, patch: Partial<Pick<EngineConfig, 'name' | 'dialect' | 'allOptions' | 'personalitiesDir' | 'options'>>) =>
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
  listFs: (dir?: string) =>
    req<FsListResult>('GET', `/fs/list${dir ? `?dir=${encodeURIComponent(dir)}` : ''}`),
  getProfile: () => req<PlayerProfile>('GET', '/profile'),
  updateProfile: (patch: { name?: string; elo?: number; resetHistory?: boolean }) =>
    req<PlayerProfile>('PUT', '/profile', patch),
  proposeOpponent: () => req<CompetitionOpponent>('POST', '/competition/propose', {}),
  recordCompetitionResult: (body: {
    opponentName: string;
    opponentElo: number;
    engineId: string;
    personality?: string;
    playerColor: 'w' | 'b';
    result: '1-0' | '0-1' | '1/2-1/2';
    outcome: 'win' | 'draw' | 'loss';
  }) => req<{ profile: PlayerProfile; update: EloUpdateResult; record: CompetitionMatchRecord }>('POST', '/competition/result', body),
  getPuzzleStatus: () => req<PuzzleStatusResponse>('GET', '/puzzles/status'),
  loadPuzzleFile: (filePath: string) => req<PuzzleStatusResponse>('POST', '/puzzles/load', { filePath }),
  nextPuzzle: (filter: PuzzleFilter) => req<{ puzzle: LichessPuzzle }>('POST', '/puzzles/next', filter),
  recordPuzzleResult: (body: PuzzleResultInput) => req<PuzzleResultResponse>('POST', '/puzzles/result', body),
  updatePuzzleProgress: (patch: { rating?: number; resetStats?: boolean }) =>
    req<PuzzleProgress>('PUT', '/puzzles/progress', patch),
  getOpeningBooks: () => req<OpeningBooksConfig>('GET', '/books'),
  setOpeningBooksDir: (dir: string | null) => req<OpeningBooksConfig>('PUT', '/books', { dir }),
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
