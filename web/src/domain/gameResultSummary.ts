import type { GameStatus } from './chessGame';

export interface GameResultContext {
  status: GameStatus;
  whiteName: string;
  blackName: string;
  /** Couleur du joueur humain si partie Humain vs Moteur, sinon `null` (Humain vs Humain ou Moteur vs Moteur). */
  humanColor: 'w' | 'b' | null;
  /** Camp qui avait le trait à la position finale (utile pour expliquer le pat). */
  turnAtEnd: 'w' | 'b';
  /** Vrai si la partie utilisait une pendule. */
  usesClock: boolean;
}

export interface GameResultSummary {
  tone: 'win' | 'loss' | 'draw' | 'neutral';
  scoreLabel: string;
  headline: string;
  subline: string;
  reasonTitle: string;
  explanation: string;
  tip?: string;
}

const SCORE_LABELS: Record<'1-0' | '0-1' | '1/2-1/2', string> = {
  '1-0': '1 – 0',
  '0-1': '0 – 1',
  '1/2-1/2': '½ – ½',
};

/**
 * Construit un résumé clair en français courant de la fin de partie,
 * compréhensible immédiatement par un joueur débutant ou un enfant.
 */
export function describeGameResult(ctx: GameResultContext): GameResultSummary | null {
  const { status, whiteName, blackName, humanColor, turnAtEnd, usesClock } = ctx;
  if (status.result === '*') return null;

  const scoreLabel = SCORE_LABELS[status.result];
  const winnerSide: 'w' | 'b' | null = status.result === '1-0' ? 'w' : status.result === '0-1' ? 'b' : null;
  const loserSide: 'w' | 'b' | null = winnerSide === 'w' ? 'b' : winnerSide === 'b' ? 'w' : null;
  const winnerName = winnerSide === 'w' ? whiteName : winnerSide === 'b' ? blackName : '';
  const loserName = loserSide === 'w' ? whiteName : loserSide === 'b' ? blackName : '';
  const loserColorLabel = loserSide === 'w' ? 'les Blancs' : 'les Noirs';
  const loserKingLabel = loserSide === 'w' ? 'blanc' : 'noir';
  const turnSideLabel = turnAtEnd === 'w' ? `${whiteName} (les Blancs)` : `${blackName} (les Noirs)`;

  let tone: GameResultSummary['tone'] = 'neutral';
  let headline: string;
  let subline: string;

  if (winnerSide === null) {
    tone = 'draw';
    headline = 'Partie nulle';
    subline = `${whiteName} et ${blackName} se partagent le point`;
  } else if (humanColor !== null) {
    if (winnerSide === humanColor) {
      tone = 'win';
      headline = 'Victoire !';
      subline = `Vous avez battu ${loserName}`;
    } else {
      tone = 'loss';
      headline = `${winnerName} gagne`;
      subline = `Défaite avec ${loserColorLabel}`;
    }
  } else {
    tone = 'neutral';
    headline = `${winnerName} gagne`;
    subline = winnerSide === 'w' ? 'Victoire des Blancs' : 'Victoire des Noirs';
  }

  let reasonTitle = 'Partie terminée';
  let explanation = 'La partie est terminée.';
  let tip: string | undefined;

  switch (status.reason) {
    case 'checkmate':
      reasonTitle = 'Échec et mat';
      explanation = `Le roi ${loserKingLabel} (${loserName}) est attaqué et ne dispose d'aucun coup légal pour s'échapper.`;
      break;
    case 'timeout':
      reasonTitle = 'Temps écoulé à la pendule';
      explanation = `${loserName} (${loserColorLabel}) n'avait plus de temps à la pendule (0:00). ${winnerName} remporte donc la partie au temps, même sans échec et mat.`;
      if (usesClock) {
        tip = 'Astuce : pour jouer tranquillement sans limite de temps, choisissez « Sans pendule » (0 min) dans les réglages de partie.';
      }
      break;
    case 'resign':
      reasonTitle = 'Abandon';
      explanation = `${loserName} (${loserColorLabel}) a abandonné la partie.`;
      break;
    case 'stalemate':
      reasonTitle = 'Pat';
      explanation = `${turnSideLabel} n'est pas en échec, mais ne dispose d'aucun coup légal. Aux échecs, c'est une partie nulle.`;
      break;
    case 'repetition':
      reasonTitle = 'Triple répétition';
      explanation = 'La même position s’est produite trois fois sur l’échiquier : la partie est déclarée nulle.';
      break;
    case 'fifty-moves':
      reasonTitle = 'Règle des 50 coups';
      explanation = '50 coups consécutifs ont été joués sans capture ni avance de pion : la partie est déclarée nulle.';
      break;
    case 'insufficient':
      reasonTitle = 'Matériel insuffisant';
      explanation = 'Il ne reste plus assez de pièces sur l’échiquier pour pouvoir forcer un échec et mat.';
      break;
    default:
      if (winnerSide) {
        explanation = `${winnerName} remporte la partie.`;
      }
      break;
  }

  return {
    tone,
    scoreLabel,
    headline,
    subline,
    reasonTitle,
    explanation,
    ...(tip ? { tip } : {}),
  };
}
