import type {
  ClientMessage, CompetitionMatchRecord, CompetitionOpponent, EloUpdateResult,
  EngineConfig, EngineInstallJob, EngineInstallerSnapshot, ExtractDatabaseEndgameRequest, ExtractedDatabaseEndgame, GameDatabaseStatusResponse, GameFilter, GamePage, GameSummary, HumanOpeningTreeRequest, HumanOpeningTreeResponse, InstallableEngineId, Lc0ProbeResult, LichessPuzzle, LoadedGame,
  OfficialPersonalityMeta, OpeningBooksConfig, PersonalityCatalogItem, PersonalityFileInfo, PlayerIndexPage, PlayerIndexQuery, PlayerProfile,
  PuzzleFilter, PuzzleProgress, PuzzleResultInput, PuzzleResultResponse, PuzzleStatusResponse,
  ServerMessage, SrsCard, SrsCardInput, SrsReviewGrade, SrsStatusResponse, StartEngineInstallRequest, StartSyzygyInstallRequest, SyzygyStatusSnapshot, UciIdentity, UciOption,
  GameWeaknessSampleInput,
  AiChatRequest, AiChatResponse, AiCoachRequest, AiCoachResponse, AiConfigPatch, AiSpeakRequest, AiSpeakResponse, AiStatusResponse, AiTestResponse,
  OpeningBranchAiRequest, OpeningBranchAiResponse, OpeningStudy, OpeningStudyAiRequest, OpeningStudyAiResponse, OpeningStudyBranchInput, OpeningStudyListItem, OpeningStudySaveInput,
} from '@rcg/shared';

async function req<T>(method: string, url: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`/api${url}`, {
    method,
    ...(signal ? { signal } : {}),
    ...(body !== undefined ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) {
    const e = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
    if (res.status === 499 || e.code === 'aborted') {
      throw new DOMException(e.error ?? 'Requête annulée', 'AbortError');
    }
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
  authStatus: () => req<{ pinRequired: boolean; authenticated: boolean }>('GET', '/auth/status'),
  authUnlock: (pin: string) => req<{ ok: boolean }>('POST', '/auth/unlock', { pin }),
  listEngines: () => req<EngineConfig[]>('GET', '/engines'),
  detectStockfish: () => req<{ found: boolean; engine?: EngineConfig }>('POST', '/engines/detect-stockfish', {}),
  probeLc0: () => req<Lc0ProbeResult>('GET', '/engines/lc0/probe'),
  detectLc0: () => req<Lc0ProbeResult>('POST', '/engines/detect-lc0', {}),
  addEngine: (e: Omit<EngineConfig, 'id'>) => req<EngineConfig>('POST', '/engines', e),
  removeEngine: (id: string) => req<void>('DELETE', `/engines/${id}`),
  updateEngine: (id: string, patch: Partial<Pick<EngineConfig, 'name' | 'dialect' | 'allOptions' | 'personalitiesDir' | 'weightsDirs' | 'options'>>) =>
    req<EngineConfig>('PATCH', `/engines/${id}`, patch),
  inspect: (id: string) => req<InspectResult>('POST', `/engines/${id}/inspect`, {}),
  getEngineInstallStatus: () => req<EngineInstallerSnapshot>('GET', '/engines/install/status'),
  startEngineInstall: (body: StartEngineInstallRequest) => req<EngineInstallJob>('POST', '/engines/install', body),
  cancelEngineInstall: (engineId: InstallableEngineId) =>
    req<{ cancelled: boolean }>('POST', `/engines/install/${engineId}/cancel`, {}),
  getSyzygyStatus: () => req<SyzygyStatusSnapshot>('GET', '/engines/syzygy/status'),
  startSyzygyInstall: (body: StartSyzygyInstallRequest) =>
    req<SyzygyStatusSnapshot>('POST', '/engines/syzygy/install', body),
  cancelSyzygyInstall: () =>
    req<{ cancelled: boolean; status: SyzygyStatusSnapshot }>('POST', '/engines/syzygy/cancel', {}),
  configureSyzygyDir: (targetDir: string) =>
    req<SyzygyStatusSnapshot>('POST', '/engines/syzygy/configure', { targetDir }),
  catalog: (dialect: string) => req<PersonalityCatalogItem[]>('GET', `/catalog/${dialect}`),
  listOfficialPersonalities: (dialect?: 'rodent4' | 'rodent5' | 'lc0') =>
    req<OfficialPersonalityMeta[]>('GET', `/personalities/official${dialect ? `?dialect=${dialect}` : ''}`),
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
    mode?: 'standard' | 'mystery' | 'competition';
    movesCount?: number;
    openingName?: string;
    pgn?: string;
  }) => req<{ profile: PlayerProfile; update: EloUpdateResult; record: CompetitionMatchRecord }>('POST', '/competition/result', body),
  recordPersonalityDuel: (personalityId: string, outcome: 'win' | 'draw' | 'loss') =>
    req<PlayerProfile>('POST', '/profile/duel', { personalityId, outcome }),
  getPuzzleStatus: () => req<PuzzleStatusResponse>('GET', '/puzzles/status'),
  loadPuzzleFile: (filePath: string) => req<PuzzleStatusResponse>('POST', '/puzzles/load', { filePath }),
  nextPuzzle: (filter: PuzzleFilter) => req<{ puzzle: LichessPuzzle }>('POST', '/puzzles/next', filter),
  recordPuzzleResult: (body: PuzzleResultInput) => req<PuzzleResultResponse>('POST', '/puzzles/result', body),
  updatePuzzleProgress: (patch: { rating?: number; resetStats?: boolean }) =>
    req<PuzzleProgress>('PUT', '/puzzles/progress', patch),
  getOpeningBooks: () => req<OpeningBooksConfig>('GET', '/books'),
  setOpeningBooksDir: (dir: string | null) => req<OpeningBooksConfig>('PUT', '/books', { dir }),
  getDatabaseStatus: () => req<GameDatabaseStatusResponse>('GET', '/databases/status'),
  openDatabase: (filePath: string) => req<GameDatabaseStatusResponse>('POST', '/databases/open', { filePath }),
  listDatabaseGames: (filter: GameFilter) => {
    const qs = new URLSearchParams();
    if (filter.player) qs.set('player', filter.player);
    if (filter.white) qs.set('white', filter.white);
    if (filter.black) qs.set('black', filter.black);
    if (filter.event) qs.set('event', filter.event);
    if (filter.eco) qs.set('eco', filter.eco);
    if (filter.result) qs.set('result', filter.result);
    if (filter.minYear !== undefined) qs.set('minYear', String(filter.minYear));
    if (filter.maxYear !== undefined) qs.set('maxYear', String(filter.maxYear));
    if (filter.minElo !== undefined) qs.set('minElo', String(filter.minElo));
    if (filter.maxElo !== undefined) qs.set('maxElo', String(filter.maxElo));
    if (filter.minPlies !== undefined) qs.set('minPlies', String(filter.minPlies));
    if (filter.endsInMate) qs.set('endsInMate', 'true');
    if (filter.page !== undefined) qs.set('page', String(filter.page));
    if (filter.pageSize !== undefined) qs.set('pageSize', String(filter.pageSize));
    const suffix = qs.toString();
    return req<GamePage>('GET', `/databases/games${suffix ? `?${suffix}` : ''}`);
  },
  getDatabaseGame: (index: number) => req<LoadedGame>('GET', `/databases/games/${index}`),
  listDatabasePlayers: (query: PlayerIndexQuery) => {
    const qs = new URLSearchParams();
    if (query.q) qs.set('q', query.q);
    if (query.prefix) qs.set('prefix', query.prefix);
    if (query.page !== undefined) qs.set('page', String(query.page));
    if (query.pageSize !== undefined) qs.set('pageSize', String(query.pageSize));
    const suffix = qs.toString();
    return req<PlayerIndexPage>('GET', `/databases/players${suffix ? `?${suffix}` : ''}`);
  },
  pickRandomDatabaseGame: (filter: GameFilter) =>
    req<{ summary: GameSummary; game: LoadedGame }>('POST', '/databases/random', filter),
  buildDatabaseOpeningTree: (body: HumanOpeningTreeRequest) =>
    req<HumanOpeningTreeResponse>('POST', '/databases/opening-tree', body),
  extractRandomDatabaseEndgame: (body: ExtractDatabaseEndgameRequest = {}) =>
    req<ExtractedDatabaseEndgame>('POST', '/databases/random-endgame', body),
  getSrsStatus: () => req<SrsStatusResponse>('GET', '/srs/status'),
  addSrsCards: (cards: readonly SrsCardInput[]) =>
    req<{ addedCount: number; skippedCount: number; status: SrsStatusResponse }>('POST', '/srs/cards', { cards }),
  reviewSrsCard: (cardId: string, grade: SrsReviewGrade) =>
    req<{ card: SrsCard; status: SrsStatusResponse }>('POST', '/srs/review', { cardId, grade }),
  deleteSrsCard: (cardId: string) =>
    req<SrsStatusResponse>('DELETE', `/srs/cards/${encodeURIComponent(cardId)}`),
  recordSrsWeaknessSample: (sample: GameWeaknessSampleInput) =>
    req<SrsStatusResponse>('POST', '/srs/weakness-sample', { sample }),
  getAiStatus: () => req<AiStatusResponse>('GET', '/ai/status'),
  updateAiConfig: (patch: AiConfigPatch) => req<AiStatusResponse>('PATCH', '/ai/config', patch),
  testAiConnection: () => req<AiTestResponse>('POST', '/ai/test', {}),
  askAiCoach: (body: AiCoachRequest, signal?: AbortSignal) => req<AiCoachResponse>('POST', '/ai/coach', body, signal),
  chatAiCoach: (body: AiChatRequest, signal?: AbortSignal) => req<AiChatResponse>('POST', '/ai/chat', body, signal),
  speakAiText: (body: AiSpeakRequest, signal?: AbortSignal) => req<AiSpeakResponse>('POST', '/ai/speak', body, signal),
  generateAiOpeningStudy: (body: OpeningStudyAiRequest, signal?: AbortSignal) =>
    req<OpeningStudyAiResponse>('POST', '/ai/opening-study', body, signal),
  generateAiOpeningBranch: (body: OpeningBranchAiRequest, signal?: AbortSignal) =>
    req<OpeningBranchAiResponse>('POST', '/ai/opening-branch', body, signal),
  listOpeningStudies: () => req<{ studies: OpeningStudyListItem[] }>('GET', '/opening-studies'),
  getOpeningStudy: (id: string) => req<{ study: OpeningStudy }>('GET', `/opening-studies/${encodeURIComponent(id)}`),
  findOpeningStudyByFingerprint: (fp: string) =>
    req<{ study: OpeningStudy | null }>('GET', `/opening-studies/by-fingerprint?fp=${encodeURIComponent(fp)}`),
  saveOpeningStudy: (body: OpeningStudySaveInput) =>
    req<{ study: OpeningStudy }>('POST', '/opening-studies', body),
  saveOpeningStudyBranch: (studyId: string, body: OpeningStudyBranchInput) =>
    req<{ study: OpeningStudy }>('POST', `/opening-studies/${encodeURIComponent(studyId)}/branches`, body),
  deleteOpeningStudy: (id: string) =>
    req<{ deleted: boolean }>('DELETE', `/opening-studies/${encodeURIComponent(id)}`),
};

type Listener = (m: ServerMessage) => void;

/** Client WebSocket avec reconnexion automatique (backoff borné). */
export class WsClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<Listener>();
  private disconnectListeners = new Set<() => void>();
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
      for (const l of this.disconnectListeners) l();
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

  onDisconnect(l: () => void): () => void {
    this.disconnectListeners.add(l);
    return () => { this.disconnectListeners.delete(l); };
  }

  close(): void { this.closed = true; this.ws?.close(); }
}
