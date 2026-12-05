import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import type { UciScore } from '@rcg/shared';
import type { EndgameGoal, EndgamePieceCode, EndgamePreset } from './endgameCatalog';

export interface GeneratedEndgame {
  readonly fen: string;
  readonly playerColor: 'w' | 'b';
  readonly goal: EndgameGoal;
  readonly source: 'random' | 'classic';
}

export interface GenerateEndgameOptions {
  readonly defend?: boolean;
  readonly rng?: () => number;
  readonly maxAttempts?: number;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

function toSquare(file: number, rank: number): Square {
  return `${FILES[file]!}${rank + 1}` as Square;
}

function squareColor(file: number, rank: number): 0 | 1 {
  return ((file + rank) % 2) as 0 | 1;
}

function chebyshev(f1: number, r1: number, f2: number, r2: number): number {
  return Math.max(Math.abs(f1 - f2), Math.abs(r1 - r2));
}

function randInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Miroir horizontal (a<->h) d'une FEN sans roque ni prise en passant. */
export function mirrorFenHorizontal(fen: string): string {
  const parts = fen.split(' ');
  const rows = parts[0]!.split('/').map((row) => row.split('').reverse().join(''));
  parts[0] = rows.join('/');
  return parts.join(' ');
}

/** Inverse les couleurs (Blancs <-> Noirs) et retourne verticalement (1<->8). */
export function invertFenColors(fen: string): string {
  const parts = fen.split(' ');
  const swapCase = (ch: string) => {
    if (ch >= 'a' && ch <= 'z') return ch.toUpperCase();
    if (ch >= 'A' && ch <= 'Z') return ch.toLowerCase();
    return ch;
  };
  const rows = parts[0]!.split('/').reverse().map((row) => row.split('').map(swapCase).join(''));
  parts[0] = rows.join('/');
  parts[1] = parts[1] === 'w' ? 'b' : 'w';
  return parts.join(' ');
}

function boardToFen(
  grid: Array<Array<{ color: Color; type: PieceSymbol } | null>>,
  turn: Color,
): string {
  const rows: string[] = [];
  for (let rank = 7; rank >= 0; rank--) {
    let empty = 0;
    let row = '';
    for (let file = 0; file < 8; file++) {
      const piece = grid[rank]![file];
      if (!piece) {
        empty++;
      } else {
        if (empty > 0) { row += String(empty); empty = 0; }
        row += piece.color === 'w' ? piece.type.toUpperCase() : piece.type;
      }
    }
    if (empty > 0) row += String(empty);
    rows.push(row);
  }
  return `${rows.join('/')} ${turn} - - 0 1`;
}

/** Vérifie que la position générée est légale, non terminée, sans échec initial ni capture gratuite évidente. */
function isHealthyStartPosition(fen: string, preset: EndgamePreset): boolean {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return false;
  }
  if (chess.isGameOver()) return false;
  // On évite de démarrer directement en échec (plus naturel et équilibré)
  if (chess.inCheck()) return false;

  // Vérifie que le joueur qui a le trait ne peut pas immédiatement prendre une pièce adverse non défendue
  const moves = chess.moves({ verbose: true });
  if (moves.length === 0) return false;
  if (preset.material.black.length > 0) {
    for (const m of moves) {
      if (m.captured && m.captured !== 'p') {
        const probe = new Chess(fen);
        probe.move(m);
        // Si après la capture la case n'est pas attaquée par l'adversaire, c'est une pièce en prise directe
        const recaptures = probe.moves({ verbose: true }).filter((r) => r.to === m.to);
        if (recaptures.length === 0) return false;
      }
    }
  }

  // Vérifie aussi que si c'est le tour de l'adversaire au coup suivant, aucune pièce majeure/mineure du camp au trait
  // n'est posée en prise directe du roi adverse sans défense (surtout pour 2T/D/T/2F/F+C vs R)
  if (preset.isElementaryMate) {
    const turn = chess.turn();
    const opp: Color = turn === 'w' ? 'b' : 'w';
    const board = chess.board();
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const cell = board[r]![f];
        if (!cell || cell.color !== turn || cell.type === 'k') continue;
        // La pièce est-elle attaquée par le roi adverse ?
        const sq = toSquare(f, 7 - r);
        if (chess.isAttacked(sq, opp) && !chess.isAttacked(sq, turn)) {
          // Si plusieurs pièces sont attaquées simultanément, on rejette
          // Même pour une seule pièce, on préfère démarrer proprement hors prise du roi
          return false;
        }
      }
    }
  }

  return true;
}

function tryPlaceRandom(
  preset: EndgamePreset,
  rng: () => number,
): string | null {
  const grid: Array<Array<{ color: Color; type: PieceSymbol } | null>> =
    Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => null));

  const occupied = (f: number, r: number) => grid[r]![f] !== null;

  // 1. Placer les deux rois (distance Chebyshev >= 2)
  const wkFile = randInt(rng, 0, 7);
  const wkRank = randInt(rng, 0, 7);
  grid[wkRank]![wkFile] = { color: 'w', type: 'k' };

  let bkFile = 0;
  let bkRank = 0;
  let kingPlaced = false;
  for (let i = 0; i < 40; i++) {
    bkFile = randInt(rng, 0, 7);
    bkRank = randInt(rng, 0, 7);
    if (chebyshev(wkFile, wkRank, bkFile, bkRank) >= 2) {
      kingPlaced = true;
      break;
    }
  }
  if (!kingPlaced) return null;
  grid[bkRank]![bkFile] = { color: 'b', type: 'k' };

  // 2. Placer les pièces restantes en respectant les contraintes
  let firstBishopColor: 0 | 1 | null = null;
  const constraints = preset.constraints;

  const placePiece = (color: Color, type: EndgamePieceCode): boolean => {
    for (let tries = 0; tries < 50; tries++) {
      let minRank = 0;
      let maxRank = 7;
      if (type === 'p') {
        minRank = 1;
        maxRank = 6;
        if (color === 'w' && constraints?.whitePawnRank) {
          minRank = Math.max(1, constraints.whitePawnRank[0] - 1);
          maxRank = Math.min(6, constraints.whitePawnRank[1] - 1);
        } else if (color === 'b' && constraints?.blackPawnRank) {
          minRank = Math.max(1, constraints.blackPawnRank[0] - 1);
          maxRank = Math.min(6, constraints.blackPawnRank[1] - 1);
        }
      }
      const f = randInt(rng, 0, 7);
      const r = randInt(rng, minRank, maxRank);
      if (occupied(f, r)) continue;

      if (type === 'b') {
        const sc = squareColor(f, r);
        if (firstBishopColor !== null) {
          if (constraints?.oppositeColorBishops && sc === firstBishopColor) continue;
          if (constraints?.sameColorBishops && sc !== firstBishopColor) continue;
        }
        if (firstBishopColor === null) firstBishopColor = sc;
      }

      grid[r]![f] = { color, type };
      return true;
    }
    return false;
  };

  for (const p of preset.material.white) {
    if (!placePiece('w', p)) return null;
  }
  for (const p of preset.material.black) {
    if (!placePiece('b', p)) return null;
  }

  const fen = boardToFen(grid, 'w');
  return isHealthyStartPosition(fen, preset) ? fen : null;
}

/** Génère une position de finale aléatoire (ou classique symétrisée) respectant les invariants de la catégorie. */
export function generateEndgameFen(
  preset: EndgamePreset,
  opts: GenerateEndgameOptions = {},
): GeneratedEndgame {
  const rng = opts.rng ?? Math.random;
  const defend = Boolean(opts.defend && preset.canDefend);
  const goal: EndgameGoal = defend ? 'draw' : preset.defaultGoal;
  const maxAttempts = opts.maxAttempts ?? 120;

  // Pour les finales techniques/pions ayant des positions classiques, on mélange ~35% de classiques symétrisées
  if (preset.seedFens && preset.seedFens.length > 0 && rng() < 0.35) {
    const raw = preset.seedFens[randInt(rng, 0, preset.seedFens.length - 1)]!;
    let fen = rng() < 0.5 ? mirrorFenHorizontal(raw) : raw;
    let playerColor: 'w' | 'b' = defend ? 'b' : 'w';
    // Inversion de couleur occasionnelle pour varier l'orientation
    if (rng() < 0.4) {
      fen = invertFenColors(fen);
      playerColor = playerColor === 'w' ? 'b' : 'w';
    }
    return { fen, playerColor, goal, source: 'classic' };
  }

  let fen: string | null = null;
  for (let i = 0; i < maxAttempts; i++) {
    const candidate = tryPlaceRandom(preset, rng);
    if (candidate) {
      fen = candidate;
      break;
    }
  }
  if (!fen) fen = preset.fallbackFen;

  let playerColor: 'w' | 'b' = defend ? 'b' : 'w';
  // Pour les finales d'attaque, on varie occasionnellement Blancs/Noirs (30%) sauf en mode défense où la couleur suit
  if (!defend && rng() < 0.3) {
    fen = invertFenColors(fen);
    playerColor = 'b';
  }
  // Si le joueur défend, on laisse l'attaquant (ou le défenseur) jouer : on met le défenseur au trait si possible
  if (defend) {
    // Dans la FEN générée, 'w' est l'attaquant au trait, donc si le joueur joue 'b' (défense), l'ordinateur jouera le 1er coup
    // et le joueur répliquera aussitôt — comportement naturel !
  }

  return { fen, playerColor, goal, source: 'random' };
}

/** Convertit un score UCI (toujours du point de vue du camp au trait) vers le point de vue du joueur. */
export function scoreForPlayer(
  score: UciScore,
  scoreTurn: 'w' | 'b',
  playerColor: 'w' | 'b',
): { kind: 'cp' | 'mate'; value: number } {
  const sign = scoreTurn === playerColor ? 1 : -1;
  return { kind: score.kind, value: score.value * sign };
}

/** Vérifie si l'évaluation initiale du moteur correspond bien à l'objectif de l'exercice. */
export function matchesGoalScore(
  score: UciScore,
  scoreTurn: 'w' | 'b',
  playerColor: 'w' | 'b',
  goal: EndgameGoal,
): boolean {
  const rel = scoreForPlayer(score, scoreTurn, playerColor);
  if (goal === 'win') {
    if (rel.kind === 'mate') return rel.value > 0;
    return rel.value >= 180;
  }
  // Objectif défense (tenir la nulle)
  if (rel.kind === 'mate') return rel.value > 0;
  return rel.value >= -120;
}
