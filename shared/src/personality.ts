import type { EngineDialect } from './uci';

/** Une ligne d'un fichier de personnalité. Les lignes inconnues sont conservées telles quelles. */
export type PersonalityLine =
  | { kind: 'option'; name: string; value: string; style: 'bare' | 'setoption' }
  | { kind: 'raw'; text: string };

export interface PersonalityDocument {
  lines: PersonalityLine[];
}

export interface PersonalityCatalogItem {
  name: string;
  group: string;
  label: string;
  description: string;
  type: 'spin' | 'check' | 'string';
  min?: number;
  max?: number;
  default?: string;
  dialects: EngineDialect[];
}

export interface PersonalityFileInfo {
  fileName: string;
  origin: 'engine' | 'app';
}
