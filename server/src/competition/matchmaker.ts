import { pickOpponentElo, type CompetitionOpponent, type EngineConfig, type OpeningBookInfo, type PersonalityFileInfo } from '@rcg/shared';

export function proposeOpponent(
  engines: EngineConfig[],
  listPersonalities: (engineId: string) => PersonalityFileInfo[],
  playerElo: number,
  rng: () => number = Math.random,
  books: readonly OpeningBookInfo[] = [],
): CompetitionOpponent {
  if (engines.length === 0) throw new Error('Aucun moteur configuré pour la compétition');
  const engine = engines[Math.floor(rng() * engines.length)]!;
  const personalities = listPersonalities(engine.id);
  const picked = personalities.length > 0 ? personalities[Math.floor(rng() * personalities.length)]?.fileName : undefined;
  const elo = pickOpponentElo(playerElo, 800, 2800, rng);
  const playerColor: 'w' | 'b' = rng() < 0.5 ? 'w' : 'b';
  const canUseBook = engine.dialect === 'rodent4' || engine.dialect === 'rodent5';
  const book = canUseBook && books.length > 0 ? books[Math.floor(rng() * books.length)] : undefined;
  const displayName = picked ? `${engine.name} · ${picked.replace(/\.txt$/i, '')}` : engine.name;
  return {
    engineId: engine.id,
    engineName: engine.name,
    ...(picked ? { personality: picked } : {}),
    ...(book ? { book } : {}),
    displayName,
    elo,
    playerColor,
  };
}
