#!/usr/bin/env node
// Faux moteur UCI déterministe pour les tests.
import readline from 'node:readline';

const rl = readline.createInterface({ input: process.stdin });
const out = (s) => process.stdout.write(s + '\n');
let searching = false;
let timer = null;
let showWdl = false;

rl.on('line', (line) => {
  const [cmd, ...rest] = line.trim().split(/\s+/);
  if (cmd === 'uci') {
    out('id name FakeEngine 1.0');
    out('id author Test');
    out('option name Hash type spin default 16 min 1 max 1024');
    out('option name OwnAttack type spin default 100 min 0 max 500');
    out('option name PersonalityFile type string default default.txt');
    out('option name UCI_LimitStrength type check default false');
    out('option name UCI_ShowWDL type check default false');
    out('option name Style type combo default Normal var Solid var Normal var Wild');
    out('uciok');
  } else if (cmd === 'isready') out('readyok');
  else if (cmd === 'setoption') {
    const joined = rest.join(' ');
    if (/^name UCI_ShowWDL value true$/i.test(joined)) showWdl = true;
    else if (/^name UCI_ShowWDL value false$/i.test(joined)) showWdl = false;
    out('info string option ' + joined);
  }
  else if (cmd === 'go') {
    searching = true;
    const wdlPart = showWdl ? ' wdl 530 420 50' : '';
    out(`info depth 1 multipv 1 score cp 20${wdlPart} nodes 100 nps 1000 time 10 pv e2e4 e7e5`);
    if (!rest.includes('infinite')) {
      timer = setTimeout(() => { searching = false; out('bestmove e2e4 ponder e7e5'); }, 30);
    }
  } else if (cmd === 'stop') {
    if (searching) { clearTimeout(timer); searching = false; out('bestmove e2e4'); }
  } else if (cmd === 'quit') process.exit(0);
});
