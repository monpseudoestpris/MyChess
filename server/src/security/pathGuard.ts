import fs from 'node:fs';
import path from 'node:path';

export const MAX_TEXT_FILE_BYTES = 256 * 1024;
/** Liste blanche stricte : seuls ces types de fichiers de personnalité sont lisibles/écrivables. */
const ALLOWED_TEXT_EXT = new Set(['.txt', '.ini']);

export class PathGuardError extends Error {}

/** Valide que le chemin est un binaire exécutable régulier (pas un dossier). */
export function assertExecutable(binaryPath: string): string {
  if (!path.isAbsolute(binaryPath)) throw new PathGuardError('Chemin du binaire : absolu requis');
  let st: fs.Stats;
  try { st = fs.statSync(binaryPath); } catch { throw new PathGuardError('Binaire introuvable'); }
  if (!st.isFile()) throw new PathGuardError("Le chemin du binaire n'est pas un fichier");
  try { fs.accessSync(binaryPath, fs.constants.X_OK); } catch { throw new PathGuardError('Binaire non exécutable'); }
  return binaryPath;
}

/** Résout fileName dans l'une des racines ; refuse traversal, symlinks sortants et extensions hors liste blanche.
 *  `mustExist` : pour une lecture, ne retient que la première racine où le fichier existe réellement. */
export function resolveInRoots(roots: string[], fileName: string, mustExist = false): string {
  if (!fileName || fileName.includes('\0') || path.basename(fileName) !== fileName) {
    throw new PathGuardError('Nom de fichier invalide');
  }
  if (!ALLOWED_TEXT_EXT.has(path.extname(fileName).toLowerCase())) {
    throw new PathGuardError('Type de fichier non autorisé');
  }
  for (const root of roots) {
    const realRoot = fs.existsSync(root) ? fs.realpathSync(root) : path.resolve(root);
    const candidate = path.join(realRoot, fileName);
    if (mustExist && !fs.existsSync(candidate)) continue;
    const resolved = fs.existsSync(candidate) ? fs.realpathSync(candidate) : candidate;
    if (path.dirname(resolved) === realRoot) return candidate;
  }
  throw new PathGuardError('Aucune racine autorisée');
}

export function readBoundedText(file: string): string {
  const st = fs.statSync(file);
  if (st.size > MAX_TEXT_FILE_BYTES) throw new PathGuardError('Fichier trop volumineux');
  return fs.readFileSync(file, 'utf8');
}

export function writeBoundedText(file: string, content: string): void {
  if (Buffer.byteLength(content) > MAX_TEXT_FILE_BYTES) throw new PathGuardError('Contenu trop volumineux');
  fs.writeFileSync(file, content, 'utf8');
}
