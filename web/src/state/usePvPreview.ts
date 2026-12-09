import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PieceColor } from '@rcg/shared';
import { Chess } from 'chess.js';
import { buildPvSteps, type PvStep } from '../domain/pvExplorer';
import type { ArrowSpec } from '../components/board/boardTypes';

export type PvPreviewKind = 'best' | 'alt' | 'missed' | 'danger';

export interface PvPreviewRequest {
  id: string;
  title: string;
  kind: PvPreviewKind;
  basePly: number;
  baseFen: string;
  pvUci: readonly string[];
  /** Indice initial (0 = position avant le 1er coup, 1..N = après le coup i). Défaut : 1 */
  initialStep?: number;
  /** Démarre immédiatement la lecture automatique coup par coup */
  autoPlay?: boolean;
}

export interface PvPreviewState {
  id: string;
  title: string;
  kind: PvPreviewKind;
  basePly: number;
  baseFen: string;
  steps: PvStep[];
  /** 0 = position de départ de la variante, 1..steps.length = coup joué */
  stepIndex: number;
  autoPlaying: boolean;
}

const AUTO_PLAY_MS = 1500;

function fenTurn(fen: string): PieceColor {
  return fen.split(' ')[1] === 'b' ? 'b' : 'w';
}

function fenInCheck(fen: string): boolean {
  try {
    return new Chess(fen).inCheck();
  } catch {
    return false;
  }
}

export function usePvPreview(gameKey: string, gamePly: number) {
  const [preview, setPreview] = useState<PvPreviewState | null>(null);
  const lastContextRef = useRef({ gameKey, gamePly });

  // Quitte proprement l'aperçu si l'utilisateur change de coup ou de partie
  useEffect(() => {
    const prev = lastContextRef.current;
    if (prev.gameKey !== gameKey || prev.gamePly !== gamePly) {
      lastContextRef.current = { gameKey, gamePly };
      setPreview(null);
    }
  }, [gameKey, gamePly]);

  // Lecture automatique pas-à-pas jusqu'au bout de la variante
  useEffect(() => {
    if (!preview || !preview.autoPlaying) return;
    if (preview.stepIndex >= preview.steps.length) {
      setPreview((cur) => (cur ? { ...cur, autoPlaying: false } : null));
      return;
    }
    const timer = window.setTimeout(() => {
      setPreview((cur) => {
        if (!cur || !cur.autoPlaying) return cur;
        const next = Math.min(cur.steps.length, cur.stepIndex + 1);
        return {
          ...cur,
          stepIndex: next,
          autoPlaying: next < cur.steps.length,
        };
      });
    }, AUTO_PLAY_MS);
    return () => window.clearTimeout(timer);
  }, [preview]);

  const openPreview = useCallback((req: PvPreviewRequest) => {
    const steps = buildPvSteps(req.baseFen, req.pvUci, 30);
    if (steps.length === 0) return;
    const rawInitial = req.initialStep ?? 1;
    const stepIndex = Math.max(0, Math.min(steps.length, rawInitial));
    setPreview({
      id: req.id,
      title: req.title,
      kind: req.kind,
      basePly: req.basePly,
      baseFen: req.baseFen,
      steps,
      stepIndex,
      autoPlaying: Boolean(req.autoPlay && stepIndex < steps.length),
    });
  }, []);

  const gotoStep = useCallback((index: number) => {
    setPreview((cur) => {
      if (!cur) return null;
      return {
        ...cur,
        stepIndex: Math.max(0, Math.min(cur.steps.length, index)),
        autoPlaying: false,
      };
    });
  }, []);

  const prevStep = useCallback(() => {
    setPreview((cur) => (cur ? { ...cur, stepIndex: Math.max(0, cur.stepIndex - 1), autoPlaying: false } : null));
  }, []);

  const nextStep = useCallback(() => {
    setPreview((cur) => (cur ? { ...cur, stepIndex: Math.min(cur.steps.length, cur.stepIndex + 1), autoPlaying: false } : null));
  }, []);

  const firstStep = useCallback(() => {
    setPreview((cur) => (cur ? { ...cur, stepIndex: 0, autoPlaying: false } : null));
  }, []);

  const lastStep = useCallback(() => {
    setPreview((cur) => (cur ? { ...cur, stepIndex: cur.steps.length, autoPlaying: false } : null));
  }, []);

  const toggleAutoPlay = useCallback(() => {
    setPreview((cur) => {
      if (!cur) return null;
      if (cur.autoPlaying) return { ...cur, autoPlaying: false };
      const restartIndex = cur.stepIndex >= cur.steps.length ? 0 : cur.stepIndex;
      return { ...cur, stepIndex: restartIndex, autoPlaying: true };
    });
  }, []);

  const closePreview = useCallback(() => {
    setPreview(null);
  }, []);

  const boardOverlay = useMemo(() => {
    if (!preview) return null;
    const currentStep = preview.stepIndex > 0 ? preview.steps[preview.stepIndex - 1] ?? null : null;
    const upcomingStep = preview.steps[preview.stepIndex] ?? null;
    const fen = currentStep ? currentStep.fen : preview.baseFen;
    const turn: PieceColor = currentStep ? currentStep.turn : fenTurn(preview.baseFen);
    const inCheck = currentStep ? currentStep.inCheck : fenInCheck(preview.baseFen);
    const lastMove = currentStep ? { from: currentStep.from, to: currentStep.to } : null;
    const arrows: ArrowSpec[] = upcomingStep
      ? [{
          from: upcomingStep.from,
          to: upcomingStep.to,
          rank: preview.kind === 'danger' ? 2 : preview.kind === 'alt' ? 1 : 0,
          tone: preview.kind,
          label: upcomingStep.san,
        }]
      : [];
    return { fen, turn, inCheck, lastMove, arrows };
  }, [preview]);

  return {
    preview,
    boardOverlay,
    actions: {
      openPreview,
      gotoStep,
      prevStep,
      nextStep,
      firstStep,
      lastStep,
      toggleAutoPlay,
      closePreview,
    },
  };
}
