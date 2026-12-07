import { describe, expect, it } from 'vitest';
import {
  createDragOrigin,
  hasExceededDragThreshold,
  isPrimaryPointerEvent,
  resolveDropOutcome,
} from '../src/components/board/boardDrag';

describe('boardDrag', () => {
  it('déclenche le glisser sur des micro-déplacements fluides cumulés (régression bug delta-frame)', () => {
    const origin = createDragOrigin('e2', 1, 100, 200);
    // 20 événements successifs de 0.5px chacun = 10px au total (> seuil 4px)
    let triggeredAt = -1;
    for (let i = 1; i <= 20; i++) {
      const y = 200 - i * 0.5;
      if (hasExceededDragThreshold(origin, 100, y)) {
        origin.moved = true;
        triggeredAt = i;
        break;
      }
    }
    expect(triggeredAt).toBe(8); // 8 * 0.5 = 4px
    expect(origin.moved).toBe(true);
  });

  it('reste en mode clic-sélection sous le seuil de tremblement', () => {
    const origin = createDragOrigin('e2', 1, 100, 200);
    expect(hasExceededDragThreshold(origin, 102, 201)).toBe(false);
    expect(resolveDropOutcome(origin, 'e2', ['e3', 'e4'])).toEqual({ kind: 'click-select' });
  });

  it('résout un dépôt légal en mouvement et un dépôt illégal ou hors plateau en snap-back', () => {
    const origin = createDragOrigin('e2', 1, 100, 200);
    origin.moved = true;

    expect(resolveDropOutcome(origin, 'e4', ['e3', 'e4'])).toEqual({
      kind: 'move',
      from: 'e2',
      to: 'e4',
    });
    expect(resolveDropOutcome(origin, 'e5', ['e3', 'e4'])).toEqual({
      kind: 'snap-back',
      from: 'e2',
    });
    expect(resolveDropOutcome(origin, 'e2', ['e3', 'e4'])).toEqual({
      kind: 'snap-back',
      from: 'e2',
    });
    expect(resolveDropOutcome(origin, null, ['e3', 'e4'])).toEqual({
      kind: 'snap-back',
      from: 'e2',
    });
  });

  it('n’accepte que le clic gauche à la souris mais accepte toujours le tactile', () => {
    expect(isPrimaryPointerEvent({ pointerType: 'mouse', button: 0 })).toBe(true);
    expect(isPrimaryPointerEvent({ pointerType: 'mouse', button: 2 })).toBe(false);
    expect(isPrimaryPointerEvent({ pointerType: 'touch', button: 0 })).toBe(true);
    expect(isPrimaryPointerEvent({ pointerType: 'touch' })).toBe(true);
  });
});
