import { PERSONALITY_LEAGUES, type OfficialPersonalityMeta, type PersonalityLeague, type TemperamentTag } from '@rcg/shared';

export function getLeagueInfo(league: PersonalityLeague) {
  return PERSONALITY_LEAGUES.find((l) => l.id === league) ?? PERSONALITY_LEAGUES[0]!;
}

export const TEMPERAMENT_OPTIONS: ReadonlyArray<{ id: TemperamentTag; label: string }> = [
  { id: 'agressif', label: 'Agressif' },
  { id: 'tactique', label: 'Tactique' },
  { id: 'romantique', label: 'Romantique' },
  { id: 'positionnel', label: 'Positionnel' },
  { id: 'prophylactique', label: 'Prophylactique' },
  { id: 'solide', label: 'Solide' },
  { id: 'piegeux', label: 'Piégeux' },
  { id: 'universel', label: 'Universel' },
];

export function leagueColorVar(league: PersonalityLeague): string {
  switch (league) {
    case 'debutant': return 'var(--league-debutant)';
    case 'cafe': return 'var(--league-cafe)';
    case 'club': return 'var(--league-club)';
    case 'tournoi': return 'var(--league-tournoi)';
    case 'maitre': return 'var(--league-maitre)';
    case 'elite': return 'var(--league-elite)';
  }
}

export function dialectLabel(dialect: OfficialPersonalityMeta['dialect']): string {
  if (dialect === 'rodent4') return 'Rodent IV';
  if (dialect === 'rodent5') return 'Rodent V';
  return 'Lc0';
}
