export interface OpeningBookInfo {
  /** Nom du fichier Polyglot (ex. "sicilian.bin") */
  fileName: string;
  /** Chemin absolu vers le fichier .bin */
  path: string;
  /** Nom lisible sans extension (ex. "sicilian") */
  label: string;
}

export interface OpeningBooksConfig {
  /** Dossier configuré contenant les livres d'ouvertures (.bin), null si non configuré */
  dir: string | null;
  /** Liste des fichiers .bin trouvés dans ce dossier (triés par nom) */
  books: OpeningBookInfo[];
  /** Erreur éventuelle si le dossier persisté est devenu introuvable ou illisible */
  error?: string;
}
