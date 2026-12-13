import type { EngineDialect, OfficialPersonalityMeta } from '@rcg/shared';
import { OFFICIAL_PERSONALITIES_R4, type OfficialPersonalitySpec } from './officialPersonalitiesR4';
import { OFFICIAL_PERSONALITIES_R5 } from './officialPersonalitiesR5';
import { GRANDMASTER_PERSONALITIES } from './grandmasterPersonalities';
import { CELEBRITY_PERSONALITIES } from './celebrityPersonalities';
import { FANTASY_PERSONALITIES } from './fantasyPersonalities';
import { MAIA_PERSONALITIES } from './maiaPersonalities';
import { GYAL_PERSONALITIES } from './gyalPersonalities';
import { EXTREME_PERSONALITIES } from './extremePersonalities';
import { BEGINNER_PERSONALITIES } from './beginnerPersonalities';

export type { OfficialPersonalitySpec };

export const OFFICIAL_SPECS: OfficialPersonalitySpec[] = [
  ...OFFICIAL_PERSONALITIES_R4,
  ...OFFICIAL_PERSONALITIES_R5,
  ...BEGINNER_PERSONALITIES,
  ...GRANDMASTER_PERSONALITIES,
  ...CELEBRITY_PERSONALITIES,
  ...FANTASY_PERSONALITIES,
  ...MAIA_PERSONALITIES,
  ...GYAL_PERSONALITIES,
  ...EXTREME_PERSONALITIES,
];

function stripSpec(spec: OfficialPersonalitySpec): OfficialPersonalityMeta {
  const { uciOptions: _omit, ...meta } = spec;
  return meta;
}

export const OFFICIAL_PERSONALITIES: OfficialPersonalityMeta[] = OFFICIAL_SPECS.map(stripSpec);

const BY_ID = new Map<string, OfficialPersonalityMeta>(
  OFFICIAL_PERSONALITIES.map((p) => [p.id, p]),
);

const BY_DIALECT_FILE = new Map<string, OfficialPersonalityMeta>(
  OFFICIAL_PERSONALITIES.map((p) => [`${p.dialect}:${p.fileName.toLowerCase()}`, p]),
);

const SPECS_BY_DIALECT_FILE = new Map<string, OfficialPersonalitySpec>(
  OFFICIAL_SPECS.map((p) => [`${p.dialect}:${p.fileName.toLowerCase()}`, p]),
);

const OFFICIAL_FILENAMES = new Set<string>(
  OFFICIAL_PERSONALITIES.map((p) => p.fileName.toLowerCase()),
);

export function getOfficialById(id: string): OfficialPersonalityMeta | undefined {
  return BY_ID.get(id);
}

export function getOfficialByFileName(dialect: EngineDialect, fileName: string): OfficialPersonalityMeta | undefined {
  return BY_DIALECT_FILE.get(`${dialect}:${fileName.toLowerCase()}`);
}

export function getOfficialSpecByFileName(dialect: EngineDialect, fileName: string): OfficialPersonalitySpec | undefined {
  return SPECS_BY_DIALECT_FILE.get(`${dialect}:${fileName.toLowerCase()}`);
}

export function isOfficialFileName(fileName: string): boolean {
  return OFFICIAL_FILENAMES.has(fileName.trim().toLowerCase());
}

export function listOfficialByDialect(dialect: EngineDialect): OfficialPersonalityMeta[] {
  return OFFICIAL_PERSONALITIES.filter((p) => p.dialect === dialect);
}

/** Sérialise un fichier UCI `.txt` complet pour une personnalité officielle. */
export function renderOfficialPersonalityFile(spec: OfficialPersonalitySpec): string {
  const engineLabel = spec.dialect === 'rodent4' ? 'Rodent IV' : spec.dialect === 'rodent5' ? 'Rodent V' : 'Lc0';
  const eloSummary = spec.unboundedStrength ? `${spec.elo} MAX (sans bridage)` : String(spec.elo);
  const lines = [
    `; Personnalité officielle SquareOne — ${spec.name} (${spec.epithet})`,
    `; Moteur : ${engineLabel} · Elo fixe : ${eloSummary} · Tempérament : ${spec.temperament}`,
    ...(spec.dialect === 'lc0'
      ? []
      : spec.unboundedStrength
        ? [`setoption name UCI_LimitStrength value false`]
        : [`setoption name UCI_LimitStrength value true`, `setoption name UCI_Elo value ${Math.max(800, spec.elo)}`]),
  ];
  for (const [key, val] of Object.entries(spec.uciOptions)) {
    lines.push(`setoption name ${key} value ${String(val)}`);
  }
  return lines.join('\n') + '\n';
}
