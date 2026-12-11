export type EngineDialect = 'rodent4' | 'rodent5' | 'stockfish' | 'lc0' | 'generic-uci';
export type EngineRole = 'white' | 'black' | 'analyzer' | 'advisor';

export interface EngineConfig {
  id: string;
  name: string;
  binaryPath: string;
  args: string[];
  /** Dossier contenant personalities/ (par défaut: dossier du binaire) */
  personalitiesDir?: string;
  /** Dossiers supplémentaires de poids neuronaux Lc0 (.pb / .pb.gz) */
  weightsDirs?: string[];
  dialect: EngineDialect;
  /** Rodent V: lance le moteur avec l'argument `alloptions` */
  allOptions?: boolean;
  /** Options UCI par défaut appliquées à chaque démarrage (ex. Threads, Hash, UCI_ShowWDL) */
  options?: Record<string, string>;
}

export type UciOptionType = 'check' | 'spin' | 'combo' | 'button' | 'string';

export interface UciOption {
  name: string;
  type: UciOptionType;
  default?: string;
  min?: number;
  max?: number;
  vars?: string[];
}

export interface UciScore {
  kind: 'cp' | 'mate';
  value: number;
  bound?: 'lower' | 'upper';
}

export interface UciInfoLine {
  depth?: number;
  seldepth?: number;
  multipv?: number;
  score?: UciScore;
  wdl?: [number, number, number];
  nodes?: number;
  nps?: number;
  timeMs?: number;
  pv?: string[];
}

export interface UciIdentity {
  name?: string;
  author?: string;
}

export interface GoParams {
  wtime?: number;
  btime?: number;
  winc?: number;
  binc?: number;
  movetime?: number;
  depth?: number;
  nodes?: number;
  infinite?: boolean;
}
