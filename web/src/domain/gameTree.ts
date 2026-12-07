import { Chess } from 'chess.js';
import type { GameResultTag, LoadedGame, RawMoveNode } from '@rcg/shared';
import { START_FEN, type GameState, type PlayedMove } from './chessGame';

export interface GameTreeNode {
  id: string;
  parentId: string | null;
  /** children[0] = suite principale de la ligne, children[1..] = variantes (RAV). */
  children: string[];
  ply: number;
  moveNumber: number;
  /** Couleur qui vient de jouer ce coup ('w' | 'b'), undefined pour 'root'. */
  color?: 'w' | 'b';
  san?: string;
  uci?: string;
  from?: string;
  to?: string;
  isNull?: boolean;
  fen: string;
  inCheck: boolean;
  nags: number[];
  comment?: string;
}

export interface GameTree {
  game: LoadedGame;
  startFen: string;
  rootId: 'root';
  nodes: Record<string, GameTreeNode>;
  /** Liste des IDs de la ligne principale (hors 'root'). */
  mainline: string[];
  result: GameResultTag;
}

function flipFenTurn(fen: string): string {
  const parts = fen.split(' ');
  if (parts.length < 6) return fen;
  parts[1] = parts[1] === 'w' ? 'b' : 'w';
  parts[3] = '-';
  if (parts[1] === 'w') {
    parts[5] = String((Number.parseInt(parts[5]!, 10) || 1) + 1);
  }
  return parts.join(' ');
}

function moveNumberFromFen(fen: string): number {
  const parts = fen.split(' ');
  const n = Number.parseInt(parts[5] ?? '1', 10);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

function applyRawMove(chess: Chess, raw: RawMoveNode): { san: string; uci: string; from: string; to: string } | null {
  try {
    if (raw.uci && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(raw.uci)) {
      const mv = chess.move({
        from: raw.uci.slice(0, 2),
        to: raw.uci.slice(2, 4),
        ...(raw.uci[4] ? { promotion: raw.uci[4] } : {}),
      });
      if (!mv) return null;
      return { san: mv.san, uci: mv.from + mv.to + (mv.promotion ?? ''), from: mv.from, to: mv.to };
    }
    if (raw.san) {
      const mv = chess.move(raw.san);
      if (!mv) return null;
      return { san: mv.san, uci: mv.from + mv.to + (mv.promotion ?? ''), from: mv.from, to: mv.to };
    }
  } catch {
    return null;
  }
  return null;
}

/** Construit un arbre de coups complet (SAN + UCI + FEN + RAV) à partir d'une LoadedGame serveur. */
export function buildGameTree(game: LoadedGame): GameTree {
  let startFen = START_FEN;
  if (game.startFen) {
    try {
      const check = new Chess(game.startFen);
      startFen = check.fen();
    } catch {
      startFen = START_FEN;
    }
  }

  const rootChess = new Chess(startFen);
  const nodes: Record<string, GameTreeNode> = {
    root: {
      id: 'root',
      parentId: null,
      children: [],
      ply: 0,
      moveNumber: moveNumberFromFen(startFen),
      fen: startFen,
      inCheck: rootChess.inCheck(),
      nags: [],
      ...(game.rootComment ? { comment: game.rootComment } : {}),
    },
  };

  let seqCounter = 0;

  const populateSequence = (parentId: string, rawSeq: readonly RawMoveNode[], isMainline: boolean): void => {
    let curParentId = parentId;
    for (const raw of rawSeq) {
      const parentNode = nodes[curParentId]!;
      const color: 'w' | 'b' = parentNode.fen.split(' ')[1] === 'b' ? 'b' : 'w';
      const moveNumber = moveNumberFromFen(parentNode.fen);

      let nextFen: string;
      let san: string;
      let uci: string | undefined;
      let from: string | undefined;
      let to: string | undefined;
      let inCheck = false;

      if (raw.isNull) {
        nextFen = flipFenTurn(parentNode.fen);
        san = '--';
      } else {
        const chess = new Chess(parentNode.fen);
        const applied = applyRawMove(chess, raw);
        if (!applied) break;
        nextFen = chess.fen();
        san = applied.san;
        uci = applied.uci;
        from = applied.from;
        to = applied.to;
        inCheck = chess.inCheck();
      }

      const id = `n${++seqCounter}`;
      const node: GameTreeNode = {
        id,
        parentId: curParentId,
        children: [],
        ply: parentNode.ply + 1,
        moveNumber,
        color,
        san,
        ...(uci ? { uci } : {}),
        ...(from ? { from } : {}),
        ...(to ? { to } : {}),
        ...(raw.isNull ? { isNull: true } : {}),
        fen: nextFen,
        inCheck,
        nags: raw.nags ? [...raw.nags] : [],
        ...(raw.comment ? { comment: raw.comment } : {}),
      };
      nodes[id] = node;
      parentNode.children.push(id);

      // Les variantes (RAV) d'un coup branchent depuis la même position parente que ce coup
      if (raw.variations && raw.variations.length > 0) {
        for (const rav of raw.variations) {
          populateSequence(curParentId, rav, false);
        }
      }

      curParentId = id;
    }
    void isMainline;
  };

  populateSequence('root', game.moves, true);

  const mainline: string[] = [];
  let cursor = nodes.root!.children[0];
  while (cursor) {
    mainline.push(cursor);
    cursor = nodes[cursor]?.children[0];
  }

  return {
    game,
    startFen,
    rootId: 'root',
    nodes,
    mainline,
    result: game.result,
  };
}

export function getPrevNodeId(tree: GameTree, nodeId: string): string {
  return tree.nodes[nodeId]?.parentId ?? 'root';
}

export function getNextNodeId(tree: GameTree, nodeId: string): string {
  return tree.nodes[nodeId]?.children[0] ?? nodeId;
}

export function getEndOfLineNodeId(tree: GameTree, nodeId: string): string {
  let cur = nodeId;
  while (true) {
    const next = tree.nodes[cur]?.children[0];
    if (!next) return cur;
    cur = next;
  }
}

/** Reconstruit la chaîne de nœuds depuis la racine jusqu'à `nodeId`. */
export function getPathToNode(tree: GameTree, nodeId: string): GameTreeNode[] {
  const path: GameTreeNode[] = [];
  let cur: GameTreeNode | undefined = tree.nodes[nodeId];
  while (cur && cur.id !== 'root') {
    path.push(cur);
    cur = cur.parentId ? tree.nodes[cur.parentId] : undefined;
  }
  path.reverse();
  return path;
}

/** Convertit la position courante (chemin depuis la racine) en GameState exploitable par l'analyseur ou l'onglet Partie. */
export function treeToGameState(tree: GameTree, nodeId: string): GameState {
  const path = getPathToNode(tree, nodeId);
  const moves: PlayedMove[] = [];
  for (const n of path) {
    if (n.isNull || !n.uci || !n.san || !n.from || !n.to) {
      // Si un coup nul est rencontré, on repart de la FEN du nœud courant
      return { startFen: tree.nodes[nodeId]?.fen ?? tree.startFen, moves: [], ply: 0 };
    }
    moves.push({ uci: n.uci, san: n.san, fen: n.fen, from: n.from, to: n.to });
  }
  return { startFen: tree.startFen, moves, ply: moves.length };
}

/** Exporte la partie (en-têtes + ligne principale + commentaires/NAGs/RAV) en PGN. */
export function treeToPgn(tree: GameTree): string {
  const headerLines = Object.entries(tree.game.headers).map(
    ([k, v]) => `[${k} "${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"]`,
  );
  if (tree.startFen !== START_FEN && !tree.game.headers.FEN) {
    headerLines.push('[SetUp "1"]', `[FEN "${tree.startFen}"]`);
  }

  const formatLine = (firstChildId: string | undefined, forceNumber: boolean): string => {
    const parts: string[] = [];
    let curId = firstChildId;
    let needNum = forceNumber;

    while (curId) {
      const node = tree.nodes[curId];
      if (!node) break;
      const parent = node.parentId ? tree.nodes[node.parentId] : undefined;
      if (node.color === 'w') {
        parts.push(`${node.moveNumber}. ${node.san}`);
      } else if (needNum) {
        parts.push(`${node.moveNumber}... ${node.san}`);
      } else {
        parts.push(node.san ?? '');
      }
      needNum = false;
      for (const nag of node.nags) parts.push(`$${nag}`);
      if (node.comment) parts.push(`{${node.comment}}`);

      // Variantes alternatives au même niveau que `node` (sœurs dans parent.children[1..])
      if (parent && parent.children[0] === node.id && parent.children.length > 1) {
        for (let i = 1; i < parent.children.length; i++) {
          const ravText = formatLine(parent.children[i], true);
          if (ravText) parts.push(`(${ravText})`);
        }
        needNum = true;
      }

      curId = node.children[0];
    }
    return parts.join(' ');
  };

  const bodyParts: string[] = [];
  const rootComment = tree.nodes.root?.comment;
  if (rootComment) bodyParts.push(`{${rootComment}}`);
  const line = formatLine(tree.nodes.root?.children[0], true);
  if (line) bodyParts.push(line);
  bodyParts.push(tree.result);

  return `${headerLines.join('\n')}\n\n${bodyParts.join(' ')}`;
}
