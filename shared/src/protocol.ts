import type { EngineRole, GoParams, UciInfoLine } from './uci';

export type ClientMessage =
  | { type: 'engine.start'; role: EngineRole; engineId: string; options: Record<string, string>; personality?: string; personalityText?: string; targetElo?: number; bookPath?: string }
  | { type: 'engine.stop'; role: EngineRole }
  | { type: 'engine.go'; role: EngineRole; fen: string; moves: string[]; go: GoParams }
  | { type: 'engine.halt'; role: EngineRole }
  | { type: 'analysis.start'; fen: string; moves: string[]; multipv: number }
  | { type: 'analysis.stop' };

export type ServerMessage =
  | { type: 'engine.ready'; role: EngineRole; name: string }
  | { type: 'engine.info'; role: EngineRole; info: UciInfoLine }
  | { type: 'engine.bestmove'; role: EngineRole; move: string; ponder?: string }
  | { type: 'engine.log'; role: EngineRole; direction: 'in' | 'out'; line: string }
  | { type: 'engine.error'; role: EngineRole; message: string }
  | { type: 'engine.exit'; role: EngineRole };
