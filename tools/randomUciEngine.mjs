#!/usr/bin/env node
// Moteur UCI de démonstration : joue un coup légal aléatoire. Sert aux tests manuels / e2e.
import readline from 'node:readline';
import { Chess } from 'chess.js';

const out = (s) => process.stdout.write(s + '\n');
let chess = new Chess();
let searchTimer = null;

const rl = readline.createInterface({ input: process.stdin });
rl.on('line', (line) => {
  const [cmd, ...rest] = line.trim().split(/\s+/);
  if (cmd === 'uci') {
    out('id name RandomMover 1.0');
    out('id author RCG');
    out('option name Hash type spin default 16 min 1 max 1024');
    out('option name MultiPV type spin default 1 min 1 max 8');
    out('option name OwnAttack type spin default 100 min 0 max 500');
    out('option name OppAttack type spin default 100 min 0 max 500');
    out('option name UCI_LimitStrength type check default false');
    out('option name UCI_Elo type spin default 1500 min 800 max 2800');
    out('uciok');
  } else if (cmd === 'isready') out('readyok');
  else if (cmd === 'ucinewgame') chess = new Chess();
  else if (cmd === 'position') {
    const mi = rest.indexOf('moves');
    chess = rest[0] === 'fen' ? new Chess(rest.slice(1, mi < 0 ? undefined : mi).join(' ')) : new Chess();
    if (mi >= 0) for (const m of rest.slice(mi + 1)) chess.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
  } else if (cmd === 'go') {
    const moves = chess.moves({ verbose: true });
    if (!moves.length) { out('bestmove 0000'); return; }
    const emit = (n) => moves.slice(0, n).forEach((m, i) =>
      out(`info depth 8 multipv ${i + 1} score cp ${(i === 0 ? 25 : -10 * i)} nodes 1000 nps 50000 time 20 pv ${m.from}${m.to}${m.promotion ?? ''}`));
    emit(3);
    if (rest.includes('infinite')) return; // attend stop
    const mv = moves[Math.floor(Math.random() * moves.length)];
    searchTimer = setTimeout(() => out(`bestmove ${mv.from}${mv.to}${mv.promotion ?? ''}`), 300);
  } else if (cmd === 'stop') {
    clearTimeout(searchTimer);
    const moves = chess.moves({ verbose: true });
    const mv = moves[0];
    if (mv) out(`bestmove ${mv.from}${mv.to}${mv.promotion ?? ''}`);
  } else if (cmd === 'quit') process.exit(0);
});
