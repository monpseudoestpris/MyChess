import type { EngineConfig } from '@rcg/shared';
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
) {
  const coach = useCoachMode(active && tab === 'coach', engines, openingIndex);
  const center = useCenterLab(active && tab === 'center');
  const mates = useMatingPatterns(active && tab === 'mates');
  const judge = usePositionJudge(active && tab === 'judge', ws, engines);
  const tactics = useTacticsStrategy(active && tab === 'tactics');
  const articles = useLearnArticles(active && tab === 'articles');

  let board: LearnBoardSnapshot | null = null;
  if (active && tab === 'coach') {
    board = {
      ...coach.board,
      onMove: coach.actions.playPlayerMove,
      onFlip: coach.actions.toggleFlip,
      topBannerTitle: `Coach (${coach.coachStrength === 'max' ? 'Niveau Max' : `${coach.coachStrength} Elo`})${coach.coachThinking ? ' · réfléchit…' : coach.evaluating ? ' · analyse…' : ''}`,
      bottomBannerTitle: coach.pvPreview.preview
        ? `Aperçu variante : ${coach.pvPreview.preview.title}`
        : `Vous (${coach.playerColor === 'w' ? 'Blancs' : 'Noirs'})${coach.waitingToContinue ? ' · en pause' : ''}`,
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
    center,
    mates,
    judge,
    tactics,
    articles,
    board,
  };
}
