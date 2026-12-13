import type { CompetitionMatchRecord, EngineConfig } from '@rcg/shared';
import type { ArrowSpec, BoardMove, SquareHighlight } from '../components/board/boardTypes';
import type { LearnTab } from '../components/learn/LearnSubNav';
import type { OpeningIndex } from '../domain/openings';
import type { WsClient } from '../services/apiClient';
import { useCenterLab } from './useCenterLab';
import { useMatingPatterns } from './useMatingPatterns';
import { usePositionJudge } from './usePositionJudge';
import { useTacticsStrategy } from './useTacticsStrategy';
import { useLearnArticles } from './useLearnArticles';
import { useCoachMode } from './useCoachMode';
import { useSrsTrainer } from './useSrsTrainer';
import { useTabiyaSparring } from './useTabiyaSparring';
import { useBlindCalculation } from './useBlindCalculation';

export interface LearnBoardSnapshot {
  fen: string;
  turn: 'w' | 'b';
  orientation: 'w' | 'b';
  lastMove: { from: string; to: string } | null;
  inCheck: boolean;
  interactive: boolean;
  humanSide: 'w' | 'b' | null;
  arrows: ArrowSpec[];
  squareHighlights: readonly SquareHighlight[];
  legalTargets: (from: string) => string[];
  needsPromotion: (from: string, to: string) => boolean;
  onMove: (m: BoardMove) => void;
  onFlip: () => void;
  topBannerTitle: string;
  bottomBannerTitle: string;
}

export function useLearnHub(
  active: boolean,
  tab: LearnTab,
  ws: WsClient,
  engines: readonly EngineConfig[],
  openingIndex: OpeningIndex | null,
  playerHistory: readonly CompetitionMatchRecord[] = [],
  coachPersonaId: string | null = null,
) {
  const coach = useCoachMode(active && tab === 'coach', engines, openingIndex, coachPersonaId);
  const srs = useSrsTrainer(active && tab === 'srs', playerHistory);
  const tabiyas = useTabiyaSparring(active && tab === 'tabiyas', engines);
  const calculation = useBlindCalculation(active && tab === 'calculation', engines);
  const center = useCenterLab(active && tab === 'center');
  const mates = useMatingPatterns(active && tab === 'mates');
  const judge = usePositionJudge(active && tab === 'judge', ws, engines);
  const tactics = useTacticsStrategy(active && tab === 'tactics');
  const articles = useLearnArticles(active && tab === 'articles');

  let board: LearnBoardSnapshot | null = null;
  if (active && tab === 'coach') {
    const coachLabel = coach.activePersona ? `Coach ${coach.activePersona.name}` : 'Coach';
    board = {
      ...coach.board,
      onMove: coach.actions.playPlayerMove,
      onFlip: coach.actions.toggleFlip,
      topBannerTitle: `${coachLabel} (${coach.coachStrength === 'max' ? 'Niveau Max' : `${coach.coachStrength} Elo`})${coach.coachThinking ? ' · réfléchit…' : coach.evaluating ? ' · analyse…' : ''}`,
      bottomBannerTitle: coach.pvPreview.preview
        ? `Aperçu variante : ${coach.pvPreview.preview.title}`
        : `Vous (${coach.playerColor === 'w' ? 'Blancs' : 'Noirs'})${coach.waitingToContinue ? ' · en pause' : ''}`,
    };
  } else if (active && tab === 'srs') {
    const c = srs.currentCard;
    board = {
      ...srs.board,
      onMove: srs.actions.playDrillMove,
      onFlip: srs.actions.toggleFlip,
      topBannerTitle: !c
        ? 'Révisions espacées (SRS)'
        : srs.stage === 'fix'
          ? `Flashcard SRS · Coup ${c.moveNumber} (${c.openingName ?? 'Partie'})`
          : `Couleurs inversées · Punir votre gaffe ${c.mistakeSan}`,
      bottomBannerTitle: !c
        ? 'Sélectionnez ou importez des erreurs depuis le Bilan'
        : srs.stage === 'fix'
          ? `Vous (${c.playerColor === 'w' ? 'Blancs' : 'Noirs'}) — Corrigez ${c.mistakeSan}`
          : `Vous (${c.playerColor === 'w' ? 'Noirs' : 'Blancs'}) — Réfutez ${c.mistakeSan}`,
    };
  } else if (active && tab === 'tabiyas') {
    board = {
      ...tabiyas.board,
      onMove: tabiyas.actions.playHumanMove,
      onFlip: tabiyas.actions.toggleFlip,
      topBannerTitle:
        tabiyas.subMode === 'tabiya'
          ? `Tabiya [${tabiyas.activeTabiya.ecoCode}] · ${tabiyas.activeTabiya.name}${tabiyas.engineThinking ? ' · réfléchit…' : ''}`
          : `Théorie humaine (${tabiyas.eloBand})${tabiyas.outOfTheoryMove !== null ? ` · Hors théorie (coup ${tabiyas.outOfTheoryMove})` : ' · En théorie'}`,
      bottomBannerTitle: tabiyas.sideSwap
        ? `Camp inversé (${tabiyas.playerColor === 'w' ? 'Blancs' : 'Noirs'}) · ${tabiyas.sideSwap.remainingMoves} coups restants`
        : `Vous (${tabiyas.playerColor === 'w' ? 'Blancs' : 'Noirs'})`,
    };
  } else if (active && tab === 'calculation') {
    board = {
      ...calculation.board,
      onMove: calculation.actions.handleBoardMove,
      onFlip: calculation.actions.toggleFlip,
      topBannerTitle: `Calcul sans bouger les pièces · ${calculation.activeTitle}`,
      bottomBannerTitle: calculation.grade
        ? `Verdict : Rigueur ${calculation.grade.overallScorePct} %`
        : calculation.inputStage === 'candidates'
          ? `1. Tracez 2–3 candidats (${calculation.playerColor === 'w' ? 'Blancs' : 'Noirs'})`
          : `2. Variante figée (${calculation.imaginedPlies.length}/${calculation.targetPlies} demi-coups)`,
    };
  } else if (active && tab === 'center') {
    board = {
      ...center.board,
      onMove: center.actions.playMove,
      onFlip: center.actions.toggleFlip,
      topBannerTitle:
        center.mode === 'exercises'
          ? `Contrôle du centre · ${center.exercise.title}`
          : 'Contrôle du centre · Bac à sable visuel',
      bottomBannerTitle:
        center.mode === 'exercises'
          ? `Vous (${center.board.orientation === 'w' ? 'Blancs' : 'Noirs'})`
          : 'Exploration libre (Blancs & Noirs)',
    };
  } else if (active && tab === 'mates') {
    board = {
      ...mates.board,
      onMove: mates.actions.playMove,
      onFlip: mates.actions.toggleFlip,
      topBannerTitle: `Figure de mat · ${mates.pattern.name}`,
      bottomBannerTitle:
        mates.mode === 'demo'
          ? 'Démonstration guidée'
          : `Pratique — Trouvez le mat (${mates.board.orientation === 'w' ? 'Blancs' : 'Noirs'})`,
    };
  } else if (active && tab === 'judge') {
    board = {
      ...judge.board,
      onMove: judge.actions.playCandidateMove,
      onFlip: judge.actions.toggleFlip,
      topBannerTitle: `Juger · ${judge.position.title}`,
      bottomBannerTitle: judge.revealed
        ? 'Verdict révélé — Comparez avec Stockfish'
        : `Évaluez la position (${judge.board.turn === 'w' ? 'trait aux Blancs' : 'trait aux Noirs'})`,
    };
  } else if (active && tab === 'tactics') {
    board = {
      ...tactics.board,
      onMove: tactics.actions.playMove,
      onFlip: tactics.actions.toggleFlip,
      topBannerTitle: `${tactics.lesson.category === 'tactics' ? 'Tactique' : 'Stratégie'} · ${tactics.lesson.title}`,
      bottomBannerTitle: `Vous (${tactics.board.orientation === 'w' ? 'Blancs' : 'Noirs'})`,
    };
  } else if (active && tab === 'articles') {
    board = {
      ...articles.board,
      onMove: articles.actions.playChallengeMove,
      onFlip: articles.actions.toggleFlip,
      topBannerTitle: articles.boardMode === 'diagram'
        ? `Diagramme · ${articles.article.diagram.title}`
        : `Défi · ${articles.article.title}`,
      bottomBannerTitle: articles.boardMode === 'diagram'
        ? 'Illustration interactive'
        : `À vous de jouer (${articles.board.orientation === 'w' ? 'Blancs' : 'Noirs'})`,
    };
  }

  return {
    coach,
    srs,
    tabiyas,
    calculation,
    center,
    mates,
    judge,
    tactics,
    articles,
    board,
  };
}
