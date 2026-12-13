import { describe, expect, it } from 'vitest';
import {
  ENGINE_CATALOG,
  LC0_WEIGHT_FILES,
  RODENT4_ASSETS_URL,
  STOCKFISH_RELEASE_API,
  assertAllowedDownloadUrl,
  getLc0WeightsForPacks,
  selectRodent5Asset,
  selectStockfishAsset,
} from '../src/engines/engineCatalog';
import { detectDialect } from '../src/storage/engineStore';

describe('engineCatalog', () => {
  it('expose les 4 moteurs officiels avec des URLs autorisées', () => {
    expect(ENGINE_CATALOG.map((e) => e.id)).toEqual(['stockfish', 'rodent4', 'rodent5', 'lc0']);
    expect(() => assertAllowedDownloadUrl(STOCKFISH_RELEASE_API)).not.toThrow();
    expect(() => assertAllowedDownloadUrl(RODENT4_ASSETS_URL)).not.toThrow();
    for (const w of LC0_WEIGHT_FILES) {
      expect(() => assertAllowedDownloadUrl(w.url)).not.toThrow();
    }
  });

  it('rejette les hôtes non autorisés, les IP privées et le HTTP hors FinalRodent.7z', () => {
    expect(() => assertAllowedDownloadUrl('http://127.0.0.1:3101/api/engines')).toThrow();
    expect(() => assertAllowedDownloadUrl('http://169.254.169.254/latest/meta-data')).toThrow();
    expect(() => assertAllowedDownloadUrl('https://evil.example.com/stockfish.tar.gz')).toThrow();
    expect(() => assertAllowedDownloadUrl('http://github.com/official-stockfish/Stockfish')).toThrow();
    expect(() => assertAllowedDownloadUrl('http://www.pkoziol.cal24.pl/rodent/other.7z')).toThrow();
    expect(() => assertAllowedDownloadUrl('https://user:pass@github.com/foo')).toThrow();
    expect(() => assertAllowedDownloadUrl('https://github.com:8443/foo')).toThrow();
  });

  it('sélectionne la meilleure archive Stockfish selon plateforme et arch', () => {
    const assets = [
      { name: 'stockfish-windows-x86-64-avx2.zip', browser_download_url: 'https://github.com/a' },
      { name: 'stockfish-ubuntu-x86-64-avx2.tar', browser_download_url: 'https://github.com/b' },
      { name: 'stockfish-linux-x86-64-universal.tar.gz', browser_download_url: 'https://github.com/c' },
      { name: 'stockfish-linux-arm64-universal.tar.gz', browser_download_url: 'https://github.com/d' },
    ];
    expect(selectStockfishAsset(assets, 'linux', 'x64')?.name).toBe('stockfish-linux-x86-64-universal.tar.gz');
    expect(selectStockfishAsset(assets, 'linux', 'arm64')?.name).toBe('stockfish-linux-arm64-universal.tar.gz');
  });

  it('sélectionne la release Linux Rodent V et filtre les packs de poids Lc0', () => {
    const assets = [
      { name: 'rodent-v-windows-amd64.zip', browser_download_url: 'https://github.com/w' },
      { name: 'rodent-v-linux-amd64.tar.gz', browser_download_url: 'https://github.com/l' },
    ];
    expect(selectRodent5Asset(assets, 'linux', 'x64')?.name).toBe('rodent-v-linux-amd64.tar.gz');
    expect(selectRodent5Asset([{ name: 'release-1-2.zip', browser_download_url: 'https://github.com/r' }], 'linux', 'x64')?.name).toBe('release-1-2.zip');
    expect(selectRodent5Asset([{ name: 'release-1-2.zip', browser_download_url: 'https://github.com/r' }], 'linux', 'arm64')).toBeUndefined();
    expect(selectRodent5Asset([{ name: 'rodent-v-windows-amd64.zip', browser_download_url: 'https://github.com/w' }], 'linux', 'x64')).toBeUndefined();
    expect(getLc0WeightsForPacks(['maia'])).toHaveLength(9);
    expect(getLc0WeightsForPacks(['t1', 't3'])).toHaveLength(2);
    expect(getLc0WeightsForPacks(['maia', 't1', 't3'])).toHaveLength(11);
  });

  it('détecte le dialecte lc0', () => {
    expect(detectDialect('Lc0 v0.32.1')).toBe('lc0');
    expect(detectDialect('Leela Chess Zero', '/usr/local/bin/lc0')).toBe('lc0');
  });
});
