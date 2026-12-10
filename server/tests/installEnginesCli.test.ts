import { describe, expect, it } from 'vitest';
import { parseInstallCliArgs } from '../src/cli/installEngines';

describe('installEngines CLI — parsing des arguments', () => {
  const defaultData = '/tmp/mychess-data';

  it('résout les profils minimal, cpu et rocm', () => {
    const min = parseInstallCliArgs(['--profile', 'minimal'], defaultData);
    expect(min.engines).toEqual(['stockfish']);
    expect(min.lc0UseRocm).toBe(false);
    expect(min.syzygy).toBe(false);

    const cpu = parseInstallCliArgs(['--profile', 'cpu', '--syzygy'], defaultData);
    expect(cpu.engines).toEqual(['stockfish', 'rodent4', 'rodent5', 'lc0']);
    expect(cpu.lc0UseRocm).toBe(false);
    expect(cpu.lc0Weights).toEqual(['maia', 't1']);
    expect(cpu.syzygy).toBe(true);

    const rocm = parseInstallCliArgs(['--profile', 'rocm'], defaultData);
    expect(rocm.engines).toEqual(['stockfish', 'rodent4', 'rodent5', 'lc0']);
    expect(rocm.lc0UseRocm).toBe(true);
    expect(rocm.lc0Weights).toEqual(['maia', 't1', 't3']);
  });

  it('accepte une liste explicite de moteurs et rejette les valeurs invalides', () => {
    const custom = parseInstallCliArgs(['--engines', 'stockfish,rodent5,stockfish'], defaultData);
    expect(custom.engines).toEqual(['stockfish', 'rodent5']);

    expect(() => parseInstallCliArgs(['--profile', 'cuda'], defaultData)).toThrow(/Profil invalide/);
    expect(() => parseInstallCliArgs(['--engines', 'komodo'], defaultData)).toThrow(/Moteur\(s\) inconnu\(s\)/);
    expect(() => parseInstallCliArgs(['--unknown'], defaultData)).toThrow(/Option inconnue/);
  });
});
