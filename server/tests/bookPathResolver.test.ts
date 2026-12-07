import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { isBookOptionName, resolveEngineBookOptionValue } from '../src/match/bookPathResolver';

const tmpDirs: string[] = [];

function createFixture(): { r4Bin: string; r5Bin: string } {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mychess-books-'));
  tmpDirs.push(root);

  const r4Dir = path.join(root, 'rodent-iv');
  fs.mkdirSync(path.join(r4Dir, 'books', 'players'), { recursive: true });
  fs.mkdirSync(path.join(r4Dir, 'books', 'guide'), { recursive: true });
  fs.writeFileSync(path.join(r4Dir, 'books', 'players', 'ph-spassky2.bin'), '');
  fs.writeFileSync(path.join(r4Dir, 'books', 'players', 'petrosian.bin'), '');
  fs.writeFileSync(path.join(r4Dir, 'books', 'guide', 'Strangler.bin'), '');
  fs.writeFileSync(path.join(r4Dir, 'books', 'guide.bin'), '');

  const r5Dir = path.join(root, 'rodent-v');
  fs.mkdirSync(path.join(r5Dir, 'books'), { recursive: true });
  fs.writeFileSync(path.join(r5Dir, 'books', 'ph-tal2.bin'), '');

  return {
    r4Bin: path.join(r4Dir, 'rodent-iv'),
    r5Bin: path.join(r5Dir, 'rodent-v'),
  };
}

afterEach(() => {
  while (tmpDirs.length > 0) {
    const dir = tmpDirs.pop() as string;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('bookPathResolver', () => {
  it('reconnaît les options UCI de livres Rodent IV/V et ignore les autres', () => {
    expect(isBookOptionName('GuideBookFile')).toBe(true);
    expect(isBookOptionName('MainBookFile')).toBe(true);
    expect(isBookOptionName('guideBookPath')).toBe(true);
    expect(isBookOptionName('mainBookPath')).toBe(true);
    expect(isBookOptionName('GuideBook')).toBe(true);
    expect(isBookOptionName('MainBook')).toBe(true);
    expect(isBookOptionName('BookFile')).toBe(true);
    expect(isBookOptionName('UseBook')).toBe(false);
    expect(isBookOptionName('OwnAttack')).toBe(false);
  });

  it('conserve les chemins exacts existants sous Rodent IV', () => {
    const { r4Bin } = createFixture();
    expect(resolveEngineBookOptionValue(r4Bin, 'rodent4', 'players/petrosian.bin')).toBe('players/petrosian.bin');
  });

  it('corrige tirets/underscores, casse Linux et repli racine books/ sous Rodent IV', () => {
    const { r4Bin } = createFixture();
    expect(resolveEngineBookOptionValue(r4Bin, 'rodent4', 'players/ph_spassky2.bin')).toBe('players/ph-spassky2.bin');
    expect(resolveEngineBookOptionValue(r4Bin, 'rodent4', 'guide/strangler.bin')).toBe('guide/Strangler.bin');
    expect(resolveEngineBookOptionValue(r4Bin, 'rodent4', 'guide/guide.bin')).toBe('guide.bin');
  });

  it('résout les livres Rodent V avec tolérance de casse et de séparateurs', () => {
    const { r5Bin } = createFixture();
    expect(resolveEngineBookOptionValue(r5Bin, 'rodent5', 'books/Ph_Tal2.bin')).toBe('books/ph-tal2.bin');
  });

  it('retourne la valeur brute en cas de traversée, chaîne vide, fichier ou dossier inexistant', () => {
    const { r4Bin } = createFixture();
    expect(resolveEngineBookOptionValue(r4Bin, 'rodent4', '../escape.bin')).toBe('../escape.bin');
    expect(resolveEngineBookOptionValue(r4Bin, 'rodent4', '')).toBe('');
    expect(resolveEngineBookOptionValue(r4Bin, 'rodent4', '   ')).toBe('   ');
    expect(resolveEngineBookOptionValue(r4Bin, 'rodent4', 'players/introuvable.bin')).toBe('players/introuvable.bin');
    expect(resolveEngineBookOptionValue('/tmp/nonexistent-engine-dir-xyz/rodent-iv', 'rodent4', 'players/ph_spassky2.bin')).toBe('players/ph_spassky2.bin');
  });
});
