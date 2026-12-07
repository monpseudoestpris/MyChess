/** Seuil en pixels écran à partir duquel un appui devient un glisser-déposer. */
export const DRAG_THRESHOLD_PX = 4;

export interface DragOrigin {
  from: string;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  moved: boolean;
}

export type DropOutcome =
  | { kind: 'click-select' }
  | { kind: 'move'; from: string; to: string }
  | { kind: 'snap-back'; from: string };

/** N'autorise le glisser qu'avec le bouton principal pour la souris (toujours OK au tactile/stylet). */
export function isPrimaryPointerEvent(e: { pointerType?: string; button?: number }): boolean {
  if (e.pointerType === 'mouse' && typeof e.button === 'number') {
    return e.button === 0;
  }
  return true;
}

export function createDragOrigin(
  from: string,
  pointerId: number,
  clientX: number,
  clientY: number,
): DragOrigin {
  return {
    from,
    pointerId,
    startClientX: clientX,
    startClientY: clientY,
    moved: false,
  };
}

/**
 * Évalue si le pointeur a franchi le seuil de glisser par rapport au point d'origine
 * (jamais par rapport à l'événement précédent, afin qu'un mouvement lent et fluide se déclenche).
 */
export function hasExceededDragThreshold(
  origin: DragOrigin,
  clientX: number,
  clientY: number,
  thresholdPx = DRAG_THRESHOLD_PX,
): boolean {
  if (origin.moved) return true;
  return Math.hypot(clientX - origin.startClientX, clientY - origin.startClientY) >= thresholdPx;
}

/** Décide l'action à la relâche du pointeur selon si le glisser a démarré et si la cible est légale. */
export function resolveDropOutcome(
  origin: DragOrigin,
  dropSquare: string | null,
  legalTargets: readonly string[],
): DropOutcome {
  if (!origin.moved) {
    return { kind: 'click-select' };
  }
  if (dropSquare && dropSquare !== origin.from && legalTargets.includes(dropSquare)) {
    return { kind: 'move', from: origin.from, to: dropSquare };
  }
  return { kind: 'snap-back', from: origin.from };
}
