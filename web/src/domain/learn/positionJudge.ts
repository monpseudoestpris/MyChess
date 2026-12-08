import { Chess } from 'chess.js';
import type { LoadedGame, PieceColor, UciScore } from '@rcg/shared';
import { buildGameTree } from '../gameTree';

export type JudgeVerdict =
  | 'white-winning'
  | 'white-better'
  | 'equal'
  | 'black-better'
  | 'black-winning';

export type JudgeFactorId = 'material' | 'king-safety' | 'center' | 'pawns' | 'activity';

export const JUDGE_VERDICT_OPTIONS: ReadonlyArray<{
  id: JudgeVerdict;
  short: string;
  label: string;
}> = [
  { id: 'white-winning', short: '++', label: 'Blancs gagnants' },
  { id: 'white-better', short: '+', label: 'Avantage Blancs' },
  { id: 'equal', short: '=', label: 'Égal' },
  { id: 'black-better', short: '-', label: 'Avantage Noirs' },
  { id: 'black-winning', short: '--', label: 'Noirs gagnants' },
];

export const JUDGE_FACTOR_OPTIONS: ReadonlyArray<{
  id: JudgeFactorId;
  label: string;
}> = [
  { id: 'material', label: 'Matériel' },
  { id: 'king-safety', label: 'Sécurité du roi' },
  { id: 'center', label: 'Centre & Espace' },
  { id: 'pawns', label: 'Structure de pions' },
  { id: 'activity', label: 'Activité des pièces' },
];

const VERDICT_ORDER: readonly JudgeVerdict[] = [
  'white-winning',
  'white-better',
  'equal',
  'black-better',
  'black-winning',
];

export function scoreToWhiteCp(score: UciScore, turn: PieceColor): number {
  const sign = turn === 'w' ? 1 : -1;
  if (score.kind === 'mate') {
    if (score.value === 0) return -sign * 10000;
    return score.value * sign > 0 ? 10000 : -10000;
  }
  return score.value * sign;
}

export function classifyScoreToVerdict(score: UciScore, turn: PieceColor): JudgeVerdict {
  const cp = scoreToWhiteCp(score, turn);
  if (cp >= 220) return 'white-winning';
  if (cp >= 70) return 'white-better';
  if (cp <= -220) return 'black-winning';
  if (cp <= -70) return 'black-better';
  return 'equal';
}

export function scoreJudgeAttempt(
  guess: JudgeVerdict,
  actual: JudgeVerdict,
): 'exact' | 'close' | 'miss' {
  const d = Math.abs(VERDICT_ORDER.indexOf(guess) - VERDICT_ORDER.indexOf(actual));
  if (d === 0) return 'exact';
  if (d === 1) return 'close';
  return 'miss';
}

export function formatWhiteEval(score: UciScore, turn: PieceColor): string {
  const sign = turn === 'w' ? 1 : -1;
  const v = score.value * sign;
  if (score.kind === 'mate') {
    return v >= 0 ? `+M${Math.abs(v)}` : `-M${Math.abs(v)}`;
  }
  return `${v >= 0 ? '+' : ''}${(v / 100).toFixed(2)}`;
}

export interface JudgePosition {
  readonly id: string;
  readonly source: 'curated' | 'si5';
  readonly fen: string;
  readonly orientation: PieceColor;
  readonly title: string;
  readonly subtitle: string;
  readonly expectedVerdict?: JudgeVerdict;
  readonly dominantFactor?: JudgeFactorId;
  readonly explanation?: string;
  readonly masterMoveSan?: string;
  readonly masterMoveUci?: string;
  readonly gameIndex?: number;
  readonly eco?: string;
}

export function extractJudgePositionFromLoadedGame(
  loaded: LoadedGame,
  seedFraction = 0.5,
): JudgePosition | null {
  const tree = buildGameTree(loaded);
  const totalPlies = tree.mainline.length - 1;
  if (totalPlies < 14) return null;

  const minPly = Math.min(18, Math.max(10, Math.floor(totalPlies * 0.25)));
  const maxPly = Math.min(56, Math.max(minPly, totalPlies - 6));
  const clampedFrac = Math.min(1, Math.max(0, seedFraction));
  const targetPly = Math.round(minPly + (maxPly - minPly) * clampedFrac);

  for (let offset = 0; offset <= 10; offset++) {
    const ply = Math.min(maxPly, Math.max(minPly, targetPly + (offset % 2 === 0 ? offset : -offset)));
    const nodeId = tree.mainline[ply];
    if (!nodeId) continue;
    const node = tree.nodes[nodeId];
    if (!node) continue;
    try {
      const chess = new Chess(node.fen);
      if (chess.isGameOver()) continue;
      const nextNodeId = tree.mainline[ply + 1];
      const nextNode = nextNodeId ? tree.nodes[nextNodeId] : undefined;
      const s = loaded.summary;
      const moveNumber = Math.floor(ply / 2) + 1;
      const eloStr = s.whiteElo || s.blackElo ? ` (${s.whiteElo ?? '?'}–${s.blackElo ?? '?'})` : '';
      return {
        id: `si5-${loaded.index}-${ply}`,
        source: 'si5',
        fen: node.fen,
        orientation: chess.turn(),
        title: `${s.white} vs ${s.black}${eloStr}`,
        subtitle: `${s.event || 'Base'} · Coup ${moveNumber} · ${s.eco ?? 'ECO ?'} · Résultat réel ${s.result}`,
        ...(nextNode?.san ? { masterMoveSan: nextNode.san } : {}),
        ...(nextNode?.uci ? { masterMoveUci: nextNode.uci } : {}),
        gameIndex: loaded.index,
        ...(s.eco ? { eco: s.eco } : {}),
      };
    } catch {
      continue;
    }
  }
  return null;
}

export const CURATED_JUDGE_POSITIONS: readonly JudgePosition[] = [
  {
    id: 'judge-iqp-dynamic',
    source: 'curated',
    fen: 'r1bq1rk1/pp3ppp/2n1pn2/3p4/3P4/2PB1N2/PP3PPP/R1BQ1RK1 w - - 0 11',
    orientation: 'w',
    title: 'Structure symétrique équilibrée',
    subtitle: 'Milieu de jeu classique · Trait aux Blancs',
    expectedVerdict: 'equal',
    dominantFactor: 'pawns',
    explanation: 'Matériel égal, rois en sécurité, développement achevé des deux côtés : la position est dynamiquement équilibrée.',
  },
  {
    id: 'judge-white-space-center',
    source: 'curated',
    fen: 'r1bq1rk1/pp2bppp/2np1n2/4p3/2BPP3/2N2N2/PP3PPP/R1BQ1RK1 w - - 0 9',
    orientation: 'w',
    title: 'Centre massif et activité des pièces',
    subtitle: 'Structure ouverte · Trait aux Blancs',
    expectedVerdict: 'white-better',
    dominantFactor: 'center',
    explanation: 'Les Blancs possèdent un duo central d4-e4 solide, davantage d’espace et des lignes plus faciles à ouvrir.',
  },
  {
    id: 'judge-bad-bishop-outpost',
    source: 'curated',
    fen: 'r2q1rk1/pp2bppp/2np4/3Np3/2P1P3/8/PP3PPP/R1BQ1RK1 w - - 0 13',
    orientation: 'w',
    title: 'Avant-poste dominant en d5',
    subtitle: 'Déséquilibre stratégique · Trait aux Blancs',
    expectedVerdict: 'white-better',
    dominantFactor: 'activity',
    explanation: 'Le cavalier en d5 est inexpugnable, le pion d6 est arriéré sur colonne semi-ouverte et le fou e7 est passif.',
  },
  {
    id: 'judge-black-extra-pawn-passed',
    source: 'curated',
    fen: '4r1k1/5ppp/8/2p5/1p6/8/1P3PPP/4R1K1 b - - 0 28',
    orientation: 'b',
    title: 'Majorité active et pion passé en finale',
    subtitle: 'Finale de tours · Trait aux Noirs',
    expectedVerdict: 'black-winning',
    dominantFactor: 'pawns',
    explanation: 'Les Noirs ont un pion de plus et deux pions liés prêts à avancer sur l’aile dame : avantage décisif.',
  },
  {
    id: 'judge-unshielded-king',
    source: 'curated',
    fen: 'r1b2rk1/pppp1p1p/2n2np1/4p3/2B1P2Q/2N2N2/PPPP1PPP/R1B2RK1 w - - 0 9',
    orientation: 'w',
    title: 'Cases noires affaiblies autour du roi',
    subtitle: 'Attaque sur le roque · Trait aux Blancs',
    expectedVerdict: 'white-better',
    dominantFactor: 'king-safety',
    explanation: 'Sans fou en g7 pour défendre les cases noires, la poussée g6 laisse f6 et h6 vulnérables face à Dh4 et Fh6.',
  },
  {
    id: 'judge-black-bishop-pair',
    source: 'curated',
    fen: 'r2q1rk1/pp3ppp/2nbpn2/3p4/3P4/2NBPN2/PP3PPP/R1BQ1RK1 b - - 0 10',
    orientation: 'b',
    title: 'Équilibre de développement',
    subtitle: 'Milieu de jeu calme · Trait aux Noirs',
    expectedVerdict: 'equal',
    dominantFactor: 'center',
    explanation: 'Les deux camps ont roqué et contrôlent le centre de manière symétrique ; aucune faiblesse exploitable.',
  },
  {
    id: 'judge-white-material-win',
    source: 'curated',
    fen: 'r2q1rk1/ppp2ppp/2np4/4p3/2B1P3/2N2N2/PPP2PPP/R1BQR1K1 w - - 0 11',
    orientation: 'w',
    title: 'Pièce mineure de plus',
    subtitle: 'Avantage matériel net · Trait aux Blancs',
    expectedVerdict: 'white-winning',
    dominantFactor: 'material',
    explanation: 'Les Blancs comptent un fou d’avance sans aucune compensation noire : il suffit de simplifier proprement.',
  },
  {
    id: 'judge-black-open-file-pressure',
    source: 'curated',
    fen: '2r2rk1/pp1q1ppp/3bpn2/3p4/3P4/1P2PN2/PB1NBPPP/2RQ1RK1 b - - 0 14',
    orientation: 'b',
    title: 'Équilibre tendu sur la colonne c',
    subtitle: 'Lutte pour la colonne ouverte · Trait aux Noirs',
    expectedVerdict: 'equal',
    dominantFactor: 'activity',
    explanation: 'Les deux camps contestent la colonne c ; la structure est saine des deux côtés.',
  },
  {
    id: 'judge-black-center-advantage',
    source: 'curated',
    fen: 'r1bq1rk1/pp3ppp/2n1pn2/2pp4/3P4/2P1PN2/PP1NBPPP/R1BQ1RK1 b - - 0 9',
    orientation: 'b',
    title: 'Pression noire sur d4',
    subtitle: 'Structure semi-fermée · Trait aux Noirs',
    expectedVerdict: 'equal',
    dominantFactor: 'center',
    explanation: 'Les Noirs exercent une bonne pression sur d4 mais la pyramide blanche c3-d4-e3 reste solide.',
  },
  {
    id: 'judge-white-passed-pawn',
    source: 'curated',
    fen: '3r2k1/5ppp/4P3/8/8/8/5PPP/3R2K1 w - - 0 32',
    orientation: 'w',
    title: 'Pion passé avancé en 6e rangée',
    subtitle: 'Finale de tours · Trait aux Blancs',
    expectedVerdict: 'white-winning',
    dominantFactor: 'pawns',
    explanation: 'Un pion passé en e6 soutenu par une tour active immobilise totalement la défense noire.',
  },
  {
    id: 'judge-black-development-lead',
    source: 'curated',
    fen: 'r1b2rk1/pp2bppp/2n1pn2/q2p4/3P4/2N1P3/PP2BPPP/R1BQK1NR b KQ - 2 9',
    orientation: 'b',
    title: 'Retard de développement blanc',
    subtitle: 'Initiative noire · Trait aux Noirs',
    expectedVerdict: 'black-better',
    dominantFactor: 'king-safety',
    explanation: 'Les Noirs ont déjà roqué et activé leur dame, alors que le roi blanc est encore au centre avec le cavalier en g1.',
  },
  {
    id: 'judge-black-extra-piece',
    source: 'curated',
    fen: 'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/4P3/2NP4/PPP2PPP/R1BQ1RK1 b - - 0 8',
    orientation: 'b',
    title: 'Avantage matériel net pour les Noirs',
    subtitle: 'Cavalier de plus · Trait aux Noirs',
    expectedVerdict: 'black-winning',
    dominantFactor: 'material',
    explanation: 'Les Noirs possèdent un cavalier net de plus avec un roi à l’abri et des pièces actives.',
  },
];
