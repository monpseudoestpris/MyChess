import { fenAt, type GameState } from './chessGame';

export interface OpeningEntry {
  readonly eco: string;
  readonly name: string;
  readonly pgn: string;
  readonly key: string;
  readonly uci: readonly string[];
  readonly san: readonly string[];
}

/** Tuple sérialisé dans `web/public/openings/eco.json`. */
export type OpeningTuple = readonly [key: string, eco: string, name: string, pgn: string, uci?: string];

export interface OpeningContinuation {
  readonly uci: string;
  readonly san: string;
  /** Nombre total d'ouvertures ECO accessibles via ce coup. */
  readonly openingCount: number;
  /** Ouverture directe atteinte par ce coup ou ouverture représentative la plus courte de la branche. */
  readonly opening: OpeningEntry;
}

interface TrieNode {
  san: string;
  opening?: OpeningEntry;
  representative?: OpeningEntry;
  openingCount: number;
  children: Map<string, TrieNode>;
}

export interface OpeningIndex {
  readonly byKey: ReadonlyMap<string, OpeningEntry>;
  readonly list: readonly OpeningEntry[];
  readonly root: TrieNode;
}

export function fenToOpeningKey(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ');
}

function parseSanTokens(pgn: string): string[] {
  return pgn.split(/\s+/).filter((t) => t.length > 0 && !/^\d+\.+$/.test(t));
}

function makeNode(san = ''): TrieNode {
  return { san, openingCount: 0, children: new Map() };
}

export function buildOpeningIndex(tuples: readonly OpeningTuple[]): OpeningIndex {
  const byKey = new Map<string, OpeningEntry>();
  const list: OpeningEntry[] = [];
  const root = makeNode();

  for (const [fenId, eco, name, pgn, rawUci] of tuples) {
    const uci = rawUci ? rawUci.split(' ').filter(Boolean) : [];
    const san = parseSanTokens(pgn);
    const entry: OpeningEntry = { key: fenId, eco, name, pgn, uci, san };
    if (!byKey.has(fenId)) byKey.set(fenId, entry);
    list.push(entry);

    if (uci.length > 0) {
      let node = root;
      node.openingCount += 1;
      for (let i = 0; i < uci.length; i++) {
        const mv = uci[i] as string;
        const mvSan = san[i] ?? mv;
        let child = node.children.get(mv);
        if (!child) {
          child = makeNode(mvSan);
          node.children.set(mv, child);
        }
        child.openingCount += 1;
        if (!child.representative || entry.uci.length < child.representative.uci.length) {
          child.representative = entry;
        }
        node = child;
      }
      if (!node.opening) {
        node.opening = entry;
        node.representative = entry;
      }
    }
  }
  return { byKey, list, root };
}

/**
 * Détecte l'ouverture la plus précise atteinte jusqu'au demi-coup courant (`game.ply`).
 * Remonte de `game.ply` vers 1 pour conserver le nom d'ouverture une fois sorti de la théorie,
 * et gère nativement les transpositions grâce à la clé FEN normalisée (4 champs).
 */
export function detectOpening(index: OpeningIndex | null, game: GameState): OpeningEntry | null {
  if (!index || game.ply <= 0) return null;
  for (let p = game.ply; p >= 1; p--) {
    const hit = index.byKey.get(fenToOpeningKey(fenAt(game, p)));
    if (hit) return hit;
  }
  return null;
}

/**
 * Retourne les coups de continuation théoriques (et leurs variantes) depuis une séquence UCI déjà jouée.
 * Triés par nombre décroissant de variantes ECO dans chaque branche.
 */
export function getPositionContinuations(
  index: OpeningIndex | null,
  playedUci: readonly string[],
  limit = 12,
): OpeningContinuation[] {
  if (!index) return [];
  let node: TrieNode | undefined = index.root;
  for (const mv of playedUci) {
    node = node.children.get(mv);
    if (!node) return [];
  }
  const out: OpeningContinuation[] = [];
  for (const [uci, child] of node.children) {
    const opening = child.opening ?? child.representative;
    if (!opening) continue;
    out.push({
      uci,
      san: child.san,
      openingCount: child.openingCount,
      opening,
    });
  }
  out.sort((a, b) => b.openingCount - a.openingCount || a.san.localeCompare(b.san));
  return out.slice(0, limit);
}

/** Recherche par code ECO, nom d'ouverture ou coups PGN (insensible à la casse). */
export function searchOpenings(index: OpeningIndex | null, query: string, limit = 60): OpeningEntry[] {
  if (!index) return [];
  const q = query.trim().toLowerCase();
  if (!q) return index.list.slice(0, limit);
  const tokens = q.split(/\s+/).filter(Boolean);
  const out: OpeningEntry[] = [];
  for (const entry of index.list) {
    const haystack = `${entry.eco} ${entry.name} ${entry.pgn}`.toLowerCase();
    if (tokens.every((t) => haystack.includes(t))) {
      out.push(entry);
      if (out.length >= limit) break;
    }
  }
  return out;
}

let cachedPromise: Promise<OpeningIndex> | null = null;

export function loadOpeningIndex(): Promise<OpeningIndex> {
  if (!cachedPromise) {
    cachedPromise = fetch('/openings/eco.json')
      .then((res) => {
        if (!res.ok) throw new Error(`Impossible de charger eco.json (HTTP ${res.status})`);
        return res.json() as Promise<OpeningTuple[]>;
      })
      .then((tuples) => buildOpeningIndex(tuples))
      .catch((err: unknown) => {
        cachedPromise = null;
        throw err;
      });
  }
  return cachedPromise;
}
