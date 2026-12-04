import type { PersonalityDocument, PersonalityLine } from "./personality";

const SETOPTION_RE = /^setoption\s+name\s+(.+?)\s+value\s+(.*)$/i;
const BARE_RE = /^([A-Za-z_][\w .-]*?)\s+value\s+(.*)$/i;

export function parsePersonality(text: string): PersonalityDocument {
  const lines: PersonalityLine[] = text.split(/\r?\n/).map((rawLine): PersonalityLine => {
    const t = rawLine.trim();
    if (!t || t.startsWith('#') || t.startsWith(';') || t.startsWith('//')) return { kind: 'raw', text: rawLine };
    const so = SETOPTION_RE.exec(t);
    if (so) return { kind: 'option', name: so[1] as string, value: (so[2] as string).trim(), style: 'setoption' };
    const bare = BARE_RE.exec(t);
    if (bare) return { kind: 'option', name: (bare[1] as string).trim(), value: (bare[2] as string).trim(), style: 'bare' };
    return { kind: 'raw', text: rawLine };
  });
  // split() sur un texte finissant par \n ajoute une ligne vide finale : on la retire pour round-trip exact
  if (lines.length && text.endsWith('\n')) lines.pop();
  return { lines };
}

export function serializePersonality(doc: PersonalityDocument): string {
  const body = doc.lines.map((l) => {
    if (l.kind === 'raw') return l.text;
    return l.style === 'setoption' ? `setoption name ${l.name} value ${l.value}` : `${l.name} value ${l.value}`;
  });
  return body.length ? body.join('\n') + '\n' : '';
}

const SAFE_VALUE_RE = /^[^\r\n\0]*$/;

/** Modifie (ou ajoute) une option en conservant le style de la ligne existante. */
export function setPersonalityOption(
  doc: PersonalityDocument,
  name: string,
  value: string,
  defaultStyle: 'bare' | 'setoption',
): PersonalityDocument {
  if (!SAFE_VALUE_RE.test(value) || !SAFE_VALUE_RE.test(name) || !name.trim()) throw new Error('Option invalide');
  const key = name.toLowerCase();
  let found = false;
  const lines = doc.lines.map((l): PersonalityLine => {
    if (l.kind === 'option' && l.name.toLowerCase() === key) { found = true; return { ...l, value }; }
    return l;
  });
  if (!found) lines.push({ kind: 'option', name, value, style: defaultStyle });
  return { lines };
}

export function removePersonalityOption(doc: PersonalityDocument, name: string): PersonalityDocument {
  const key = name.toLowerCase();
  return { lines: doc.lines.filter((l) => !(l.kind === 'option' && l.name.toLowerCase() === key)) };
}

export function personalityToMap(doc: PersonalityDocument): Map<string, string> {
  const m = new Map<string, string>();
  for (const l of doc.lines) if (l.kind === 'option') m.set(l.name, l.value);
  return m;
}

// ---- basic.ini (Rodent IV) : lignes `Nom=fichier.txt` ----
export interface BasicIniEntry { name: string; file: string }

export function parseBasicIni(text: string): { entries: BasicIniEntry[]; raw: string[] } {
  const raw = text.split(/\r?\n/);
  const entries: BasicIniEntry[] = [];
  for (const line of raw) {
    const m = /^\s*([^=#;\[][^=]*?)\s*=\s*(\S.*?)\s*$/.exec(line);
    if (m) entries.push({ name: m[1] as string, file: m[2] as string });
  }
  return { entries, raw };
}

export function addBasicIniEntry(text: string, name: string, file: string): string {
  if (/[\r\n=]/.test(name) || /[\r\n]/.test(file)) throw new Error('Entrée basic.ini invalide');
  const { entries } = parseBasicIni(text);
  if (entries.some((e) => e.name === name)) return text;
  const sep = text.length && !text.endsWith('\n') ? '\n' : '';
  return `${text}${sep}${name}=${file}\n`;
}
