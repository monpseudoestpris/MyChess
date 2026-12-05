import fs from 'node:fs';
import path from 'node:path';
import {
  ELO_MAX, ELO_MIN, computeEloUpdate,
  type EloUpdateResult, type PuzzleProgress, type PuzzleResultInput,
} from '@rcg/shared';

const MAX_RECENT_IDS = 500;

export function defaultPuzzleProgress(): PuzzleProgress {
  return {
    filePath: null,
    rating: 1200,
    solved: 0,
    failed: 0,
    streak: 0,
    bestStreak: 0,
    recentIds: [],
  };
}

export class PuzzleStore {
  private state: PuzzleProgress;

  constructor(private readonly file: string) {
    this.state = defaultPuzzleProgress();
    if (fs.existsSync(file)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<PuzzleProgress>;
        this.state = {
          ...defaultPuzzleProgress(),
          ...(typeof parsed.filePath === 'string' ? { filePath: parsed.filePath } : {}),
          ...(typeof parsed.rating === 'number' && Number.isFinite(parsed.rating) ? { rating: Math.round(parsed.rating) } : {}),
          ...(typeof parsed.solved === 'number' && Number.isFinite(parsed.solved) ? { solved: Math.max(0, Math.round(parsed.solved)) } : {}),
          ...(typeof parsed.failed === 'number' && Number.isFinite(parsed.failed) ? { failed: Math.max(0, Math.round(parsed.failed)) } : {}),
          ...(typeof parsed.streak === 'number' && Number.isFinite(parsed.streak) ? { streak: Math.max(0, Math.round(parsed.streak)) } : {}),
          ...(typeof parsed.bestStreak === 'number' && Number.isFinite(parsed.bestStreak) ? { bestStreak: Math.max(0, Math.round(parsed.bestStreak)) } : {}),
          recentIds: Array.isArray(parsed.recentIds) ? parsed.recentIds.filter((x): x is string => typeof x === 'string').slice(0, MAX_RECENT_IDS) : [],
        };
      } catch {
        this.state = defaultPuzzleProgress();
      }
    }
  }

  get(): PuzzleProgress {
    return this.state;
  }

  setFilePath(filePath: string | null): PuzzleProgress {
    this.state.filePath = filePath;
    this.persist();
    return this.state;
  }

  update(input: { rating?: number; resetStats?: boolean }): PuzzleProgress {
    if (input.rating !== undefined) {
      if (!Number.isFinite(input.rating) || input.rating < ELO_MIN || input.rating > ELO_MAX) {
        throw new Error(`Elo invalide (${ELO_MIN}–${ELO_MAX})`);
      }
      this.state.rating = Math.round(input.rating);
    }
    if (input.resetStats) {
      this.state.solved = 0;
      this.state.failed = 0;
      this.state.streak = 0;
      this.state.bestStreak = 0;
      this.state.recentIds = [];
    }
    this.persist();
    return this.state;
  }

  recordResult(input: PuzzleResultInput): { progress: PuzzleProgress; update: EloUpdateResult } {
    const gamesPlayed = this.state.solved + this.state.failed;
    const outcome = input.solved && !input.usedHint ? 'win' : 'loss';
    const update = computeEloUpdate({
      playerElo: this.state.rating,
      opponentElo: input.puzzleRating,
      outcome,
      gamesPlayed,
    });
    this.state.rating = update.newElo;
    if (outcome === 'win') {
      this.state.solved += 1;
      this.state.streak += 1;
      if (this.state.streak > this.state.bestStreak) this.state.bestStreak = this.state.streak;
    } else {
      this.state.failed += 1;
      this.state.streak = 0;
    }
    this.state.recentIds = [
      input.puzzleId,
      ...this.state.recentIds.filter((id) => id !== input.puzzleId),
    ].slice(0, MAX_RECENT_IDS);
    this.persist();
    return { progress: this.state, update };
  }

  private persist(): void {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(this.state, null, 2));
  }
}
