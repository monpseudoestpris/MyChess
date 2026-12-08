import {
  scoreToPlayerCp,
  scoreToWinPercent,
  type PieceColor,
  type PlyEval,
  type UciScore,
} from '@rcg/shared';
import { pvToSan } from '../chessGame';
import type { OpeningEntry } from '../openings';
import { analyzePositionDangers, type SideDanger } from '../tacticalThreats';
import { estimatePvMaterialDelta } from '../pvExplorer';
import { analyzeCenterControl } from './positionFeatures';

export type CoachVerdict = 'best' | 'excellent' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';

export interface CoachAlternative {
  readonly rank: number;
  readonly uci: string;
  readonly san: string;
  readonly score: UciScore;
  readonly scoreText: string;
  readonly pvUci: string[];
  readonly pvSan: string[];
  readonly isPlayed: boolean;
}

export interface CoachRiskItem {
  readonly id: string;
  readonly severity: 'critical' | 'high' | 'medium';
  readonly title: string;
  readonly detail: string;
  readonly arrow?: { from: string; to: string; label?: string };
  readonly pvUci?: string[];
  readonly pvSan?: string[];
}

export interface CoachMoveFeedback {
  readonly ply: number;
  readonly moveNumber: number;
  readonly side: PieceColor;
  readonly playedUci: string;
  readonly playedSan: string;
  readonly fenBefore: string;
  readonly fenAfter: string;
  readonly verdict: CoachVerdict;
  readonly verdictLabel: string;
  readonly nag: string;
  readonly cpLoss: number;
  readonly winLoss: number;
  readonly evalAfterText: string;
  readonly summary: string;
  readonly openingName?: string;
  readonly openingEco?: string;
  readonly alternatives: readonly CoachAlternative[];
  readonly risks: readonly CoachRiskItem[];
  readonly shouldPause: boolean;
}

export const COACH_VERDICT_META: Readonly<Record<CoachVerdict, { label: string; nag: string }>> = {
  best: { label: 'Meilleur coup', nag: '!' },
  excellent: { label: 'Excellent coup', nag: '' },
  good: { label: 'Bon coup', nag: '' },
  inaccuracy: { label: 'Imprécision', nag: '?!' },
  mistake: { label: 'Erreur', nag: '?' },
  blunder: { label: 'Gaffe', nag: '??' },
};

export function formatScoreForWhite(score: UciScore | undefined, turn: PieceColor): string {
  if (!score) return '—';
  const sign = turn === 'w' ? 1 : -1;
  const v = score.value * sign;
  if (score.kind === 'mate') {
    return v >= 0 ? `+M${Math.abs(v)}` : `-M${Math.abs(v)}`;
  }
  return `${v >= 0 ? '+' : ''}${(v / 100).toFixed(2)}`;
}

export function classifyCoachMove(params: {
  playedUci: string;
  bestMoveUci?: string;
  cpLoss: number;
  winLoss: number;
  allowedMate: boolean;
}): CoachVerdict {
  const { playedUci, bestMoveUci, cpLoss, winLoss, allowedMate } = params;
  if (bestMoveUci && playedUci === bestMoveUci) return 'best';
  if (allowedMate || winLoss >= 20 || cpLoss >= 250) return 'blunder';
  if (winLoss >= 10 || cpLoss >= 120) return 'mistake';
  if (winLoss >= 5 || cpLoss >= 55) return 'inaccuracy';
  if (winLoss <= 1.5 && cpLoss <= 20) return 'excellent';
  return 'good';
}

function buildRisks(params: {
  fenAfter: string;
  side: PieceColor;
  verdict: CoachVerdict;
  evalAfter: PlyEval;
}): CoachRiskItem[] {
  const { fenAfter, side, verdict, evalAfter } = params;
  const risks: CoachRiskItem[] = [];
  const opp: PieceColor = side === 'w' ? 'b' : 'w';

  // 1. Meilleure réfutation / punition adverse si coup moyen ou mauvais (ou avantage fort adverse)
  const topOppLine = evalAfter.lines[0];
  const oppPv = topOppLine?.pv ?? (evalAfter.bestMove ? [evalAfter.bestMove] : []);
  const oppScore = topOppLine?.score ?? evalAfter.score;
  const isQuestionable = verdict === 'inaccuracy' || verdict === 'mistake' || verdict === 'blunder';

  if (oppPv.length > 0 && oppScore) {
    const oppCp = scoreToPlayerCp(oppScore, evalAfter.turn, opp);
    const oppMate = oppScore.kind === 'mate' && (evalAfter.turn === opp ? oppScore.value > 0 : oppScore.value < 0);
    if (isQuestionable || oppMate || oppCp >= 160) {
      const pvSan = pvToSan(fenAfter, oppPv, 10);
      const firstUci = oppPv[0] as string;
      const matDelta = estimatePvMaterialDelta(fenAfter, oppPv, opp, 8);
      const title = oppMate
        ? `Punition : mat forcé en ${Math.abs(oppScore.value)}`
        : verdict === 'blunder'
          ? 'Punition directe de votre gaffe'
          : verdict === 'mistake'
            ? 'Réfutation adverse à craindre'
            : 'Suite adverse qui exploite votre coup';
      const detail = oppMate
        ? `Après ${pvSan[0] ?? firstUci}, le coach dispose d’une séquence de mat forcée.`
        : matDelta >= 2
          ? `Le coach peut jouer ${pvSan[0] ?? firstUci} et gagner environ ${matDelta} pts de matériel (${pvSan.slice(0, 5).join(' ')}).`
          : `Le coach prend l’initiative par ${pvSan.slice(0, 5).join(' ')}.`;
      risks.push({
        id: `coach-punish-${firstUci}`,
        severity: oppMate || verdict === 'blunder' ? 'critical' : verdict === 'mistake' ? 'high' : 'medium',
        title,
        detail,
        arrow: { from: firstUci.slice(0, 2), to: firstUci.slice(2, 4), ...(pvSan[0] ? { label: pvSan[0] } : {}) },
        pvUci: oppPv,
        pvSan,
      });
    }
  }

  // 2. Dangers tactiques concrets sur le camp du joueur (pièces en prise, attaque par pièce moindre, mat en 1)
  const dangers = analyzePositionDangers({ fen: fenAfter, plyEval: evalAfter });
  const playerDangers: SideDanger[] = side === 'w' ? dangers.white : dangers.black;
  for (const d of playerDangers) {
    // Éviter de dupliquer la réfutation moteur déjà ajoutée ci-dessus
    if (d.id.startsWith('engine-') && risks.length > 0) continue;
    const pvSan = d.pvUci && d.pvUci.length > 0 ? pvToSan(fenAfter, d.pvUci, 10) : undefined;
    risks.push({
      id: d.id,
      severity: d.severity,
      title: d.title,
      detail: d.detail ?? 'Menace tactique immédiate sur votre position.',
      ...(d.arrow ? { arrow: d.arrow } : {}),
      ...(d.pvUci ? { pvUci: d.pvUci } : {}),
      ...(pvSan ? { pvSan } : {}),
    });
  }

  return risks.slice(0, 4);
}

export function buildCoachMoveFeedback(params: {
  ply: number;
  side: PieceColor;
  playedUci: string;
  playedSan: string;
  fenBefore: string;
  fenAfter: string;
  evalBefore: PlyEval;
  evalAfter: PlyEval;
  opening?: OpeningEntry | null;
}): CoachMoveFeedback {
  const { ply, side, playedUci, playedSan, fenBefore, fenAfter, evalBefore, evalAfter, opening } = params;
  const moveNumber = Math.ceil(ply / 2);

  const scoreBefore = evalBefore.score ?? evalBefore.lines[0]?.score;
  const scoreAfter = evalAfter.score ?? evalAfter.lines[0]?.score;

  const cpBefore = scoreBefore ? scoreToPlayerCp(scoreBefore, evalBefore.turn, side) : 0;
  const cpAfter = scoreAfter ? scoreToPlayerCp(scoreAfter, evalAfter.turn, side) : 0;
  const cpLoss = Math.max(0, Math.round(cpBefore - cpAfter));

  const winBefore = scoreBefore ? scoreToWinPercent(scoreBefore, evalBefore.turn, side) : 50;
  const winAfter = scoreAfter ? scoreToWinPercent(scoreAfter, evalAfter.turn, side) : 50;
  const winLoss = Math.max(0, Number((winBefore - winAfter).toFixed(1)));

  const opp: PieceColor = side === 'w' ? 'b' : 'w';
  const allowedMate = Boolean(
    scoreAfter &&
    scoreAfter.kind === 'mate' &&
    (evalAfter.turn === opp ? scoreAfter.value > 0 : scoreAfter.value < 0),
  );

  const bestMoveUci = evalBefore.bestMove ?? evalBefore.lines[0]?.pv[0];
  const verdict = classifyCoachMove({
    playedUci,
    bestMoveUci,
    cpLoss,
    winLoss,
    allowedMate,
  });

  const alternatives: CoachAlternative[] = evalBefore.lines.slice(0, 3).map((line) => {
    const firstUci = line.pv[0] ?? '';
    const pvSan = pvToSan(fenBefore, line.pv, 10);
    return {
      rank: line.rank,
      uci: firstUci,
      san: pvSan[0] ?? firstUci,
      score: line.score,
      scoreText: formatScoreForWhite(line.score, evalBefore.turn),
      pvUci: line.pv,
      pvSan,
      isPlayed: firstUci === playedUci,
    };
  });

  const bestAlt = alternatives[0];
  const risks = buildRisks({ fenAfter, side, verdict, evalAfter });
  const centerAfter = analyzeCenterControl(fenAfter);
  const openingPrefix = opening && ply <= 16 ? `${opening.name} (${opening.eco}) — ` : '';

  let summary: string;
  if (verdict === 'best') {
    summary = `${openingPrefix}${playedSan} est le meilleur coup de la position !`;
  } else if (verdict === 'excellent') {
    summary = `${openingPrefix}${playedSan} est excellent (presque aussi fort que ${bestAlt?.san ?? 'la ligne principale'}).`;
  } else if (verdict === 'good') {
    summary = `${openingPrefix}${playedSan} est un coup solide.${bestAlt && !bestAlt.isPlayed ? ` ${bestAlt.san} était une option légèrement plus précise.` : ''}`;
  } else if (verdict === 'inaccuracy') {
    summary = `${openingPrefix}${playedSan} est une imprécision (−${(cpLoss / 100).toFixed(2)}). ${bestAlt ? `${bestAlt.san} gardait une meilleure position.` : ''}`;
  } else if (verdict === 'mistake') {
    summary = `${openingPrefix}${playedSan} est une erreur (−${(cpLoss / 100).toFixed(2)}). ${bestAlt ? `Il fallait préférer ${bestAlt.san}.` : ''}`;
  } else {
    summary = allowedMate
      ? `${openingPrefix}${playedSan} est une gaffe décisive : cela permet un mat forcé ! ${bestAlt ? `${bestAlt.san} sauvait la position.` : ''}`
      : `${openingPrefix}${playedSan} est une grosse gaffe (−${(cpLoss / 100).toFixed(2)}). ${bestAlt ? `${bestAlt.san} était nettement meilleur.` : ''}`;
  }

  if (ply <= 12 && verdict !== 'blunder' && centerAfter.verdict === (side === 'w' ? 'white' : 'black')) {
    summary += ' Bon contrôle du centre.';
  }

  const meta = COACH_VERDICT_META[verdict];
  return {
    ply,
    moveNumber,
    side,
    playedUci,
    playedSan,
    fenBefore,
    fenAfter,
    verdict,
    verdictLabel: meta.label,
    nag: meta.nag,
    cpLoss,
    winLoss,
    evalAfterText: formatScoreForWhite(scoreAfter, evalAfter.turn),
    summary,
    ...(opening ? { openingName: opening.name, openingEco: opening.eco } : {}),
    alternatives,
    risks,
    shouldPause: verdict === 'inaccuracy' || verdict === 'mistake' || verdict === 'blunder',
  };
}
