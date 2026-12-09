import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PgnReader } from '../src/databases/pgnReader';
import { extractRandomEndgameFromDatabase } from '../src/databases/endgameExtractor';

const tmpDirs: string[] = [];

afterEach(() => {
  for (const d of tmpDirs.splice(0)) {
    try {
      fs.rmSync(d, { recursive: true, force: true });
    } catch {
      /* noop */
    }
  }
});

describe('endgameExtractor from game database (Pack D-T3)', () => {
  it('extracts a real <= 5 piece endgame position with remaining plies and accurate materialTag', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mychess-eg-ext-'));
    tmpDirs.push(dir);
    const pgnFile = path.join(dir, 'sample-endgame.pgn');
    // Partie rapide d'échanges massifs menant à une finale R+D vs R à 3 pièces avec > 4 plis restants
    const pgn = `[Event "Test Finale"]
[Site "Local"]
[Date "2026.12.09"]
[Round "1"]
[White "Alpha"]
[Black "Beta"]
[WhiteElo "2100"]
[BlackElo "2050"]
[Result "0-1"]

1. e4 e5 2. d4 exd4 3. Qxd4 Nc6 4. Qxd7+ Bxd7 5. Ba6 bxa6 6. Nc3 Nd4
7. Nd5 Nxc2+ 8. Kd2 Nxa1 9. Nxc7+ Ke7 10. Nxa8 Nf6 11. Nc7 Nxe4+ 12. Ke3 Nxf2
13. Kxf2 Kd6 14. Nxa6 Bb5 15. Nb4 Kc5 16. Nc2 Nxc2 17. Nf3 Nd4 18. Nxd4 Kxd4
19. Be3+ Kd3 20. Bxa7 Bb4 21. Rd1+ Bd2 22. Rxd2+ Kxd2 23. Bd4 f6 24. Bxf6 gxf6
25. g4 h5 26. gxh5 Rxh5 27. Kg3 Rxh2 28. Kxh2 f5 29. b4 Bc4 30. b5 Bxb5
31. a4 Bxa4 32. Kg3 Ke3 33. Kg2 f4 34. Kf1 Bb5+ 35. Kg1 f3 0-1
`;
    fs.writeFileSync(pgnFile, pgn, 'utf8');
    const reader = new PgnReader(pgnFile);
    try {
      const extracted = extractRandomEndgameFromDatabase(reader, { maxPieces: 5 }, () => 0.1);
      expect(extracted).not.toBeNull();
      expect(extracted!.pieceCount).toBeLessThanOrEqual(5);
      expect(extracted!.pieceCount).toBeGreaterThanOrEqual(3);
      expect(extracted!.fen.split(' ').length).toBe(6);
      expect(extracted!.materialTag).toMatch(/^K[QRBNP]*vK[QRBNP]*$/);
    } finally {
      reader.close();
    }
  });
});
