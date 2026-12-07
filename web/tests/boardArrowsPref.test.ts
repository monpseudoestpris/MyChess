import { describe, expect, it } from 'vitest';
import {
  GAME_ARROWS_STORAGE_KEY,
  loadGameArrowsEnabled,
  saveGameArrowsEnabled,
} from '../src/components/board/boardTypes';

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => { map.set(key, value); },
  };
}

describe('boardArrowsPref', () => {
  it('est désactivé par défaut si aucune préférence n’est enregistrée', () => {
    expect(loadGameArrowsEnabled(createMemoryStorage())).toBe(false);
    expect(loadGameArrowsEnabled(createMemoryStorage({ [GAME_ARROWS_STORAGE_KEY]: '0' }))).toBe(false);
    expect(loadGameArrowsEnabled(createMemoryStorage({ [GAME_ARROWS_STORAGE_KEY]: 'oui' }))).toBe(false);
  });

  it('persiste l’état ON puis OFF via saveGameArrowsEnabled', () => {
    const store = createMemoryStorage();
    saveGameArrowsEnabled(true, store);
    expect(loadGameArrowsEnabled(store)).toBe(true);

    saveGameArrowsEnabled(false, store);
    expect(loadGameArrowsEnabled(store)).toBe(false);
  });

  it('tolère les erreurs de stockage et se replie sur false', () => {
    const broken = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('blocked'); },
    };
    expect(() => saveGameArrowsEnabled(true, broken)).not.toThrow();
    expect(loadGameArrowsEnabled(broken)).toBe(false);
  });
});
