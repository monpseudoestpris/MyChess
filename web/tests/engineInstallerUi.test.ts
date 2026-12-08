import { describe, expect, it } from 'vitest';
import type { EngineCatalogEntry, SystemToolStatus } from '@rcg/shared';
import { formatBytes, getMissingTools, isJobActive } from '../src/state/useEngineInstaller';

const TOOLS: SystemToolStatus = {
  tar: true,
  unzip: true,
  sevenZip: false,
  git: true,
  gpp: true,
  make: true,
  go: true,
  meson: false,
  ninja: false,
  pkgConfig: true,
  openblas: true,
  zlib: true,
  dnnl: false,
  rocmToolkit: false,
  systemLc0Path: '/usr/local/bin/lc0',
};

describe('useEngineInstaller helpers', () => {
  it('formate correctement les tailles en octets/Ko/Mo/Go', () => {
    expect(formatBytes(undefined)).toBe('');
    expect(formatBytes(512)).toBe('512 o');
    expect(formatBytes(2048)).toBe('2.0 Ko');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 Mo');
    expect(formatBytes(2 * 1024 * 1024 * 1024)).toBe('2.00 Go');
  });

  it('distingue les phases actives des phases terminales', () => {
    expect(isJobActive('resolving')).toBe(true);
    expect(isJobActive('downloading')).toBe(true);
    expect(isJobActive('extracting')).toBe(true);
    expect(isJobActive('building')).toBe(true);
    expect(isJobActive('verifying')).toBe(true);
    expect(isJobActive('idle')).toBe(false);
    expect(isJobActive('done')).toBe(false);
    expect(isJobActive('error')).toBe(false);
    expect(isJobActive('cancelled')).toBe(false);
  });

  it('détecte les outils manquants et autorise Lc0 si le binaire système est réutilisé', () => {
    const rodent4: EngineCatalogEntry = {
      id: 'rodent4',
      name: 'Rodent IV',
      dialect: 'rodent4',
      summary: '',
      homepageUrl: '',
      installMethod: 'archive-and-build',
      requiredTools: ['sevenZip', 'tar', 'gpp', 'make'],
    };
    expect(getMissingTools(rodent4, TOOLS)).toEqual(['7z / 7za']);

    const lc0: EngineCatalogEntry = {
      id: 'lc0',
      name: 'Lc0',
      dialect: 'lc0',
      summary: '',
      homepageUrl: '',
      installMethod: 'source-build',
      requiredTools: ['git', 'meson', 'ninja', 'dnnl'],
    };
    expect(getMissingTools(lc0, TOOLS, false)).toEqual(['meson', 'ninja', 'libdnnl-dev']);
    expect(getMissingTools(lc0, TOOLS, true)).toEqual([]);
  });
});
