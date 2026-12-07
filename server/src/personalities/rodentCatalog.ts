import type { EngineDialect, PersonalityCatalogItem } from '@rcg/shared';

/**
 * Catalogue de métadonnées pour l'éditeur visuel, relevé sur Rodent IV 0.33 (sources `uci_options.cpp`) et
 * Rodent V 1.2.03 (`uci` avec `alloptions`). Les plages sont indicatives : le moteur reste juge.
 * Rodent IV n'expose presque rien en UCI (HIDE_OPTIONS) : ces paramètres ne vivent que dans les fichiers.
 * Chaque entrée porte une description générale (`d`) et l'effet d'une valeur basse (`lo`) / haute (`hi`).
 */
interface Spec { n: string; l: string; d: string; lo: string; hi: string; min: number; max: number; def?: string }

const spin = (dialect: EngineDialect, group: string, specs: Spec[]): PersonalityCatalogItem[] =>
  specs.map(({ n, l, d, lo, hi, min, max, def }) => ({
    name: n, group, label: l, description: d, effect: { low: lo, high: hi }, type: 'spin' as const, min, max,
    ...(def !== undefined ? { default: def } : {}), dialects: [dialect],
  }));

const check = (dialect: EngineDialect, group: string, name: string, label: string, description: string, def: string, lo: string, hi: string): PersonalityCatalogItem =>
  ({ name, group, label, description, effect: { low: lo, high: hi }, type: 'check', default: def, dialects: [dialect] });

const text = (dialect: EngineDialect, group: string, name: string, label: string, description: string): PersonalityCatalogItem =>
  ({ name, group, label, description, type: 'string', dialects: [dialect] });

const PCT = 'Pourcentage : 100 = réglage normal du moteur.';

const R4: PersonalityCatalogItem[] = [
  ...spin('rodent4', 'Force & recherche', [
    { n: 'UCI_Elo', l: 'Elo cible', d: 'Force de jeu visée quand « Limiter la force » est coché.', lo: 'débutant, fait des erreurs grossières', hi: 'force maximale du moteur', min: 800, max: 2800, def: '2800' },
    { n: 'Contempt', l: 'Refus de la nulle', d: 'Attitude face à la nulle : combien il préfère continuer la partie plutôt que partager le point.', lo: 'se contente volontiers de la nulle', hi: 'refuse la nulle, prend des risques pour gagner', min: -100, max: 100, def: '0' },
    { n: 'SlowMover', l: 'Gestion du temps', d: 'Vitesse à laquelle il consomme sa pendule (100 = normal).', lo: 'joue vite, garde du temps', hi: 'réfléchit longtemps à chaque coup', min: 10, max: 500, def: '100' },
    { n: 'Selectivity', l: 'Sélectivité', d: 'Dans quelle mesure la recherche écarte les coups jugés peu prometteurs.', lo: 'examine plus de coups, calcule moins loin', hi: 'très sélectif : calcule loin mais peut rater des coups surprenants', min: 10, max: 500, def: '175' },
    { n: 'SearchSkill', l: 'Précision de recherche', d: 'Qualité du calcul (10 = pleine force). En dessous, il commet des imprécisions « humaines ».', lo: 'calcule mal, rate des tactiques', hi: 'calcul précis', min: 0, max: 10, def: '10' },
  ]),
  check('rodent4', 'Force & recherche', 'UCI_LimitStrength', 'Limiter la force', "Bride le moteur à l'Elo cible.", 'true', 'force maximale', "joue au niveau de l'Elo cible"),
  check('rodent4', 'Force & recherche', 'UseBook', 'Utiliser un livre', "Joue les coups d'ouverture de son livre au lieu de les calculer.", 'true', 'calcule tout dès le premier coup', 'récite la théorie du livre'),
  ...spin('rodent4', 'Style : attaque & roi', [
    { n: 'OwnAttack', l: 'Attaque du roi adverse', d: `Importance de l'attaque contre le roi adverse. ${PCT}`, lo: 'ignore le roi adverse, jeu positionnel', hi: 'se rue sur le roi, quitte à sacrifier', min: 0, max: 500, def: '100' },
    { n: 'OppAttack', l: "Crainte de l'attaque adverse", d: `Importance qu'il accorde aux menaces contre son propre roi. ${PCT}`, lo: 'insouciant, laisse son roi exposé', hi: 'défend son roi en priorité', min: 0, max: 500, def: '100' },
    { n: 'KingTropism', l: 'Pièces vers le roi adverse', d: `Envie de rapprocher ses pièces du roi adverse. ${PCT}`, lo: 'place ses pièces sans viser le roi', hi: 'amasse ses pièces autour du roi adverse', min: 0, max: 500, def: '100' },
    { n: 'PiecePressure', l: 'Pression sur les pièces', d: `Goût pour attaquer les pièces adverses (menaces, fourchettes, clouages). ${PCT}`, lo: 'peu de menaces directes', hi: 'harcèle les pièces adverses', min: 0, max: 500, def: '100' },
    { n: 'PawnShield', l: 'Bouclier de pions', d: `Valeur des pions qui abritent son roi. ${PCT}`, lo: 'avance volontiers les pions de son roque', hi: 'garde son roque intact', min: 0, max: 500, def: '100' },
    { n: 'PawnStorm', l: 'Avalanche de pions', d: `Envie de lancer ses pions contre le roque adverse. ${PCT}`, lo: 'pions sages', hi: 'pousse ses pions vers le roi adverse', min: 0, max: 500, def: '100' },
  ]),
  ...spin('rodent4', 'Style : activité & espace', [
    { n: 'OwnMobility', l: 'Mobilité propre', d: `Importance d'avoir des pièces actives qui contrôlent beaucoup de cases. ${PCT}`, lo: 'accepte des pièces passives', hi: 'cherche toujours des pièces actives', min: 0, max: 500, def: '100' },
    { n: 'OppMobility', l: "Brider l'adversaire", d: `Importance de réduire la mobilité des pièces adverses (jeu prophylactique). ${PCT}`, lo: "laisse l'adversaire s'activer", hi: 'étouffe les pièces adverses', min: 0, max: 500, def: '100' },
    { n: 'FlatMobility', l: 'Mobilité plate', d: `Part de la mobilité comptée sans tenir compte de la qualité des cases. ${PCT}`, lo: 'privilégie les bonnes cases', hi: 'compte chaque case accessible', min: 0, max: 500 },
    { n: 'Lines', l: 'Colonnes ouvertes', d: `Valeur des tours et dames sur colonnes ouvertes ou demi-ouvertes. ${PCT}`, lo: 'néglige les colonnes', hi: 'occupe vite les colonnes ouvertes', min: 0, max: 500, def: '100' },
    { n: 'Outposts', l: 'Avant-postes', d: `Valeur des cases fortes (protégées par un pion) pour cavaliers et fous. ${PCT}`, lo: 'ignore les avant-postes', hi: 'installe ses pièces sur des cases fortes', min: 0, max: 500, def: '100' },
    { n: 'Space', l: 'Espace', d: `Valeur du terrain gagné au centre et dans le camp adverse. ${PCT}`, lo: 'se contente de peu, joue en retrait', hi: 'gagne du terrain, repousse l\'adversaire', min: 0, max: 500, def: '100' },
  ]),
  ...spin('rodent4', 'Matériel', [
    { n: 'Material', l: 'Poids du matériel', d: `Importance globale du matériel face aux autres critères. ${PCT}`, lo: 'sacrifie facilement pour l\'initiative', hi: "s'accroche à chaque pion", min: 0, max: 500, def: '100' },
    { n: 'PawnValueMg', l: 'Pion (milieu)', d: 'Valeur d\'un pion en milieu de partie (référence ≈ 100).', lo: 'lâche des pions facilement', hi: 'défend chaque pion', min: 50, max: 200 },
    { n: 'PawnValueEg', l: 'Pion (finale)', d: 'Valeur d\'un pion en finale.', lo: 'finales de pièces', hi: 'finales de pions, garde ses pions', min: 50, max: 200 },
    { n: 'KnightValueMg', l: 'Cavalier (milieu)', d: 'Valeur d\'un cavalier en milieu de partie.', lo: 'échange volontiers ses cavaliers', hi: 'garde ses cavaliers', min: 200, max: 500 },
    { n: 'KnightValueEg', l: 'Cavalier (finale)', d: 'Valeur d\'un cavalier en finale.', lo: 'cavalier faible en finale', hi: 'cavalier fort en finale', min: 200, max: 500 },
    { n: 'BishopValueMg', l: 'Fou (milieu)', d: 'Valeur d\'un fou en milieu de partie.', lo: 'échange volontiers ses fous', hi: 'garde ses fous', min: 200, max: 500 },
    { n: 'BishopValueEg', l: 'Fou (finale)', d: 'Valeur d\'un fou en finale.', lo: 'fou faible en finale', hi: 'fou fort en finale', min: 200, max: 500 },
    { n: 'RookValueMg', l: 'Tour (milieu)', d: 'Valeur d\'une tour en milieu de partie.', lo: 'sacrifie la qualité facilement', hi: 'ne donne jamais une tour', min: 300, max: 800 },
    { n: 'RookValueEg', l: 'Tour (finale)', d: 'Valeur d\'une tour en finale.', lo: 'tour faible en finale', hi: 'tour forte en finale', min: 300, max: 800 },
    { n: 'QueenValueMg', l: 'Dame (milieu)', d: 'Valeur de la dame en milieu de partie.', lo: 'donne sa dame contre des pièces', hi: 'protège sa dame à tout prix', min: 600, max: 1500 },
    { n: 'QueenValueEg', l: 'Dame (finale)', d: 'Valeur de la dame en finale.', lo: 'dame faible en finale', hi: 'dame forte en finale', min: 600, max: 1500 },
    { n: 'BishopPairMg', l: 'Paire de fous (milieu)', d: 'Bonus pour avoir gardé ses deux fous, en milieu de partie.', lo: 'indifférent à la paire de fous', hi: 'garde la paire de fous', min: 0, max: 150 },
    { n: 'BishopPairEg', l: 'Paire de fous (finale)', d: 'Bonus de la paire de fous en finale.', lo: 'indifférent', hi: 'garde la paire de fous en finale', min: 0, max: 150 },
    { n: 'ExchangeImbalance', l: 'Qualité contre pions', d: 'Valeur d\'une tour contre une pièce mineure (« la qualité »).', lo: 'donne la qualité facilement', hi: 'tient beaucoup à la qualité', min: -50, max: 100 },
    { n: 'MinorVsQueen', l: 'Pièces mineures contre dame', d: 'Préférence entre plusieurs pièces mineures et une dame.', lo: 'préfère la dame', hi: 'préfère les pièces mineures', min: -50, max: 100 },
    { n: 'KnightLikesClosed', l: 'Cavaliers en position fermée', d: 'Bonus des cavaliers quand les pions sont bloqués.', lo: 'aucun goût particulier', hi: 'garde ses cavaliers et ferme le jeu', min: 0, max: 10 },
    { n: 'RookLikesOpen', l: 'Tours en position ouverte', d: 'Bonus des tours quand le jeu est ouvert.', lo: 'aucun goût particulier', hi: 'ouvre le jeu pour ses tours', min: 0, max: 10 },
  ]),
  ...spin('rodent4', 'Garder les pièces', [
    { n: 'KeepPawn', l: 'Garder les pions', d: 'Réticence à échanger ses pions.', lo: 'échange volontiers (négatif = cherche les échanges)', hi: 'évite les échanges de pions', min: -50, max: 100 },
    { n: 'KeepKnight', l: 'Garder les cavaliers', d: 'Réticence à échanger ses cavaliers.', lo: 'échange ses cavaliers', hi: 'garde ses cavaliers', min: -50, max: 100 },
    { n: 'KeepBishop', l: 'Garder les fous', d: 'Réticence à échanger ses fous.', lo: 'échange ses fous', hi: 'garde ses fous', min: -50, max: 100 },
    { n: 'KeepRook', l: 'Garder les tours', d: 'Réticence à échanger ses tours.', lo: 'échange ses tours', hi: 'garde ses tours', min: -50, max: 100 },
    { n: 'KeepQueen', l: 'Garder les dames', d: 'Réticence à échanger les dames.', lo: 'échange les dames vite, vise la finale', hi: 'garde les dames, partie complexe', min: -50, max: 100 },
  ]),
  ...spin('rodent4', 'Structure de pions', [
    { n: 'PassedPawns', l: 'Pions passés', d: `Valeur des pions passés (sans pion adverse devant eux). ${PCT}`, lo: 'peu d\'intérêt pour les pions passés', hi: 'crée et pousse des pions passés', min: 0, max: 500, def: '100' },
    { n: 'PawnStructure', l: 'Structure de pions', d: `Importance d'une structure saine (sans pions faibles). ${PCT}`, lo: 'accepte des pions faibles', hi: 'structure impeccable', min: 0, max: 500, def: '100' },
    { n: 'PawnMass', l: 'Masse de pions', d: `Valeur d'un bloc de pions centraux. ${PCT}`, lo: 'centre de pions secondaire', hi: 'grand centre de pions', min: 0, max: 500, def: '100' },
    { n: 'PawnChains', l: 'Chaînes de pions', d: `Valeur des pions qui se protègent en diagonale (jeu fermé). ${PCT}`, lo: 'pions dispersés', hi: 'chaînes de pions, positions fermées', min: 0, max: 500, def: '100' },
    { n: 'DoubledPawnMg', l: 'Pions doublés', d: 'Pénalité (négative) pour deux pions sur la même colonne.', lo: 'déteste les pions doublés', hi: 'indifférent aux pions doublés', min: -80, max: 0 },
    { n: 'IsolatedPawnMg', l: 'Pions isolés', d: 'Pénalité (négative) pour un pion sans voisin.', lo: 'évite les pions isolés', hi: 'accepte les pions isolés', min: -80, max: 0 },
    { n: 'BackwardPawnMg', l: 'Pions arriérés', d: 'Pénalité (négative) pour un pion resté en arrière.', lo: 'évite les pions arriérés', hi: 'accepte les pions arriérés', min: -80, max: 0 },
  ]),
  ...spin('rodent4', 'Cases & placement', [
    { n: 'PrimaryPstWeight', l: 'Placement des pièces', d: 'Importance des « bonnes cases » apprises pour chaque pièce (développement, centralisation).', lo: 'place ses pièces au hasard, développement naïf', hi: 'développement très classique', min: 0, max: 200 },
    { n: 'SecondaryPstWeight', l: 'Placement secondaire', d: 'Poids d\'une deuxième table de cases, mélangée à la première.', lo: 'table principale seule', hi: 'table secondaire très présente', min: 0, max: 200 },
    { n: 'PrimaryPstStyle', l: 'Style de placement', d: 'Choix de la table de cases principale (0 à 4).', lo: 'style 0', hi: 'style 4', min: 0, max: 4 },
    { n: 'SecondaryPstStyle', l: 'Style secondaire', d: 'Choix de la table de cases secondaire (0 à 4).', lo: 'style 0', hi: 'style 4', min: 0, max: 4 },
    { n: 'FianchBase', l: 'Fianchetto', d: 'Bonus pour un fou en fianchetto (g2/b2).', lo: 'rarement en fianchetto', hi: 'aime le fianchetto', min: 0, max: 50 },
    { n: 'FianchKing', l: 'Fianchetto du roi', d: 'Bonus pour un fou en fianchetto devant son roi roqué.', lo: 'indifférent', hi: 'roque derrière son fianchetto', min: 0, max: 100 },
  ]),
  text('rodent4', 'Livres', 'MainBookFile', 'Livre principal', 'Chemin du livre (relatif au dossier du moteur).'),
  text('rodent4', 'Livres', 'GuideBookFile', 'Livre guide', 'Livre guide du style.'),
];

const R5: PersonalityCatalogItem[] = [
  ...spin('rodent5', 'Évaluation : NNUE / classique', [
    { n: 'nnueWeight', l: 'Poids NNUE', d: 'Part du réseau de neurones dans le jugement des positions (le plus fort, mais « sans style »).', lo: 'réseau éteint, le style décide tout', hi: 'joue comme le réseau, styles atténués', min: 0, max: 256, def: '100' },
    { n: 'hceWeight', l: 'Poids classique (HCE)', d: 'Part de l\'évaluation écrite à la main : c\'est elle que les curseurs de style modifient.', lo: 'les réglages de style ont peu d\'effet', hi: 'les réglages de style dominent', min: 0, max: 256, def: '0' },
  ]),
  ...spin('rodent5', 'Style : attaque & sécurité', [
    { n: 'OppSafety', l: 'Attaque du roi adverse', d: `Importance de mettre en danger le roi adverse. ${PCT}`, lo: 'ignore le roi adverse', hi: 'attaque le roi sans relâche', min: 0, max: 500, def: '100' },
    { n: 'OwnSafety', l: 'Sécurité de son roi', d: `Importance de protéger son propre roi. ${PCT}`, lo: 'insouciant', hi: 'roi bien abrité en priorité', min: 0, max: 500, def: '100' },
    { n: 'OwnThreats', l: 'Menaces créées', d: `Goût pour menacer les pièces adverses (attaques, fourchettes). ${PCT}`, lo: 'peu de menaces', hi: 'multiplie les menaces', min: 0, max: 500, def: '100' },
    { n: 'OppThreats', l: 'Menaces subies', d: `Attention portée aux menaces adverses (anticipation). ${PCT}`, lo: 'néglige les menaces adverses', hi: 'neutralise les menaces avant qu\'elles n\'arrivent', min: 0, max: 500, def: '100' },
    { n: 'kingTropism', l: 'Pièces vers le roi adverse', d: 'Envie de rapprocher ses pièces du roi adverse (0 = neutre).', lo: 'garde ses pièces loin du roi adverse', hi: 'masse ses pièces vers le roi adverse', min: -256, max: 256, def: '0' },
  ]),
  ...spin('rodent5', 'Style : activité', [
    { n: 'OwnMobility', l: 'Mobilité propre', d: `Importance d'avoir des pièces actives. ${PCT}`, lo: 'accepte des pièces passives', hi: 'pièces toujours actives', min: 0, max: 500, def: '100' },
    { n: 'OppMobility', l: "Brider l'adversaire", d: `Importance de réduire la mobilité adverse. ${PCT}`, lo: "laisse l'adversaire s'activer", hi: 'étouffe les pièces adverses', min: 0, max: 500, def: '100' },
    { n: 'forwardness', l: 'Esprit offensif', d: 'Envie d\'avancer ses pièces dans le camp adverse (0 = neutre).', lo: 'reste en retrait', hi: 'envahit le camp adverse', min: -256, max: 256, def: '0' },
    { n: 'likesClosed', l: 'Goût des positions fermées', d: 'Préférence entre positions ouvertes et fermées (0 = neutre).', lo: 'ouvre le jeu', hi: 'ferme le jeu, bloque les pions', min: -256, max: 256, def: '0' },
  ]),
  ...spin('rodent5', 'Matériel & placement', [
    { n: 'OwnMaterial', l: 'Matériel propre', d: `Importance de son propre matériel. ${PCT}`, lo: 'sacrifie facilement', hi: 'ne lâche rien', min: 0, max: 500, def: '100' },
    { n: 'OppMaterial', l: 'Matériel adverse', d: `Envie de prendre le matériel adverse. ${PCT}`, lo: 'peu gourmand', hi: 'prend tout ce qui traîne', min: 0, max: 500, def: '100' },
    { n: 'OwnPST', l: 'Placement propre', d: `Importance de placer ses pièces sur leurs cases idéales. ${PCT}`, lo: 'placement naïf', hi: 'placement très classique', min: 0, max: 500, def: '100' },
    { n: 'OppPST', l: 'Placement adverse', d: `Importance de gêner le placement adverse. ${PCT}`, lo: 'indifférent', hi: 'chasse les pièces bien placées', min: 0, max: 500, def: '100' },
    { n: 'OwnOther', l: 'Autres facteurs propres', d: `Petits critères divers de son côté. ${PCT}`, lo: 'les ignore', hi: 'les amplifie', min: 0, max: 500, def: '100' },
    { n: 'OppOther', l: 'Autres facteurs adverses', d: `Petits critères divers côté adverse. ${PCT}`, lo: 'les ignore', hi: 'les amplifie', min: 0, max: 500, def: '100' },
  ]),
  ...spin('rodent5', 'Structure de pions', [
    { n: 'OwnPawns', l: 'Structure propre', d: `Importance de la qualité de ses pions. ${PCT}`, lo: 'accepte des pions faibles', hi: 'structure impeccable', min: 0, max: 500, def: '100' },
    { n: 'OppPawns', l: 'Structure adverse', d: `Envie de créer des faiblesses de pions chez l'adversaire. ${PCT}`, lo: 'indifférent', hi: 'vise les pions faibles adverses', min: 0, max: 500, def: '100' },
    { n: 'OwnPassers', l: 'Pions passés propres', d: `Valeur de ses pions passés. ${PCT}`, lo: 'peu d\'intérêt', hi: 'pousse ses pions passés', min: 0, max: 500, def: '100' },
    { n: 'OppPassers', l: 'Pions passés adverses', d: `Attention portée aux pions passés adverses. ${PCT}`, lo: 'les laisse avancer', hi: 'les bloque à tout prix', min: 0, max: 500, def: '100' },
  ]),
  ...spin('rodent5', 'Force', [
    { n: 'UCI_Elo', l: 'Elo cible', d: 'Force de jeu visée quand « Limiter la force » est coché.', lo: 'débutant', hi: 'force maximale', min: 800, max: 3000, def: '3000' },
    { n: 'Move Overhead', l: 'Marge de temps (ms)', d: 'Temps réservé par coup pour la latence.', lo: 'utilise tout son temps', hi: 'garde une grosse marge', min: 0, max: 5000, def: '100' },
  ]),
  check('rodent5', 'Force', 'UCI_LimitStrength', 'Limiter la force', "Bride le moteur à l'Elo cible.", 'false', 'force maximale', "joue au niveau de l'Elo cible"),
  check('rodent5', 'Fichiers', 'OwnBook', 'Utiliser un livre', "Joue les coups d'ouverture de ses livres au lieu de les calculer.", 'false', 'calcule tout dès le premier coup', 'récite la théorie du livre'),
  text('rodent5', 'Fichiers', 'NnuePath', 'Réseau NNUE', 'Chemin du réseau (relatif au dossier du moteur).'),
  text('rodent5', 'Fichiers', 'MainBook', 'Livre principal', 'Livre Polyglot principal.'),
  text('rodent5', 'Fichiers', 'GuideBook', 'Livre guide', 'Livre guide.'),
];

const SF: PersonalityCatalogItem[] = [
  ...spin('stockfish', 'Performance', [
    { n: 'Threads', l: 'Threads CPU', d: 'Nombre de cœurs utilisés pour calculer.', lo: 'léger pour la machine', hi: 'plus fort, mais charge le processeur', min: 1, max: 1024, def: '1' },
    { n: 'Hash', l: 'Mémoire Hash (Mo)', d: 'Mémoire réservée pour retenir les positions déjà calculées.', lo: 'économe en mémoire', hi: 'plus efficace sur les longues réflexions', min: 1, max: 33554432, def: '16' },
    { n: 'Move Overhead', l: 'Marge de temps (ms)', d: 'Temps réservé par coup pour éviter les pertes au temps.', lo: 'utilise tout son temps', hi: 'garde une grosse marge', min: 0, max: 5000, def: '10' },
    { n: 'Slow Mover', l: 'Rythme de jeu (%)', d: 'Vitesse d\'utilisation de la pendule (100 = normal).', lo: 'joue vite', hi: 'réfléchit longtemps', min: 10, max: 1000, def: '100' },
  ]),
  ...spin('stockfish', 'Force de jeu', [
    { n: 'Skill Level', l: 'Niveau', d: 'Niveau de jeu global (20 = pleine force).', lo: 'très faible', hi: 'force maximale', min: 0, max: 20, def: '20' },
    { n: 'UCI_Elo', l: 'Elo cible', d: 'Force visée quand « Limiter la force » est coché (1320–3190).', lo: 'joueur de club', hi: 'super grand maître', min: 1320, max: 3190, def: '1320' },
  ]),
  check('stockfish', 'Force de jeu', 'UCI_LimitStrength', 'Limiter la force (Elo)', "Bride le moteur à l'Elo cible.", 'false', 'force maximale', "joue au niveau de l'Elo cible"),
  check('stockfish', 'Analyse & affichage', 'UCI_ShowWDL', 'Afficher WDL', 'Émet les probabilités Gain / Nulle / Perte dans les infos.', 'false', 'évaluation en centipions', 'probabilités affichées'),
  check('stockfish', 'Analyse & affichage', 'Ponder', 'Réflexion continue', 'Réfléchit pendant le temps de l\'adversaire.', 'false', 'se repose pendant votre temps', 'calcule pendant votre temps'),
  check('stockfish', 'Variantes & tables', 'UCI_Chess960', 'Échecs 960 (Fischer)', 'Active les règles de roque Chess960.', 'false', 'échecs classiques', 'règles Chess960'),
  text('stockfish', 'Variantes & tables', 'SyzygyPath', 'Tables Syzygy', 'Chemins vers les tables de finales Syzygy (séparés par :).'),
  text('stockfish', 'Variantes & tables', 'EvalFile', 'Réseau NNUE principal', 'Nom ou chemin du fichier NNUE principal.'),
  text('stockfish', 'Variantes & tables', 'EvalFileSmall', 'Réseau NNUE secondaire', 'Nom ou chemin du petit fichier NNUE.'),
];

export const RODENT_CATALOG: PersonalityCatalogItem[] = [...R4, ...R5, ...SF];
