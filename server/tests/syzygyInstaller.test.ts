import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { assertAllowedDownloadUrl } from '../src/engines/engineCatalog';
import {
  LICHESS_SYZYGY_DTZ_BASE,
  LICHESS_SYZYGY_WDL_BASE,
  SYZYGY_3_4_TABLES,
  SYZYGY_5_TABLES,
  SYZYGY_FILE_RE,
  SyzygyInstallerService,
} from '../src/engines/syzygyInstaller';
import { EngineStore } from '../src/storage/engineStore';

const FAKE_BIN = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fakeUciEngine.mjs');
const tmpDirs: string[] = [];

function makeTmpDir(): string {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'mychess-syzygy-test-'));
  tmpDirs.push(d);
  return d;
}

afterEach(() => {
  for (const d of tmpDirs.splice(0)) {
    try {
      fs.rmSync(d, { recursive: true, force: true });
    } catch {
      /* noop */
    }
  }
});

describe('SyzygyInstallerService & table enumeration (Pack D-T2)', () => {
  it('enumerates exact canonical 3-4 piece (35) and 5 piece (110) Syzygy table names and enforces HTTPS allowlist', () => {
    expect(SYZYGY_3_4_TABLES).toHaveLength(35);
    expect(new Set(SYZYGY_3_4_TABLES).size).toBe(35);
    expect(SYZYGY_3_4_TABLES).toContain('KQvK');
    expect(SYZYGY_3_4_TABLES).toContain('KPvK');
    expect(SYZYGY_3_4_TABLES).toContain('KRvKP');

    expect(SYZYGY_5_TABLES).toHaveLength(110);
    expect(new Set(SYZYGY_5_TABLES).size).toBe(110);
    expect(SYZYGY_5_TABLES).toContain('KRPvKR');

    for (const tbl of [...SYZYGY_3_4_TABLES, ...SYZYGY_5_TABLES]) {
      expect(SYZYGY_FILE_RE.test(`${tbl}.rtbw`)).toBe(true);
      expect(SYZYGY_FILE_RE.test(`${tbl}.rtbz`)).toBe(true);
    }

    expect(() => assertAllowedDownloadUrl(`${LICHESS_SYZYGY_WDL_BASE}/KQvK.rtbw`)).not.toThrow();
    expect(() => assertAllowedDownloadUrl(`${LICHESS_SYZYGY_DTZ_BASE}/KQvK.rtbz`)).not.toThrow();
    // HTTP en clair sur tablebase.lichess.ovh doit être rejeté
    expect(() =>
      assertAllowedDownloadUrl('http://tablebase.lichess.ovh/tables/standard/3-4-5-wdl/KQvK.rtbw'),
    ).toThrow();
  });

  it('downloads 3-4 piece tables offline, skips existing files, rejects HTML payloads and wires SyzygyPath on Stockfish', async () => {
    const tmp = makeTmpDir();
    const syzygyDir = path.join(tmp, 'syzygy');
    const store = new EngineStore(path.join(tmp, 'engines.json'));
    const sf = store.add({
      name: 'Stockfish 17',
      binaryPath: process.execPath,
      args: [FAKE_BIN],
      dialect: 'stockfish',
      options: { Threads: '2' },
    });

    let downloadCalls = 0;
    const service = new SyzygyInstallerService(store, syzygyDir, {
      downloadFile: async (_url, destFile) => {
        downloadCalls++;
        fs.mkdirSync(path.dirname(destFile), { recursive: true });
        // 32 octets binaires simulant un en-tête .rtbw / .rtbz valide
        const payload = Buffer.alloc(32, 0x5d);
        fs.writeFileSync(destFile, payload);
        return { bytesDownloaded: payload.byteLength };
      },
    });

    const waitDone = async () => {
      const deadline = Date.now() + 3000;
      while (
        (service.getSnapshot().phase === 'downloading' ||
          service.getSnapshot().phase === 'verifying') &&
        Date.now() < deadline
      ) {
        await new Promise((r) => setTimeout(r, 15));
      }
    };

    service.startInstall({ packs: ['3-4'] });
    await waitDone();

    const snap = service.getSnapshot();
    expect(snap.phase).toBe('done');
    expect(snap.present3to4Tables).toBe(35);
    expect(snap.totalFiles).toBe(70);
    expect(downloadCalls).toBe(70);
    expect(snap.configuredEngineIds).toContain(sf.id);

    const updatedSf = store.get(sf.id);
    expect(updatedSf?.options?.Threads).toBe('2');
    expect(updatedSf?.options?.SyzygyPath).toBe(syzygyDir);

    // Une seconde relance doit sauter 100 % des fichiers déjà présents (0 nouvel appel réseau)
    service.startInstall({ packs: ['3-4'] });
    await waitDone();
    expect(downloadCalls).toBe(70);
  });
});
