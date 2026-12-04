import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  addBasicIniEntry, parseBasicIni, parsePersonality, serializePersonality, setPersonalityOption,
} from "@rcg/shared";
import { PersonalityRepository } from '../src/personalities/personalityRepository';

const R4 = '; Tal\nPawnValueMg value 100\nOwnAttack value 150\n\n';
const R5 = '# style\nsetoption name OwnAttack value 150\nsetoption name likesClosed value -10\n';

describe('personalityCodec', () => {
  it('round-trip exact Rodent 4 et Rodent 5', () => {
    expect(serializePersonality(parsePersonality(R4))).toBe(R4);
    expect(serializePersonality(parsePersonality(R5))).toBe(R5);
  });
  it('modifie en conservant style et commentaires', () => {
    const d = setPersonalityOption(parsePersonality(R5), 'ownattack', '200', 'bare');
    expect(serializePersonality(d)).toBe('# style\nsetoption name OwnAttack value 200\nsetoption name likesClosed value -10\n');
    const d4 = setPersonalityOption(parsePersonality(R4), 'KeepPawn', '3', 'bare');
    expect(serializePersonality(d4)).toContain('KeepPawn value 3');
    expect(serializePersonality(d4)).toContain('; Tal');
  });
  it('rejette valeurs multi-lignes', () => {
    expect(() => setPersonalityOption(parsePersonality(R4), 'X', '1\nquit', 'bare')).toThrow();
  });
  it('basic.ini', () => {
    const t = 'Tal=tal.txt\nPetrosian=petrosian.txt\n';
    expect(parseBasicIni(t).entries).toEqual([{ name: 'Tal', file: 'tal.txt' }, { name: 'Petrosian', file: 'petrosian.txt' }]);
    expect(addBasicIniEntry(t, 'Mine', 'mine.txt')).toBe(t + 'Mine=mine.txt\n');
    expect(addBasicIniEntry(t, 'Tal', 'x.txt')).toBe(t);
  });
});

describe('PersonalityRepository', () => {
  it('liste, lit, écrit, refuse traversal', () => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'repo-'));
    const engineDir = path.join(base, 'eng'); fs.mkdirSync(engineDir);
    fs.writeFileSync(path.join(engineDir, 'tal.txt'), R4);
    const repo = new PersonalityRepository({ engineDir, appDir: path.join(base, 'app') });
    expect(repo.list()).toEqual([{ fileName: 'tal.txt', origin: 'engine' }]);
    expect(repo.read('tal.txt')).toBe(R4);
    repo.duplicate('tal.txt', 'mine.txt', 'app');
    expect(repo.list().map((f) => f.fileName).sort()).toEqual(['mine.txt', 'tal.txt']);
    repo.registerInBasicIni('Tal', 'tal.txt');
    expect(fs.readFileSync(path.join(engineDir, 'basic.ini'), 'utf8')).toBe('Tal=tal.txt\n');
    expect(() => repo.read('../eng/tal.txt')).toThrow();
    expect(() => repo.write('x.sh', 'a', 'app')).toThrow();
    // un fichier présent seulement côté app doit être lisible alors que le dossier moteur existe aussi
    repo.write('seule-app.txt', 'setoption name A value 1\n', 'app');
    expect(repo.read('seule-app.txt')).toBe('setoption name A value 1\n');
    expect(() => repo.read('inexistant.txt')).toThrow();
  });
});
