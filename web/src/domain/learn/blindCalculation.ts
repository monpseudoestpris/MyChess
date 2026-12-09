import { Chess } from 'chess.js';
import { scoreToWinPercent, type PieceColor, type PieceType, type PlyEval } from '@rcg/shared';
import type { ArrowSpec, SquareHighlight } from '../../components/board/boardTypes';
import { pvToSan } from '../chessGame';

export interface ImaginedPly {
  readonly index: number;
  readonly side: PieceColor;
  readonly uci: string;
  readonly san: string;
  readonly from: string;
  readonly to: string;
  readonly piece: PieceType;
  readonly fenAfter: string;
}

export interface VirtualLegalMove {
  readonly uci: string;
  readonly san: string;
  readonly from: string;
  readonly to: string;
  readonly piece: PieceType;
}

export interface VirtualPositionSnapshot {
  readonly fen: string;
  readonly turn: PieceColor;
  readonly inCheck: boolean;
  readonly isGameOver: boolean;
  readonly isCheckmate: boolean;
  readonly legalMoves: readonly VirtualLegalMove[];
}

export interface CalculationStudy {
  readonly id: string;
  readonly title: string;
  readonly theme: 'sacrifice' | 'zwischenzug' | 'defense' | 'breakthrough';
  readonly themeLabel: string;
  readonly difficulty: 1 | 2 | 3;
  readonly fen: string;
  readonly targetPlies: 3 | 4;
  readonly prompt: string;
  readonly referenceLineUci: readonly string[];
  readonly explanation: string;
}

export interface PlyVerificationDetail {
  readonly plyIndex: number;
  readonly side: PieceColor;
  readonly isPlayerTurn: boolean;
  readonly imaginedUci: string;
  readonly imaginedSan: string;
  readonly engineBestUci?: string;
  readonly engineBestSan?: string;
  /** Perte en Win% du camp qui joue ce demi-coup par rapport au meilleur choix moteur. */
  readonly winLossPct: number;
  readonly verdict: 'optimal' | 'sound' | 'soft-reply' | 'inaccurate';
  readonly comment: string;
}

export type BlindCalcVerdict = 'master' | 'hope-chess' | 'good-start' | 'missed';

export interface BlindCalculationGrade {
  readonly overallScorePct: number;
  readonly verdict: BlindCalcVerdict;
  readonly summary: string;
  readonly candidateHit: boolean | null;
  readonly rootBestSan?: string;
  readonly rootBestPvSan: readonly string[];
  readonly plies: readonly PlyVerificationDetail[];
}

export const CALCULATION_STUDIES: readonly CalculationStudy[] = [
  {
    id: 'greek-gift-classic',
    title: 'Sacrifice classique en h7',
    theme: 'sacrifice',
    themeLabel: 'Sacrifice & extraction',
    difficulty: 1,
    fen: 'r1bq1rk1/ppp2ppp/2n1pn2/3p4/2PP4/2NBPN2/PP3PPP/R1BQK2R w KQ - 0 8',
    targetPlies: 3,
    prompt: 'Calculez si un sacrifice thématique ou une suite centrale forcée fonctionne, ou choisissez le développement le plus précis sur 3 demi-coups.',
    referenceLineUci: ['c4d5', 'e6d5', 'c1d2'],
    explanation: 'Ici Bxh7+ serait prématuré car le Cavalier f6 défend h7 ! Le calcul froid réfute l’intuition impulsive et privilégie la clarification centrale cxd5 exd5.',
  },
  {
    id: 'real-greek-gift',
    title: 'Le vrai Cadeau Grec (Bxh7+)',
    theme: 'sacrifice',
    themeLabel: 'Sacrifice sur le roque',
    difficulty: 1,
    fen: 'rnbq1rk1/ppp1bppp/4p3/3pP3/3P4/2NB1N2/PPP2PPP/R1BQK2R w KQ - 2 7',
    targetPlies: 3,
    prompt: 'Le Cavalier f6 a disparu et e5 ferme le centre : visualisez l’extraction du Roi noir en 3 demi-coups sans toucher aux pièces.',
    referenceLineUci: ['d3h7', 'g8h7', 'f3g5'],
    explanation: '1.Fxh7+! Rxh7 2.Cg5+ ouvre la diagonale d1-h5 à la Dame blanche avec attaque décisive que le Roi recule en g8 ou avance en g6.',
  },
  {
    id: 'smothered-prep',
    title: 'Échec double & mat étouffé',
    theme: 'sacrifice',
    themeLabel: 'Combinaison forcée',
    difficulty: 2,
    fen: 'r4rk1/pp3ppp/2p5/4N3/2B5/1Q6/PP3PPP/R5K1 w - - 0 16',
    targetPlies: 3,
    prompt: 'Visualisez la géométrie Dame + Cavalier sur la diagonale a2-g8 contre f7/g8.',
    referenceLineUci: ['c4f7', 'g8h8', 'e5g6'],
    explanation: 'Après 1.Fxf7+! (si ...Txf7 2.Dxf7+ Rh8 3.Df8#), la meilleure défense 1...Rh8 se heurte à 2.Cg6+! hxg6 3.Dh3#.',
  },
  {
    id: 'back-rank-deflection',
    title: 'Déviation de la dernière rangée',
    theme: 'sacrifice',
    themeLabel: 'Déviation tactique',
    difficulty: 1,
    fen: '3r2k1/pp3ppp/2q5/8/8/2Q3P1/PP3P1P/3R2K1 w - - 0 22',
    targetPlies: 3,
    prompt: 'Visualisez jusqu’au bout la prise en d8, l’unique interposition adverse et la conclusion sur la 8e rangée.',
    referenceLineUci: ['d1d8', 'c6e8', 'd8e8'],
    explanation: '1.Txd8+! force l’interposition désespérée 1...De8, suivie de 2.Txe8# (ou 2.Dxg7+ si autre configuration) grâce à la case de fuite g3 déjà ouverte côté blanc.',
  },
  {
    id: 'zwischenzug-capture',
    title: 'Coup intermédiaire (Zwischenzug)',
    theme: 'zwischenzug',
    themeLabel: 'Coup intermédiaire',
    difficulty: 2,
    fen: 'r2q1rk1/ppp2ppp/2n5/3p4/3Pn1b1/2NBB3/PPP2PPP/R2Q1RK1 w - - 0 10',
    targetPlies: 3,
    prompt: 'Au lieu d’un échange passif, calculez comment interroger le Fou g4 et le Cavalier e4 en 3 demi-coups.',
    referenceLineUci: ['d1g4', 'e4c3', 'b2c3'],
    explanation: 'Le Cavalier e4 n’était pas défendu après l’élimination tactique de g4 : compter les défenseurs réels évite les illusions optiques.',
  },
  {
    id: 'only-move-defense-f7',
    title: 'Défense de sang-froid (coup unique)',
    theme: 'defense',
    themeLabel: 'Défense unique',
    difficulty: 2,
    fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq - 5 4',
    targetPlies: 3,
    prompt: 'Trait aux Noirs face à l’attaque Fegatello sur f7 : trouvez la seule parade saine et votre réaction sur exd5.',
    referenceLineUci: ['d7d5', 'e4d5', 'c6a5'],
    explanation: '1...d5! coupe net le Fou c4 ; après 2.exd5, il faut éviter 2...Cxd5?! (3.Cxf7!) et jouer 2...Ca5! qui attaque le Fou c4.',
  },
  {
    id: 'pin-break-queen-sac',
    title: 'Mat de Légal en embuscade',
    theme: 'sacrifice',
    themeLabel: 'Clouage relatif',
    difficulty: 2,
    fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 4 4',
    targetPlies: 3,
    prompt: 'Évaluez si 1.Cxe5 fonctionne déjà ici ou si un coup préparatoire h3 s’impose d’abord !',
    referenceLineUci: ['h2h3', 'g4h5', 'f3e5'],
    explanation: 'Ici le Cavalier c6 défend e5 et d4 : 1.Cxe5? Cxe5 perd simplement une pièce ! 1.h3 interroge d’abord le Fou avant d’exploiter la diagonale.',
  },
  {
    id: 'pawn-breakthrough-3v3',
    title: 'Percée des trois pions',
    theme: 'breakthrough',
    themeLabel: 'Percée de finale',
    difficulty: 3,
    fen: '8/ppp5/8/PPP5/8/8/6k1/4K3 w - - 0 1',
    targetPlies: 3,
    prompt: 'Trois pions face à trois pions avec les Rois éloignés : visualisez la percée qui crée un pion passé inarrêtable en 3 demi-coups.',
    referenceLineUci: ['b5b6', 'c7b6', 'a5a6'],
    explanation: '1.b6! sacrifie le pion central : sur 1...cxb6, 2.a6! bxa6 3.c6 file à Dame ; sur 1...axb6, 2.c6! bxc6 3.a6 gagne symétriquement.',
  },
  {
    id: 'rook-seventh-skewer',
    title: 'Enfilade géométrique de Tour',
    theme: 'zwischenzug',
    themeLabel: 'Géométrie de finale',
    difficulty: 2,
    fen: '8/R7/4k3/4P3/5K2/8/1r6/8 w - - 0 42',
    targetPlies: 3,
    prompt: 'Calculez comment forcer l’avance du pion e5 tout en parant les échecs latéraux de la Tour noire.',
    referenceLineUci: ['a7a6', 'e6d5', 'f4f5'],
    explanation: '1.Ta6+! repousse le Roi noir de la case de blocus e6 avant d’approcher le Roi blanc en f5 pour escorter e6.',
  },
  {
    id: 'knight-fork-clearance',
    title: 'Dégagement de case & fourchette royale',
    theme: 'sacrifice',
    themeLabel: 'Attraction & fourchette',
    difficulty: 2,
    fen: 'r2q2k1/ppp2ppp/2n5/3pN3/3P4/2PB4/P4PPP/R2Q2K1 w - - 0 15',
    targetPlies: 3,
    prompt: 'Le Roi noir est vulnérable sur les cases blanches : calculez 3 demi-coups précis en anticipant la meilleure réponse noire.',
    referenceLineUci: ['d3h7', 'g8h7', 'd1h5'],
    explanation: '1.Fxh7+! Rxh7 (sur 1...Rf8, 2.Df3 gagne f7) 2.Dh5+ Rg8 3.Dxf7+ suivi de Dh5/Cg6 démolit l’abri royal.',
  },
  {
    id: 'defensive-stalemate-resource',
    title: 'Ressource défensive de pat / perpétuel',
    theme: 'defense',
    themeLabel: 'Sauvetage en finale',
    difficulty: 3,
    fen: '6k1/5p1p/6p1/8/8/2r5/5PPP/3R2K1 b - - 0 30',
    targetPlies: 3,
    prompt: 'Trait aux Noirs avec un pion d’avance : activez votre Roi ou votre Tour sur 3 demi-coups sans permettre le contre-jeu sur la 8e rangée.',
    referenceLineUci: ['g8g7', 'g2g3', 'c3c2'],
    explanation: '1...Rg7! élimine définitivement tout thème de mat du couloir avant d’envahir la 2e traverse par ...Tc2.',
  },
  {
    id: 'quiet-rook-lift',
    title: 'Coup tranquille d’ascenseur de Tour',
    theme: 'breakthrough',
    themeLabel: 'Coup tranquille',
    difficulty: 3,
    fen: 'r4rk1/pp1nqppp/2p1p3/3pP3/3P1P2/2PB4/PP2Q1PP/R4RK1 w - - 0 14',
    targetPlies: 4,
    prompt: 'Position d’attaque Est-Indienne / Française : planifiez une suite de 4 demi-coups préparant la marée à l’aile Roi tout en anticipant ...f5 ou ...c5.',
    referenceLineUci: ['f1f3', 'f7f5', 'e5f6', 'd7f6'],
    explanation: 'L’ascenseur 1.Tf3! prépare Th3 ; si les Noirs tentent de fermer par 1...f5, la prise en passant 2.exf6! Cxf6 ouvre la colonne e sur le pion arriéré e6.',
  },
];

export function buildVirtualPosition(
  startFen: string,
  pliesUci: readonly string[],
): VirtualPositionSnapshot {
  const chess = new Chess(startFen);
  for (const uci of pliesUci) {
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promotion = uci[4] as 'q' | 'r' | 'b' | 'n' | undefined;
    try {
      const res = chess.move({ from, to, ...(promotion ? { promotion } : {}) });
      if (!res) break;
    } catch {
      break;
    }
  }
  const verbose = chess.moves({ verbose: true });
  return {
    fen: chess.fen(),
    turn: chess.turn(),
    inCheck: chess.inCheck(),
    isGameOver: chess.isGameOver(),
    isCheckmate: chess.isCheckmate(),
    legalMoves: verbose.map((m) => ({
      uci: `${m.from}${m.to}${m.promotion ?? ''}`,
      san: m.san,
      from: m.from,
      to: m.to,
      piece: m.piece as PieceType,
    })),
  };
}

export function replayImaginedPlies(startFen: string, pliesUci: readonly string[]): ImaginedPly[] {
  const chess = new Chess(startFen);
  const out: ImaginedPly[] = [];
  for (let i = 0; i < pliesUci.length; i++) {
    const uci = pliesUci[i]!;
    const side = chess.turn();
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promotion = uci[4] as 'q' | 'r' | 'b' | 'n' | undefined;
    let mv;
    try {
      mv = chess.move({ from, to, ...(promotion ? { promotion } : {}) });
    } catch {
      break;
    }
    if (!mv) break;
    out.push({
      index: i,
      side,
      uci: `${mv.from}${mv.to}${mv.promotion ?? ''}`,
      san: mv.san,
      from: mv.from,
      to: mv.to,
      piece: mv.piece as PieceType,
      fenAfter: chess.fen(),
    });
  }
  return out;
}

/** Valide et convertit une saisie SAN ou UCI sur la position virtuelle atteinte après `pliesUci`. */
export function resolveVirtualMoveInput(
  startFen: string,
  pliesUci: readonly string[],
  rawInput: string,
): VirtualLegalMove | null {
  const cleaned = rawInput.trim();
  if (!cleaned) return null;
  const snap = buildVirtualPosition(startFen, pliesUci);
  const lower = cleaned.toLowerCase();

  // Correspondance UCI exacte (ex: e2e4, e7e8q)
  const byUci = snap.legalMoves.find((m) => m.uci.toLowerCase() === lower);
  if (byUci) return byUci;

  // Normalisation notation française éventuelle (C->N, F->B, T->R, D->Q, R->K) si majuscule initiale
  const normalizedFr = cleaned
    .replace(/^C(?=[a-h1-8x])/u, 'N')
    .replace(/^F(?=[a-h1-8x])/u, 'B')
    .replace(/^T(?=[a-h1-8x])/u, 'R')
    .replace(/^D(?=[a-h1-8x])/u, 'Q')
    .replace(/^R(?=[a-h1-8x])/u, 'K');

  const stripCheck = (s: string) => s.replace(/[+#!?]+$/g, '');
  const targetA = stripCheck(cleaned);
  const targetB = stripCheck(normalizedFr);

  return (
    snap.legalMoves.find(
      (m) => stripCheck(m.san) === targetA || stripCheck(m.san) === targetB,
    ) ?? null
  );
}

/** Construit les flèches numérotées (#1..#4 + candidats C1..C3) sur l'échiquier figé. */
export function buildCalculationBoardOverlay(
  startFen: string,
  candidateUcis: readonly string[],
  imaginedPlies: readonly ImaginedPly[],
  playerColor: PieceColor,
): { arrows: ArrowSpec[]; squareHighlights: SquareHighlight[] } {
  const arrows: ArrowSpec[] = [];
  const highlightsMap = new Map<string, SquareHighlight>();

  // Flèches des coups candidats au 1er coup (affichées tant que la ligne n'est pas en cours ou en fond discret)
  if (imaginedPlies.length === 0) {
    candidateUcis.forEach((uci, idx) => {
      if (uci.length < 4) return;
      const san = pvToSan(startFen, [uci], 1)[0] ?? uci;
      arrows.push({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        rank: idx + 1,
        tone: 'missed',
        label: `C${idx + 1} ${san}`,
      });
    });
  }

  for (const ply of imaginedPlies) {
    const isMine = ply.side === playerColor;
    const stepNum = ply.index + 1;
    arrows.push({
      from: ply.from,
      to: ply.to,
      rank: isMine ? 0 : 2,
      tone: isMine ? 'best' : 'danger',
      label: `#${stepNum} ${ply.san}`,
    });
    highlightsMap.set(ply.to, {
      square: ply.to,
      color: isMine ? '#6fd18e' : '#e7786a',
      opacity: 0.28,
      badge: `#${stepNum}`,
    });
  }

  return {
    arrows,
    squareHighlights: [...highlightsMap.values()],
  };
}

function bestWinPctAt(evalNode: PlyEval | undefined, perspective: PieceColor): number | null {
  if (!evalNode) return null;
  const topScore = evalNode.lines[0]?.score ?? evalNode.score;
  if (!topScore) return null;
  return scoreToWinPercent(topScore, evalNode.turn, perspective);
}

/**
 * Évalue la rigueur d'une séquence calculée à l'aveugle à partir des évaluations Stockfish `0..N`.
 * Détecte spécifiquement le « hope chess » (réponse adverse imaginée trop faible par rapport à la meilleure défense).
 */
export function gradeBlindCalculation(params: {
  readonly startFen: string;
  readonly playerColor: PieceColor;
  readonly candidateUcis: readonly string[];
  readonly imaginedPlies: readonly ImaginedPly[];
  readonly plyEvals: ReadonlyMap<number, PlyEval>;
}): BlindCalculationGrade {
  const { startFen, playerColor, candidateUcis, imaginedPlies, plyEvals } = params;
  const rootEval = plyEvals.get(0);
  const rootBestUci = rootEval?.bestMove ?? rootEval?.lines[0]?.pv[0];
  const rootBestSan = rootBestUci ? (pvToSan(startFen, [rootBestUci], 1)[0] ?? rootBestUci) : undefined;
  const rootBestPvUci = rootEval?.lines[0]?.pv ?? (rootBestUci ? [rootBestUci] : []);
  const rootBestPvSan = rootBestPvUci.length > 0 ? pvToSan(startFen, [...rootBestPvUci], 5) : [];

  const details: PlyVerificationDetail[] = [];
  let hopeChessDetected = false;
  let firstMoveLoss = 0;
  let followUpLoss = 0;

  let curFen = startFen;
  for (let i = 0; i < imaginedPlies.length; i++) {
    const ply = imaginedPlies[i]!;
    const before = plyEvals.get(i);
    const after = plyEvals.get(i + 1);
    const mover = ply.side;
    const isPlayerTurn = mover === playerColor;

    const bestUci = before?.bestMove ?? before?.lines[0]?.pv[0];
    const bestSan = bestUci ? (pvToSan(curFen, [bestUci], 1)[0] ?? bestUci) : undefined;

    const winBefore = bestWinPctAt(before, mover);
    const winAfter = bestWinPctAt(after, mover);
    const exactMatch = bestUci === ply.uci;
    const rawLoss =
      exactMatch || winBefore === null || winAfter === null
        ? 0
        : Math.max(0, Math.round((winBefore - winAfter) * 10) / 10);

    let verdict: PlyVerificationDetail['verdict'];
    let comment: string;

    if (isPlayerTurn) {
      if (i === 0) firstMoveLoss = rawLoss;
      else followUpLoss = Math.max(followUpLoss, rawLoss);

      if (rawLoss <= 3.5) {
        verdict = 'optimal';
        comment = exactMatch
          ? `${ply.san} est le choix numéro 1 de Stockfish.`
          : `${ply.san} est d’une précision équivalente au choix de Stockfish (${bestSan ?? 'meilleur'}, −${rawLoss} % Win).`;
      } else if (rawLoss <= 8.5) {
        verdict = 'sound';
        comment = `${ply.san} reste jouable (−${rawLoss} % Win), mais ${bestSan ?? 'une alternative'} était plus tranchant.`;
      } else {
        verdict = 'inaccurate';
        comment = `${ply.san} lâche −${rawLoss} % Win — Stockfish préfère nettement ${bestSan ?? 'un autre coup'}.`;
      }
    } else {
      // Tour adverse imaginé : vérifie si le joueur a anticipé la vraie résistance !
      if (rawLoss <= 5.0) {
        verdict = 'optimal';
        comment = exactMatch
          ? `Excellente lucidité : ${ply.san} est bien la défense la plus coriace.`
          : `Défense réaliste anticipée (${ply.san}, proche de ${bestSan ?? 'la meilleure défense'}).`;
      } else {
        verdict = 'soft-reply';
        hopeChessDetected = true;
        comment = `Défense complaisante (« hope chess ») : ${ply.san} concède ${rawLoss} % Win. L’adversaire résisterait beaucoup mieux par ${bestSan ?? 'un autre coup'} !`;
      }
    }

    details.push({
      plyIndex: i,
      side: mover,
      isPlayerTurn,
      imaginedUci: ply.uci,
      imaginedSan: ply.san,
      ...(bestUci ? { engineBestUci: bestUci } : {}),
      ...(bestSan ? { engineBestSan: bestSan } : {}),
      winLossPct: rawLoss,
      verdict,
      comment,
    });
    curFen = ply.fenAfter;
  }

  let candidateHit: boolean | null = null;
  if (candidateUcis.length > 0) {
    candidateHit =
      (rootBestUci !== undefined && candidateUcis.includes(rootBestUci)) ||
      (imaginedPlies[0] !== undefined &&
        candidateUcis.includes(imaginedPlies[0].uci) &&
        firstMoveLoss <= 3.5);
  }

  // Calcul d'un score pédagogique sur 100
  const penalty =
    firstMoveLoss * 2.2 +
    followUpLoss * 1.6 +
    (hopeChessDetected ? 22 : 0) +
    (candidateHit === false ? 8 : 0);
  const overallScorePct = Math.max(0, Math.min(100, Math.round(100 - penalty)));

  let verdict: BlindCalcVerdict;
  let summary: string;
  if (firstMoveLoss > 8.5) {
    verdict = 'missed';
    summary = `Dès le 1er coup, la variante choisie laisse échapper l’évaluation${rootBestSan ? ` (comparez avec ${rootBestSan})` : ''}.`;
  } else if (hopeChessDetected) {
    verdict = 'hope-chess';
    summary = 'Votre coup initial est intéressant, mais vous avez calculé une défense adverse trop coopérative ! Rejouez la réfutation Stockfish.';
  } else if (followUpLoss > 8.5) {
    verdict = 'good-start';
    summary = 'Bon premier coup et bonne défense anticipée, mais la suite au 3e demi-coup manque de précision.';
  } else {
    verdict = 'master';
    summary = 'Calcul chirurgical : premier coup juste, meilleure résistance adverse anticipée et suite précise.';
  }

  return {
    overallScorePct,
    verdict,
    summary,
    candidateHit,
    ...(rootBestSan ? { rootBestSan } : {}),
    rootBestPvSan,
    plies: details,
  };
}
