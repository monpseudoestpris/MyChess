/** Sons de coups synthétisés (Web Audio) : aucun fichier audio ni dépendance. */
export type MoveSoundKind = 'move' | 'capture' | 'check';

const MUTE_KEY = 'rcg.sound.muted';
let ctx: AudioContext | null = null;

export function isSoundMuted(): boolean {
  try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; }
}

export function setSoundMuted(muted: boolean): void {
  try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch { /* stockage indisponible */ }
}

/** Petit « toc » de bois : bruit filtré à décroissance rapide + corps grave. */
function knock(ac: AudioContext, at: number, freq: number, gain: number): void {
  const len = Math.floor(ac.sampleRate * 0.08);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
  const noise = ac.createBufferSource();
  noise.buffer = buf;
  const bp = ac.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = freq * 4;
  bp.Q.value = 1.2;
  const ng = ac.createGain();
  ng.gain.value = gain;
  noise.connect(bp).connect(ng).connect(ac.destination);
  noise.start(at);

  const osc = ac.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, at);
  osc.frequency.exponentialRampToValueAtTime(freq * 0.6, at + 0.09);
  const og = ac.createGain();
  og.gain.setValueAtTime(gain * 0.9, at);
  og.gain.exponentialRampToValueAtTime(0.001, at + 0.1);
  osc.connect(og).connect(ac.destination);
  osc.start(at);
  osc.stop(at + 0.11);
}

export function playMoveSound(kind: MoveSoundKind): void {
  if (isSoundMuted() || typeof AudioContext === 'undefined') return;
  ctx ??= new AudioContext();
  const ac = ctx;
  if (ac.state === 'suspended') void ac.resume();
  const t = ac.currentTime + 0.005;
  if (kind === 'move') knock(ac, t, 220, 0.5);
  else if (kind === 'capture') { knock(ac, t, 180, 0.6); knock(ac, t + 0.05, 260, 0.45); }
  else { knock(ac, t, 220, 0.5); knock(ac, t + 0.09, 330, 0.4); }
}

/** Nombre de pièces dans le champ placement d'une FEN. */
export function countFenPieces(fen: string): number {
  return ((fen.split(' ')[0] ?? '').match(/[a-zA-Z]/g) ?? []).length;
}
