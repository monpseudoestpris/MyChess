import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Chess } from 'chess.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC_DIR = path.join(ROOT, 'vendor', 'chess-openings');
const OUT_FILE = path.join(ROOT, 'web', 'public', 'openings', 'eco.json');
const VOLUMES = ['a.tsv', 'b.tsv', 'c.tsv', 'd.tsv', 'e.tsv'];

function fenKey(fen) {
  return fen.split(' ').slice(0, 4).join(' ');
}

function build() {
  const seen = new Set();
  const entries = [];
  let skipped = 0;

  for (const file of VOLUMES) {
    const full = path.join(SRC_DIR, file);
    const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/);
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      if (!line) continue;
      const parts = line.split('\t');
      if (parts.length < 3) { skipped++; continue; }
      const [eco, name, pgn] = parts;
      if (!eco || !name || !pgn) { skipped++; continue; }
      const chess = new Chess();
      try {
        chess.loadPgn(pgn);
      } catch {
        skipped++;
        continue;
      }
      const key = fenKey(chess.fen());
      if (seen.has(key)) continue;
      seen.add(key);
      const uci = chess.history({ verbose: true }).map((m) => `${m.from}${m.to}${m.promotion ?? ''}`).join(' ');
      entries.push([key, eco, name, pgn, uci]);
    }
  }

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(entries));
  const kb = (fs.statSync(OUT_FILE).size / 1024).toFixed(1);
  console.log(`Generated ${OUT_FILE}: ${entries.length} openings (${kb} KB, ${skipped} skipped)`);
}

build();
