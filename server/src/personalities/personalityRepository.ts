import fs from 'node:fs';
import path from 'node:path';
import type { EngineConfig, EngineDialect, PersonalityFileInfo } from '@rcg/shared';
import { addBasicIniEntry } from '@rcg/shared';
import { readBoundedText, resolveInRoots, writeBoundedText } from '../security/pathGuard';
import { getOfficialByFileName, getOfficialSpecByFileName, listOfficialByDialect, renderOfficialPersonalityFile } from './officialRegistry';
import { findMaiaWeightFile, getMaiaSearchDirs } from './maiaPersonalities';

export interface PersonalityRoots {
  /** Dossier personalities/ du moteur (peut être absent) */
  engineDir?: string;
  /** Dossier data/personalities/ de l'application */
  appDir: string;
  /** Dialecte du moteur pour enrichir les personnalités officielles */
  dialect?: EngineDialect;
  /** Dossiers candidats de poids Maia (.pb.gz) pour un moteur Lc0 */
  lc0WeightDirs?: string[];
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
    const seen = new Set<string>();
    const scan = (dir: string | undefined, origin: 'engine' | 'app') => {
      if (!dir || !fs.existsSync(dir)) return;
      for (const f of fs.readdirSync(dir)) {
        if (!/\.txt$/i.test(f)) continue;
        const key = f.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        const meta = this.roots.dialect ? getOfficialByFileName(this.roots.dialect, f) : undefined;
        out.push(meta ? { fileName: f, origin, official: true, meta } : { fileName: f, origin });
      }
    };
    scan(this.roots.engineDir, 'engine');
    scan(this.roots.appDir, 'app');
    if (this.roots.dialect === 'rodent4' || this.roots.dialect === 'rodent5') {
      for (const meta of listOfficialByDialect(this.roots.dialect)) {
        const key = meta.fileName.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({
          fileName: meta.fileName,
          origin: meta.collection === 'grandmaster' ? 'engine' : 'app',
          official: true,
          meta,
        });
      }
    } else if (this.roots.dialect === 'lc0' && this.roots.lc0WeightDirs) {
      for (const meta of listOfficialByDialect('lc0')) {
        if (!meta.weightFileName || !findMaiaWeightFile(meta.weightFileName, this.roots.lc0WeightDirs)) continue;
        const key = meta.fileName.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({
          fileName: meta.fileName,
          origin: 'app',
          official: true,
          meta,
        });
      }
    }
    return out.sort((a, b) => {
      if (a.meta && b.meta) return a.meta.elo - b.meta.elo;
      if (a.meta) return -1;
      if (b.meta) return 1;
      return a.fileName.localeCompare(b.fileName, 'fr');
    });
  }

  read(fileName: string): string {
    try {
      return readBoundedText(resolveInRoots(this.allRoots(), fileName, true));
    } catch (err) {
      // Garantit le fonctionnement des personnalités officielles même avec un --data vierge.
      const spec = this.roots.dialect ? getOfficialSpecByFileName(this.roots.dialect, path.basename(fileName)) : undefined;
      if (spec) return renderOfficialPersonalityFile(spec);
      throw err;
    }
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
    dialect: cfg.dialect,
    ...(cfg.dialect === 'lc0' ? { lc0WeightDirs: getMaiaSearchDirs(cfg, path.dirname(appPersonalitiesDir)) } : {}),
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
