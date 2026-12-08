export type ArticleTopic =
  | 'center'
  | 'judge'
  | 'tactics'
  | 'strategy'
  | 'mates'
  | 'transitions';

export type ArticleLevel = 'Débutant' | 'Club' | 'Avancé';

export interface ArticleDiagram {
  readonly id: string;
  readonly title: string;
  readonly caption: string;
  readonly fen: string;
  readonly orientation: 'w' | 'b';
  /** Variante démonstrative rejouable pas-à-pas (UCI). */
  readonly lineUci: readonly string[];
  readonly focusSquares?: readonly string[];
}

export interface ArticleChallenge {
  readonly fen: string;
  readonly orientation: 'w' | 'b';
  readonly prompt: string;
  readonly acceptedUci: readonly string[];
  readonly hint: string;
  readonly explanation: string;
}

export interface LearnArticle {
  readonly id: string;
  readonly topic: ArticleTopic;
  readonly level: ArticleLevel;
  readonly readMin: number;
  readonly title: string;
  readonly summary: string;
  readonly paragraphs: readonly string[];
  readonly takeaways: readonly string[];
  readonly diagram: ArticleDiagram;
  readonly challenge: ArticleChallenge;
}

export const ARTICLE_TOPIC_LABELS: Readonly<Record<ArticleTopic, string>> = {
  center: 'Contrôle du centre',
  judge: 'Juger une position',
  tactics: 'Tactique',
  strategy: 'Stratégie',
  mates: 'Figures de mat',
  transitions: 'Phases de jeu',
};
