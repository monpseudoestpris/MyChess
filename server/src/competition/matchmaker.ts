import { pickOpponentElo, type CompetitionOpponent, type EngineConfig, type OpeningBookInfo, type PersonalityFileInfo } from '@rcg/shared';

export function proposeOpponent(
  engines: EngineConfig[],
  listPersonalities: (engineId: string) => PersonalityFileInfo[],
  playerElo: number,
  rng: () => number = Math.random,
  books: readonly OpeningBookInfo[] = [],
): CompetitionOpponent {
  if (engines.length === 0) throw new Error('Aucun moteur configuré pour la compétition');

  const officialPool: Array<{ engine: EngineConfig; file: PersonalityFileInfo }> = [];
  for (const engine of engines) {
    for (const file of listPersonalities(engine.id)) {
      if (file.official && file.meta) officialPool.push({ engine, file });
    }
  }

  if (officialPool.length > 0) {
    const targetLow = playerElo - 40;
    const targetHigh = playerElo + 160;
    const inBand = officialPool.filter((c) => c.file.meta!.elo >= targetLow && c.file.meta!.elo <= targetHigh);
    const pool = inBand.length > 0
      ? inBand
      : [...officialPool]
          .sort((a, b) => Math.abs(a.file.meta!.elo - (playerElo + 50)) - Math.abs(b.file.meta!.elo - (playerElo + 50)))
          .slice(0, 5);
    const chosen = pool[Math.floor(rng() * pool.length)]!;
    const meta = chosen.file.meta!;
    const playerColor: 'w' | 'b' = rng() < 0.5 ? 'w' : 'b';
    const canUseBook = chosen.engine.dialect === 'rodent4' || chosen.engine.dialect === 'rodent5';
    const book = canUseBook && books.length > 0 ? books[Math.floor(rng() * books.length)] : undefined;
    return {
      engineId: chosen.engine.id,
      engineName: chosen.engine.name,
      personality: chosen.file.fileName,
      personalityMeta: meta,
      ...(book ? { book } : {}),
      displayName: meta.name,
      elo: meta.elo,
      playerColor,
    };
  }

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
