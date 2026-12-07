import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  ELO_MAX, ELO_MIN, computeEloUpdate,
  type CompetitionMatchRecord, type CompetitionOutcome, type EloUpdateResult, type MatchMode, type PlayerProfile,
} from '@rcg/shared';

const MAX_HISTORY = 200;
const MAX_PGN_LENGTH = 16_384;

export function defaultProfile(): PlayerProfile {
  return { name: 'Joueur', initialElo: 1200, elo: 1200, gamesPlayed: 0, wins: 0, draws: 0, losses: 0, history: [], duels: {} };
}

export interface UpdateProfileInput {
  name?: string;
  elo?: number;
  resetHistory?: boolean;
}

export interface RecordMatchInput {
  opponentName: string;
  opponentElo: number;
  engineId: string;
  personality?: string;
  playerColor: 'w' | 'b';
  result: '1-0' | '0-1' | '1/2-1/2';
  outcome: CompetitionOutcome;
  mode?: MatchMode;
  movesCount?: number;
  openingName?: string;
  pgn?: string;
}

export class ProfileStore {
  private profile: PlayerProfile;

  constructor(private readonly file: string) {
    this.profile = defaultProfile();
    if (fs.existsSync(file)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<PlayerProfile>;
        if (typeof parsed.elo === 'number' && Number.isFinite(parsed.elo)) {
          this.profile = {
            ...defaultProfile(),
            ...parsed,
            history: Array.isArray(parsed.history) ? parsed.history : [],
            duels: parsed.duels && typeof parsed.duels === 'object' ? parsed.duels : {},
          };
        }
      } catch {
        this.profile = defaultProfile();
      }
    }
  }

  get(): PlayerProfile {
    return this.profile;
  }

  update(input: UpdateProfileInput): PlayerProfile {
    if (input.name !== undefined) {
      const trimmed = input.name.trim();
      if (!trimmed || trimmed.length > 40) throw new Error('Nom de profil invalide (1–40 caractères)');
      this.profile.name = trimmed;
    }
    if (input.elo !== undefined) {
      if (!Number.isFinite(input.elo) || input.elo < ELO_MIN || input.elo > ELO_MAX) {
        throw new Error(`Elo invalide (${ELO_MIN}–${ELO_MAX})`);
      }
      const rounded = Math.round(input.elo);
      this.profile.initialElo = rounded;
      this.profile.elo = rounded;
    }
    if (input.resetHistory) {
      this.profile.gamesPlayed = 0;
      this.profile.wins = 0;
      this.profile.draws = 0;
      this.profile.losses = 0;
      this.profile.history = [];
    }
    this.persist();
    return this.profile;
  }

  recordMatch(input: RecordMatchInput): { profile: PlayerProfile; update: EloUpdateResult; record: CompetitionMatchRecord } {
    const eloBefore = this.profile.elo;
    const update = computeEloUpdate({
      playerElo: eloBefore,
      opponentElo: input.opponentElo,
      outcome: input.outcome,
      gamesPlayed: this.profile.gamesPlayed,
    });
    const record: CompetitionMatchRecord = {
      id: randomUUID(),
      dateIso: new Date().toISOString(),
      opponentName: input.opponentName,
      opponentElo: input.opponentElo,
      engineId: input.engineId,
      ...(input.personality ? { personality: input.personality } : {}),
      playerColor: input.playerColor,
      result: input.result,
      outcome: input.outcome,
      eloBefore,
      eloAfter: update.newElo,
      eloDelta: update.delta,
      ...(input.mode ? { mode: input.mode } : {}),
      ...(input.movesCount !== undefined ? { movesCount: Math.max(0, Math.round(input.movesCount)) } : {}),
      ...(input.openingName ? { openingName: input.openingName.trim().slice(0, 120) } : {}),
      ...(input.pgn ? { pgn: input.pgn.slice(0, MAX_PGN_LENGTH) } : {}),
    };
    this.profile.elo = update.newElo;
    this.profile.gamesPlayed += 1;
    if (input.outcome === 'win') this.profile.wins += 1;
    else if (input.outcome === 'draw') this.profile.draws += 1;
    else this.profile.losses += 1;
    this.profile.history = [record, ...this.profile.history].slice(0, MAX_HISTORY);
    this.persist();
    return { profile: this.profile, update, record };
  }

  recordPersonalityDuel(personalityId: string, outcome: CompetitionOutcome): PlayerProfile {
    const duels = this.profile.duels ?? {};
    const cur = duels[personalityId] ?? { wins: 0, draws: 0, losses: 0, lastPlayedIso: '' };
    const next = {
      wins: cur.wins + (outcome === 'win' ? 1 : 0),
      draws: cur.draws + (outcome === 'draw' ? 1 : 0),
      losses: cur.losses + (outcome === 'loss' ? 1 : 0),
      lastPlayedIso: new Date().toISOString(),
    };
    this.profile.duels = { ...duels, [personalityId]: next };
    this.persist();
    return this.profile;
  }

  private persist(): void {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(this.profile, null, 2));
  }
}
