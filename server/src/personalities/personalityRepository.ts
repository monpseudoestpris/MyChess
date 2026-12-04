import fs from 'node:fs';
import path from 'node:path';
import type { EngineConfig, EngineDialect, PersonalityFileInfo } from '@rcg/shared';
import { readBoundedText, resolveInRoots, writeBoundedText } from '../security/pathGuard';
import { addBasicIniEntry } from "@rcg/shared";

export interface PersonalityRoots {
  /** Dossier personalities/ du moteur (peut être absent) */
  engineDir?: string;
  /** Dossier data/personalities/ de l'application */
  appDir: string;
}

export class PersonalityRepository {
  constructor(private readonly roots: PersonalityRoots) {
    fs.mkdirSync(roots.appDir, { recursive: true });
  }

  private allRoots(): string[] {
    return this.roots.engineDir ? [this.roots.engineDir, this.roots.appDir] : [this.roots.appDir];
  }

  list(): PersonalityFileInfo[] {
    const out: PersonalityFileInfo[] = [];
    const scan = (dir: string | undefined, origin: 'engine' | 'app') => {
      if (!dir || !fs.existsSync(dir)) return;
      for (const f of fs.readdirSync(dir)) {
        if (/\.txt$/i.test(f)) out.push({ fileName: f, origin });
      }
    };
    scan(this.roots.engineDir, 'engine');
    scan(this.roots.appDir, 'app');
    return out;
  }

  read(fileName: string): string {
    return readBoundedText(resolveInRoots(this.allRoots(), fileName, true));
  }

  /** Écrit dans la racine demandée ; l'écriture dans le dossier moteur est explicite. */
  write(fileName: string, content: string, target: 'engine' | 'app'): void {
    const root = target === 'engine' ? this.roots.engineDir : this.roots.appDir;
    if (!root) throw new Error('Dossier moteur non configuré');
    writeBoundedText(resolveInRoots([root], fileName), content);
  }

  duplicate(fileName: string, newName: string, target: 'engine' | 'app'): void {
    this.write(newName, this.read(fileName), target);
  }

  remove(fileName: string, target: 'engine' | 'app'): void {
    const root = target === 'engine' ? this.roots.engineDir : this.roots.appDir;
    if (!root) throw new Error('Dossier moteur non configuré');
    fs.unlinkSync(resolveInRoots([root], fileName));
  }

  /** Rodent IV : enregistre la personnalité dans basic.ini du dossier moteur. */
  registerInBasicIni(displayName: string, fileName: string): void {
    if (!this.roots.engineDir) throw new Error('Dossier moteur non configuré');
    const ini = resolveInRoots([this.roots.engineDir], 'basic.ini');
    const current = fs.existsSync(ini) ? readBoundedText(ini) : '';
    writeBoundedText(ini, addBasicIniEntry(current, displayName, path.basename(fileName)));
  }
}

/** Dépôt de personnalités isolé par dialecte de moteur (`<appDir>/<dialect>/`). */
export function createEnginePersonalityRepo(appPersonalitiesDir: string, cfg: EngineConfig, engineDir?: string): PersonalityRepository {
  return new PersonalityRepository({
    ...(engineDir ? { engineDir } : {}),
    appDir: path.join(appPersonalitiesDir, cfg.dialect),
  });
}

function inferLegacyDialect(content: string): EngineDialect {
  if (/;\s*Moteur\s*:\s*Rodent\s*V\b/i.test(content)) return 'rodent5';
  if (/;\s*Moteur\s*:\s*Stockfish\b/i.test(content)) return 'stockfish';
  if (/setoption\s+name\s+(OwnSafety|OppSafety|OwnThreats)\b/i.test(content)) return 'rodent5';
  return 'rodent4';
}

/** Déplace les anciens fichiers `.txt` situés à la racine de `appPersonalitiesDir` vers `<appDir>/<dialect>/`. */
export function migrateLegacyAppPersonalities(appPersonalitiesDir: string): void {
  if (!fs.existsSync(appPersonalitiesDir)) return;
  for (const entry of fs.readdirSync(appPersonalitiesDir, { withFileTypes: true })) {
    if (!entry.isFile() || !/\.txt$/i.test(entry.name)) continue;
    const src = path.join(appPersonalitiesDir, entry.name);
    let content = '';
    try { content = readBoundedText(src); } catch { continue; }
    const dialect = inferLegacyDialect(content);
    const destDir = path.join(appPersonalitiesDir, dialect);
    fs.mkdirSync(destDir, { recursive: true });
    const dest = path.join(destDir, entry.name);
    if (!fs.existsSync(dest)) fs.renameSync(src, dest);
  }
}
