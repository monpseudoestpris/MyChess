import type { EngineDialect, PersonalityCatalogItem } from '@rcg/shared';

/**
 * Catalogue de métadonnées pour l'éditeur visuel, relevé sur Rodent IV 0.33 (fichiers de personnalité
 * fournis) et Rodent V 1.2.03 (`uci` avec `alloptions`). Les plages sont indicatives : le moteur reste juge.
 * Rodent IV n'expose presque rien en UCI (HIDE_OPTIONS) : ces paramètres ne vivent que dans les fichiers.
 */
type Spec = [name: string, label: string, description: string, min: number, max: number, def?: string];

const spin = (dialect: EngineDialect, group: string, specs: Spec[]): PersonalityCatalogItem[] =>
  specs.map(([name, label, description, min, max, def]) => ({
    name, group, label, description, type: 'spin' as const, min, max, ...(def !== undefined ? { default: def } : {}), dialects: [dialect],
  }));

const check = (dialect: EngineDialect, group: string, name: string, label: string, description: string, def: string): PersonalityCatalogItem =>
  ({ name, group, label, description, type: 'check', default: def, dialects: [dialect] });

const text = (dialect: EngineDialect, group: string, name: string, label: string, description: string): PersonalityCatalogItem =>
  ({ name, group, label, description, type: 'string', dialects: [dialect] });

const R4: PersonalityCatalogItem[] = [
  ...spin('rodent4', 'Force & recherche', [
    ['UCI_Elo', 'Elo cible', 'Force cible quand la limitation est active.', 800, 2800, '2800'],
    ['Contempt', 'Contempt', 'Refus de la nulle (positif) ou goût pour la nulle (négatif).', -100, 100, '0'],
    ['SlowMover', 'Gestion du temps', 'Vitesse de consommation du temps (100 = normal).', 10, 500, '100'],
    ['Selectivity', 'Sélectivité', 'Élagage de la recherche (plus haut = plus sélectif).', 0, 200, '175'],
    ['SearchSkill', 'Précision de recherche', 'Qualité de la recherche (10 = maximale).', 0, 10, '10'],
  ]),
  check('rodent4', 'Force & recherche', 'UCI_LimitStrength', 'Limiter la force', 'Active la limitation Elo.', 'true'),
  ...spin('rodent4', 'Style : attaque & roi', [
    ['OwnAttack', 'Attaque propre', "Poids (%) des attaques contre le roi adverse. Plus haut = plus agressif.", 0, 500, '100'],
    ['OppAttack', 'Crainte de l\'attaque adverse', 'Poids (%) accordé aux menaces adverses. Plus haut = plus solide.', 0, 500, '100'],
    ['KingTropism', 'Pièces vers le roi adverse', "Attire les pièces près du roi adverse.", 0, 500, '100'],
    ['PiecePressure', 'Pression des pièces', 'Poids des pièces qui se menacent.', 0, 500, '100'],
    ['PawnShield', 'Bouclier de pions', 'Valeur du bouclier de pions devant le roi.', 0, 500, '100'],
    ['PawnStorm', 'Avalanche de pions', 'Valeur des pions lancés contre le roi adverse.', 0, 500, '100'],
  ]),
  ...spin('rodent4', 'Style : activité & espace', [
    ['OwnMobility', 'Mobilité propre', 'Poids (%) de la mobilité de ses pièces.', 0, 500, '100'],
    ['OppMobility', 'Mobilité adverse', 'Poids (%) accordé à brider l\'adversaire.', 0, 500, '100'],
    ['FlatMobility', 'Mobilité plate', 'Part de mobilité indépendante du type de case.', 0, 500],
    ['Lines', 'Colonnes ouvertes', 'Valeur des tours sur colonnes ouvertes.', 0, 500, '100'],
    ['Outposts', 'Avant-postes', 'Valeur des cases fortes pour les pièces mineures.', 0, 500, '100'],
    ['Space', 'Espace', 'Valeur de l\'espace gagné.', 0, 500, '100'],
  ]),
  ...spin('rodent4', 'Matériel', [
    ['Material', 'Poids du matériel', 'Importance globale du matériel (%).', 0, 500, '100'],
    ['PawnValueMg', 'Pion (milieu)', 'Valeur du pion en milieu de partie.', 50, 200],
    ['PawnValueEg', 'Pion (finale)', 'Valeur du pion en finale.', 50, 200],
    ['KnightValueMg', 'Cavalier (milieu)', 'Valeur du cavalier en milieu de partie.', 200, 500],
    ['KnightValueEg', 'Cavalier (finale)', 'Valeur du cavalier en finale.', 200, 500],
    ['BishopValueMg', 'Fou (milieu)', 'Valeur du fou en milieu de partie.', 200, 500],
    ['BishopValueEg', 'Fou (finale)', 'Valeur du fou en finale.', 200, 500],
    ['RookValueMg', 'Tour (milieu)', 'Valeur de la tour en milieu de partie.', 300, 800],
    ['RookValueEg', 'Tour (finale)', 'Valeur de la tour en finale.', 300, 800],
    ['QueenValueMg', 'Dame (milieu)', 'Valeur de la dame en milieu de partie.', 600, 1500],
    ['QueenValueEg', 'Dame (finale)', 'Valeur de la dame en finale.', 600, 1500],
    ['BishopPairMg', 'Paire de fous (milieu)', 'Bonus de la paire de fous.', 0, 150],
    ['BishopPairEg', 'Paire de fous (finale)', 'Bonus de la paire de fous en finale.', 0, 150],
    ['ExchangeImbalance', 'Qualité contre pions', 'Valeur de l\'avantage de qualité.', -50, 100],
    ['MinorVsQueen', 'Pièces mineures vs dame', 'Préférence pour les pièces mineures contre la dame.', -50, 100],
  ]),
  ...spin('rodent4', 'Garder les pièces', [
    ['KeepPawn', 'Garder les pions', 'Réticence à échanger les pions.', -50, 100],
    ['KeepKnight', 'Garder les cavaliers', 'Réticence à échanger les cavaliers.', -50, 100],
    ['KeepBishop', 'Garder les fous', 'Réticence à échanger les fous.', -50, 100],
    ['KeepRook', 'Garder les tours', 'Réticence à échanger les tours.', -50, 100],
    ['KeepQueen', 'Garder les dames', 'Réticence à échanger les dames.', -50, 100],
  ]),
  ...spin('rodent4', 'Structure de pions', [
    ['PassedPawns', 'Pions passés', 'Valeur des pions passés.', 0, 500, '100'],
    ['PawnStructure', 'Structure de pions', 'Poids global de la structure.', 0, 500, '100'],
    ['PawnMass', 'Masse de pions', 'Valeur d\'une masse centrale de pions.', 0, 500, '100'],
    ['PawnChains', 'Chaînes de pions', 'Valeur des chaînes de pions.', 0, 500, '100'],
    ['DoubledPawnMg', 'Pions doublés (milieu)', 'Malus (négatif).', -80, 0],
    ['IsolatedPawnMg', 'Pions isolés (milieu)', 'Malus (négatif).', -80, 0],
    ['BackwardPawnMg', 'Pions arriérés (milieu)', 'Malus (négatif).', -80, 0],
  ]),
  ...spin('rodent4', 'Cases & placement', [
    ['PrimaryPstWeight', 'Tables de cases principales', 'Poids des tables de placement.', 0, 200],
    ['SecondaryPstWeight', 'Tables de cases secondaires', 'Poids secondaire.', 0, 200],
    ['PrimaryPstStyle', 'Style de table principal', 'Index du style de table.', 0, 10],
    ['SecondaryPstStyle', 'Style de table secondaire', 'Index du style de table.', 0, 10],
    ['FianchBase', 'Fianchetto (base)', 'Valeur du fianchetto.', 0, 50],
    ['FianchKing', 'Fianchetto (roi)', 'Valeur du fianchetto devant le roi.', 0, 50],
  ]),
  text('rodent4', 'Livres', 'MainBookFile', 'Livre principal', 'Chemin du livre (relatif au dossier du moteur).'),
  text('rodent4', 'Livres', 'GuideBookFile', 'Livre guide', 'Livre guide du style.'),
];

const R5: PersonalityCatalogItem[] = [
  ...spin('rodent5', 'Évaluation : NNUE / classique', [
    ['nnueWeight', 'Poids NNUE', 'Part du réseau de neurones (0 = désactivé).', 0, 256, '100'],
    ['hceWeight', 'Poids classique (HCE)', 'Part de l\'évaluation écrite à la main.', 0, 256, '0'],
  ]),
  ...spin('rodent5', 'Style : attaque & sécurité', [
    ['OppSafety', 'Attaque du roi adverse', 'Poids (%) de la sécurité du roi adverse. Plus haut = plus agressif.', 0, 500, '100'],
    ['OwnSafety', 'Sécurité de son roi', 'Poids (%) de la sécurité de son propre roi. Plus haut = plus solide.', 0, 500, '100'],
    ['OwnThreats', 'Menaces propres', 'Poids des menaces créées.', 0, 500, '100'],
    ['OppThreats', 'Menaces adverses', 'Poids des menaces subies.', 0, 500, '100'],
    ['kingTropism', 'Pièces vers le roi adverse', 'Attire les pièces près du roi adverse.', -256, 256, '0'],
  ]),
  ...spin('rodent5', 'Style : activité', [
    ['OwnMobility', 'Mobilité propre', 'Poids (%) de la mobilité.', 0, 500, '100'],
    ['OppMobility', 'Mobilité adverse', 'Poids (%) accordé à brider l\'adversaire.', 0, 500, '100'],
    ['forwardness', 'Esprit offensif', 'Préférence pour avancer ses pièces.', -256, 256, '0'],
    ['likesClosed', 'Goût des positions fermées', 'Positif : aime les positions fermées ; négatif : ouvertes.', -256, 256, '0'],
  ]),
  ...spin('rodent5', 'Matériel & placement', [
    ['OwnMaterial', 'Matériel propre', 'Poids (%) du matériel.', 0, 500, '100'],
    ['OppMaterial', 'Matériel adverse', 'Poids (%) du matériel adverse.', 0, 500, '100'],
    ['OwnPST', 'Placement propre', 'Poids des tables de cases.', 0, 500, '100'],
    ['OppPST', 'Placement adverse', 'Poids des tables de cases adverses.', 0, 500, '100'],
    ['OwnOther', 'Autres facteurs propres', 'Facteurs d\'évaluation divers.', 0, 500, '100'],
    ['OppOther', 'Autres facteurs adverses', 'Facteurs d\'évaluation divers adverses.', 0, 500, '100'],
  ]),
  ...spin('rodent5', 'Structure de pions', [
    ['OwnPawns', 'Pions propres', 'Poids de la structure de pions.', 0, 500, '100'],
    ['OppPawns', 'Pions adverses', 'Poids de la structure adverse.', 0, 500, '100'],
    ['OwnPassers', 'Pions passés propres', 'Poids des pions passés.', 0, 500, '100'],
    ['OppPassers', 'Pions passés adverses', 'Poids des pions passés adverses.', 0, 500, '100'],
  ]),
  ...spin('rodent5', 'Force', [
    ['UCI_Elo', 'Elo cible', 'Force cible quand la limitation est active.', 800, 3000, '3000'],
    ['Move Overhead', 'Marge de temps (ms)', 'Temps réservé par coup pour la latence.', 0, 5000, '100'],
  ]),
  check('rodent5', 'Force', 'UCI_LimitStrength', 'Limiter la force', 'Active la limitation Elo.', 'false'),
  text('rodent5', 'Fichiers', 'NnuePath', 'Réseau NNUE', 'Chemin du réseau (relatif au dossier du moteur).'),
  text('rodent5', 'Fichiers', 'MainBook', 'Livre principal', 'Livre Polyglot principal.'),
  text('rodent5', 'Fichiers', 'GuideBook', 'Livre guide', 'Livre guide.'),
];

const SF: PersonalityCatalogItem[] = [
  ...spin('stockfish', 'Performance', [
    ['Threads', 'Threads CPU', 'Nombre de cœurs utilisés pour la recherche.', 1, 1024, '1'],
    ['Hash', 'Mémoire Hash (Mo)', 'Taille de la table de transposition en mégaoctets.', 1, 33554432, '16'],
    ['Move Overhead', 'Marge de temps (ms)', 'Temps réservé par coup pour éviter les pertes au temps.', 0, 5000, '10'],
    ['Slow Mover', 'Rythme de jeu (%)', 'Vitesse d\'utilisation de la pendule (100 = normal).', 10, 1000, '100'],
  ]),
  ...spin('stockfish', 'Force de jeu', [
    ['Skill Level', 'Niveau (Skill Level)', 'Niveau de jeu global (0 = très faible, 20 = maximal).', 0, 20, '20'],
    ['UCI_Elo', 'Elo cible', 'Force cible quand UCI_LimitStrength est actif (1320–3190).', 1320, 3190, '1320'],
  ]),
  check('stockfish', 'Force de jeu', 'UCI_LimitStrength', 'Limiter la force (Elo)', 'Active la limitation de force selon UCI_Elo.', 'false'),
  check('stockfish', 'Analyse & affichage', 'UCI_ShowWDL', 'Afficher WDL', 'Émet les probabilités Gain / Nulle / Perte dans les infos.', 'false'),
  check('stockfish', 'Analyse & affichage', 'Ponder', 'Réflexion continue (Ponder)', 'Réfléchit sur le temps de l\'adversaire.', 'false'),
  check('stockfish', 'Variantes & tables', 'UCI_Chess960', 'Échecs 960 (Fischer)', 'Active les règles de roque Chess960.', 'false'),
  text('stockfish', 'Variantes & tables', 'SyzygyPath', 'Tables Syzygy', 'Chemins vers les tables de finales Syzygy (séparés par :).'),
  text('stockfish', 'Variantes & tables', 'EvalFile', 'Réseau NNUE principal', 'Nom ou chemin du fichier NNUE principal.'),
  text('stockfish', 'Variantes & tables', 'EvalFileSmall', 'Réseau NNUE secondaire', 'Nom ou chemin du petit fichier NNUE.'),
];

export const RODENT_CATALOG: PersonalityCatalogItem[] = [...R4, ...R5, ...SF];
