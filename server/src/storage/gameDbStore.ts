import fs from 'node:fs';
import path from 'node:path';
import type { GameDbInfo, RecentDatabase } from '@rcg/shared';

const MAX_RECENT = 10;

interface PersistedDbState {
  activePath: string | null;
  recent: RecentDatabase[];
}

export class GameDbStore {
  private state: PersistedDbState = { activePath: null, recent: [] };

  constructor(private readonly file: string) {
    if (fs.existsSync(file)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<PersistedDbState>;
        this.state = {
          activePath: typeof parsed.activePath === 'string' && parsed.activePath.trim() ? parsed.activePath.trim() : null,
          recent: Array.isArray(parsed.recent)
            ? parsed.recent.filter((r): r is RecentDatabase => Boolean(r && typeof r.filePath === 'string' && typeof r.format === 'string')).slice(0, MAX_RECENT)
            : [],
        };
      } catch {
        this.state = { activePath: null, recent: [] };
      }
    }
  }

  getActivePath(): string | null {
    return this.state.activePath;
  }

  getRecent(): RecentDatabase[] {
    return [...this.state.recent];
  }

  recordOpened(info: GameDbInfo): RecentDatabase[] {
    if (!info.loaded || !info.filePath || !info.format || !info.name) {
      return this.getRecent();
    }
    this.state.activePath = info.filePath;
    const entry: RecentDatabase = {
      filePath: info.filePath,
      format: info.format,
      name: info.name,
      totalGames: info.totalGames,
      lastOpenedAt: new Date().toISOString(),
    };
    this.state.recent = [
      entry,
      ...this.state.recent.filter((r) => r.filePath !== info.filePath),
    ].slice(0, MAX_RECENT);
    this.persist();
    return this.getRecent();
  }

  private persist(): void {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(this.state, null, 2));
  }
}
