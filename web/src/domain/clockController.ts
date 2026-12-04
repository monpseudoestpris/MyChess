export interface ClockConfig {
  baseMs: number;
  incrementMs: number;
}

export interface ClockState {
  w: number;
  b: number;
  running: 'w' | 'b' | null;
  /** horodatage du dernier démarrage (ms) */
  since: number | null;
}

export const initClock = (c: ClockConfig): ClockState => ({ w: c.baseMs, b: c.baseMs, running: null, since: null });

/** Temps restant courant d'un camp, en tenant compte du temps écoulé si l'horloge tourne. */
export function remaining(s: ClockState, side: 'w' | 'b', now: number): number {
  const base = s[side];
  if (s.running === side && s.since !== null) return Math.max(0, base - (now - s.since));
  return base;
}

export function start(s: ClockState, side: 'w' | 'b', now: number): ClockState {
  return { ...s, running: side, since: now };
}

export function pause(s: ClockState, now: number): ClockState {
  if (!s.running) return s;
  return { ...s, [s.running]: remaining(s, s.running, now), running: null, since: null };
}

/** Le camp qui vient de jouer ajoute l'incrément, l'autre démarre. */
export function press(s: ClockState, mover: 'w' | 'b', cfg: ClockConfig, now: number): ClockState {
  const left = remaining(s, mover, now) + cfg.incrementMs;
  const other = mover === 'w' ? 'b' : 'w';
  return { ...s, [mover]: left, running: other, since: now };
}

export function flagged(s: ClockState, now: number): 'w' | 'b' | null {
  if (s.running && remaining(s, s.running, now) <= 0) return s.running;
  return null;
}

export function formatClock(ms: number): string {
  const t = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(t / 60);
  const sec = t % 60;
  if (ms < 10_000 && ms > 0) return `0:${(ms / 1000).toFixed(1).padStart(4, '0')}`;
  return `${m}:${String(sec).padStart(2, '0')}`;
}
