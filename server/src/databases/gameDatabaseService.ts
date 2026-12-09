import type {
  ExtractDatabaseEndgameRequest,
  ExtractedDatabaseEndgame,
  GameDbInfo,
  GameFilter,
  GamePage,
  GameSummary,
  HumanOpeningTreeRequest,
  HumanOpeningTreeResponse,
  LoadedGame,
  PlayerIndexPage,
  PlayerIndexQuery,
} from '@rcg/shared';
import { PathGuardError } from '../security/pathGuard';
import { assertDatabaseFile, type GameDatabaseReader } from './databaseCommon';
import { extractRandomEndgameFromDatabase } from './endgameExtractor';
import { buildHumanOpeningTree } from './humanOpeningTree';
import { PgnReader } from './pgnReader';
import { Scid4Reader } from './scid4Reader';
import { Scid5Reader } from './scid5Reader';

export class GameDatabaseService {
  private reader: GameDatabaseReader | null = null;

  open(filePath: string): GameDbInfo {
    const checked = assertDatabaseFile(filePath);
    let next: GameDatabaseReader;
    if (checked.format === 'si5') next = new Scid5Reader(checked.resolved);
    else if (checked.format === 'si4') next = new Scid4Reader(checked.resolved);
    else next = new PgnReader(checked.resolved);

    if (this.reader) {
      this.reader.close();
    }
    this.reader = next;
    return next.info();
  }

  info(): GameDbInfo {
    return this.reader ? this.reader.info() : { loaded: false, filePath: null, totalGames: 0 };
  }

  query(filter: GameFilter): GamePage {
    if (!this.reader) throw new PathGuardError('Aucune base de parties ouverte');
    return this.reader.query(filter);
  }

  listPlayers(query: PlayerIndexQuery): PlayerIndexPage {
    if (!this.reader) throw new PathGuardError('Aucune base de parties ouverte');
    return this.reader.listPlayers(query);
  }

  getGame(index: number): LoadedGame {
    if (!this.reader) throw new PathGuardError('Aucune base de parties ouverte');
    return this.reader.getGame(index);
  }

  pickRandom(filter: GameFilter, rng?: () => number): { summary: GameSummary; game: LoadedGame } | null {
    if (!this.reader) throw new PathGuardError('Aucune base de parties ouverte');
    const summary = this.reader.pickRandom(filter, rng);
    if (!summary) return null;
    const game = this.reader.getGame(summary.index);
    return { summary, game };
  }

  buildOpeningTree(req: HumanOpeningTreeRequest): HumanOpeningTreeResponse {
    if (!this.reader) throw new PathGuardError('Aucune base de parties ouverte');
    return buildHumanOpeningTree(this.reader, req);
  }

  extractRandomEndgame(req: ExtractDatabaseEndgameRequest, rng?: () => number): ExtractedDatabaseEndgame | null {
    if (!this.reader) throw new PathGuardError('Aucune base de parties ouverte');
    return extractRandomEndgameFromDatabase(this.reader, req, rng);
  }

  close(): void {
    if (this.reader) {
      this.reader.close();
      this.reader = null;
    }
  }
}
