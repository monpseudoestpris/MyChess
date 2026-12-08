import type { GoParams, UciIdentity, UciInfoLine, UciOption, UciOptionType } from '@rcg/shared';

export type UciLine =
  | { kind: 'id'; identity: UciIdentity }
  | { kind: 'option'; option: UciOption }
  | { kind: 'uciok' }
  | { kind: 'readyok' }
  | { kind: 'info'; info: UciInfoLine }
  | { kind: 'bestmove'; move: string; ponder?: string }
  | { kind: 'other'; text: string };

/** Rejette tout caractère de contrôle pouvant injecter une seconde commande UCI. */
export function sanitizeUciCommand(cmd: string): string {
  if (/[\r\n\0]/.test(cmd)) throw new Error('Commande UCI invalide : saut de ligne interdit');
  if (cmd.length > 4096) throw new Error('Commande UCI trop longue');
  return cmd;
}

const OPTION_TYPES: ReadonlySet<string> = new Set(['check', 'spin', 'combo', 'button', 'string']);
const OPTION_KEYS = ['type', 'default', 'min', 'max', 'var'] as const;

function parseOption(rest: string[]): UciOption | null {
  // rest: tokens after "option"; expects "name <words...> type <t> ..."
  if (rest[0] !== 'name') return null;
  const typeIdx = rest.indexOf('type');
  if (typeIdx < 2) return null;
  const name = rest.slice(1, typeIdx).join(' ');
  const type = rest[typeIdx + 1];
  if (!type || !OPTION_TYPES.has(type)) return null;
  const option: UciOption = { name, type: type as UciOptionType };
  const vars: string[] = [];
  let i = typeIdx + 2;
  while (i < rest.length) {
    const key = rest[i];
    if (key === 'var' || key === 'default' || key === 'min' || key === 'max') {
      let j = i + 1;
      while (j < rest.length && !(OPTION_KEYS as readonly string[]).includes(rest[j] as string)) j++;
      const val = rest.slice(i + 1, j).join(' ');
      if (key === 'var') vars.push(val);
      else if (key === 'default') option.default = val;
      else {
        const n = Number(val);
        if (Number.isFinite(n)) option[key] = n;
      }
      i = j;
    } else i++;
  }
  if (vars.length) option.vars = vars;
  return option;
}

function parseInfo(tokens: string[]): UciInfoLine {
  const info: UciInfoLine = {};
  const num = (s: string | undefined): number | undefined => {
    const n = Number(s);
    return s !== undefined && Number.isFinite(n) ? n : undefined;
  };
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    switch (t) {
      case 'depth': { const v = num(tokens[++i]); if (v !== undefined) info.depth = v; break; }
      case 'seldepth': { const v = num(tokens[++i]); if (v !== undefined) info.seldepth = v; break; }
      case 'multipv': { const v = num(tokens[++i]); if (v !== undefined) info.multipv = v; break; }
      case 'nodes': { const v = num(tokens[++i]); if (v !== undefined) info.nodes = v; break; }
      case 'nps': { const v = num(tokens[++i]); if (v !== undefined) info.nps = v; break; }
      case 'time': { const v = num(tokens[++i]); if (v !== undefined) info.timeMs = v; break; }
      case 'score': {
        const kind = tokens[++i];
        const v = num(tokens[++i]);
        if ((kind === 'cp' || kind === 'mate') && v !== undefined) {
          info.score = { kind, value: v };
          const next = tokens[i + 1];
          if (next === 'lowerbound') { info.score.bound = 'lower'; i++; }
          else if (next === 'upperbound') { info.score.bound = 'upper'; i++; }
        }
        break;
      }
      case 'wdl': {
        const w = num(tokens[++i]);
        const d = num(tokens[++i]);
        const l = num(tokens[++i]);
        if (w !== undefined && d !== undefined && l !== undefined) info.wdl = [w, d, l];
        break;
      }
      case 'pv':
        info.pv = tokens.slice(i + 1);
        i = tokens.length;
        break;
      case 'string':
        i = tokens.length;
        break;
      default:
    }
  }
  return info;
}

export function parseUciLine(raw: string): UciLine {
  const text = raw.trim();
  const tokens = text.split(/\s+/);
  const head = tokens[0];
  switch (head) {
    case 'uciok': return { kind: 'uciok' };
    case 'readyok': return { kind: 'readyok' };
    case 'id': {
      const field = tokens[1];
      const value = tokens.slice(2).join(' ');
      if (field === 'name') return { kind: 'id', identity: { name: value } };
      if (field === 'author') return { kind: 'id', identity: { author: value } };
      return { kind: 'other', text };
    }
    case 'option': {
      const option = parseOption(tokens.slice(1));
      return option ? { kind: 'option', option } : { kind: 'other', text };
    }
    case 'info': return { kind: 'info', info: parseInfo(tokens.slice(1)) };
    case 'bestmove': {
      const move = tokens[1];
      if (!move) return { kind: 'other', text };
      const pIdx = tokens.indexOf('ponder');
      const ponder = pIdx >= 0 ? tokens[pIdx + 1] : undefined;
      return ponder ? { kind: 'bestmove', move, ponder } : { kind: 'bestmove', move };
    }
    default: return { kind: 'other', text };
  }
}

const MOVE_RE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const FEN_RE = /^[1-8pnbrqkPNBRQK/]+ [wb] [KQkq-]+ (-|[a-h][36]) \d+ \d+$/;

export function buildPositionCommand(fen: string, moves: string[]): string {
  const base = fen === 'startpos' ? 'position startpos' : (() => {
    if (!FEN_RE.test(fen)) throw new Error('FEN invalide');
    return `position fen ${fen}`;
  })();
  for (const m of moves) if (!MOVE_RE.test(m)) throw new Error(`Coup UCI invalide : ${m}`);
  return moves.length ? `${base} moves ${moves.join(' ')}` : base;
}

export function buildGoCommand(go: GoParams): string {
  const parts = ['go'];
  const add = (k: string, v: number | undefined) => {
    if (v !== undefined) {
      if (!Number.isFinite(v) || v < 0) throw new Error(`Paramètre go invalide : ${k}`);
      parts.push(k, String(Math.floor(v)));
    }
  };
  add('wtime', go.wtime); add('btime', go.btime); add('winc', go.winc); add('binc', go.binc);
  add('movetime', go.movetime); add('depth', go.depth); add('nodes', go.nodes);
  if (go.infinite) parts.push('infinite');
  return parts.join(' ');
}
