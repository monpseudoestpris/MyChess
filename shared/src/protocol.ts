import type { PlyEval, ReviewPresetId } from './review';
import type { EngineRole, GoParams, UciInfoLine } from './uci';

export type ClientMessage =
  | { type: 'engine.start'; role: EngineRole; engineId: string; options: Record<string, string>; personality?: string; personalityText?: string; targetElo?: number; overrideOfficialElo?: boolean; bookPath?: string }
  | { type: 'engine.stop'; role: EngineRole }
  | { type: 'engine.go'; role: EngineRole; fen: string; moves: string[]; go: GoParams }
  | { type: 'engine.halt'; role: EngineRole }
  | { type: 'analysis.start'; fen: string; moves: string[]; multipv: number }
  | { type: 'analysis.stop' }
  | { type: 'review.start'; reviewId: string; engineId: string; startFen: string; moves: string[]; preset: ReviewPresetId; timePerPlyMs?: number; multipv?: number; personality?: string; slot?: 'primary' | 'style' }
  | { type: 'review.stop'; reviewId?: string };

export type ServerMessage =
  | { type: 'engine.ready'; role: EngineRole; name: string }
  | { type: 'engine.info'; role: EngineRole; info: UciInfoLine }
  | { type: 'engine.bestmove'; role: EngineRole; move: string; ponder?: string }
  | { type: 'engine.log'; role: EngineRole; direction: 'in' | 'out'; line: string }
  | { type: 'engine.error'; role: EngineRole; message: string }
  | { type: 'engine.exit'; role: EngineRole }
  | { type: 'review.started'; reviewId: string; engineName: string; totalPlies: number; preset: ReviewPresetId; timePerPlyMs?: number; multipv?: number }
  | { type: 'review.ply'; reviewId: string; plyEval: PlyEval; completed: number; total: number }
  | { type: 'review.done'; reviewId: string; cancelled: boolean; completed: number; total: number }
  | { type: 'review.error'; reviewId: string; message: string };
