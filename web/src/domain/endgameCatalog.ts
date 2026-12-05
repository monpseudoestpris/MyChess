export type EndgameGroupId = 'mates' | 'pawns' | 'technical' | 'custom';
export type EndgameGoal = 'win' | 'draw';
export type EndgamePieceCode = 'q' | 'r' | 'b' | 'n' | 'p';

export interface MaterialSpec {
  readonly white: readonly EndgamePieceCode[];
  readonly black: readonly EndgamePieceCode[];
}

export interface EndgameConstraints {
  readonly oppositeColorBishops?: boolean;
  readonly sameColorBishops?: boolean;
  readonly whitePawnRank?: readonly [number, number];
  readonly blackPawnRank?: readonly [number, number];
}

export interface EndgameGuide {
  readonly summary: string;
  readonly principles: readonly string[];
  readonly pitfalls: readonly string[];
}

export interface EndgamePreset {
  readonly id: string;
  readonly group: EndgameGroupId;
  readonly name: string;
  readonly shortLabel: string;
  readonly difficulty: 1 | 2 | 3;
  readonly material: MaterialSpec;
  readonly canDefend: boolean;
  readonly defaultGoal: EndgameGoal;
  /** Vérification rapide par le moteur UCI à la génération (utile hors mats élémentaires garantis). */
  readonly verifyWithEngine: boolean;
  readonly isElementaryMate?: boolean;
  readonly constraints?: EndgameConstraints;
  /** Positions classiques (Blancs au trait) mélangées au tirage aléatoire et symétrisables. */
  readonly seedFens?: readonly string[];
  readonly fallbackFen: string;
  readonly guide: EndgameGuide;
}

export const ENDGAME_GROUPS: readonly { id: EndgameGroupId; label: string }[] = [
  { id: 'mates', label: 'Mats élémentaires' },
  { id: 'pawns', label: 'Finales de pions' },
  { id: 'technical', label: 'Finales techniques' },
  { id: 'custom', label: 'Compositeur libre' },
];

export const ENDGAME_PRESETS: readonly EndgamePreset[] = [
  // ---- Mats élémentaires ----
  {
    id: 'krr-k',
    group: 'mates',
    name: '2 Tours vs Roi',
    shortLabel: '2T vs R',
    difficulty: 1,
    material: { white: ['r', 'r'], black: [] },
    canDefend: false,
    defaultGoal: 'win',
    verifyWithEngine: false,
    isElementaryMate: true,
    fallbackFen: '8/8/8/4k3/8/8/1R6/R3K3 w - - 0 1',
    guide: {
      summary: 'Le mat de l’escalier : repoussez le roi adverse rangée par rangée jusqu’au bord sans jamais l’approcher avec votre propre roi.',
      principles: [
        'Coupez le roi adverse sur une rangée (ou colonne) avec une tour.',
        'Faites avancer l’autre tour sur la rangée suivante pour le forcer à reculer.',
        'Si le roi attaque une tour, décalez-la tout à l’opposé de l’échiquier sur la même rangée.',
      ],
      pitfalls: [
        'Évitez de laisser une tour non protégée à portée du roi adverse.',
        'Ne bloquez pas la ligne de vos propres tours avec votre roi.',
      ],
    },
  },
  {
    id: 'kq-k',
    group: 'mates',
    name: 'Dame vs Roi',
    shortLabel: 'D vs R',
    difficulty: 1,
    material: { white: ['q'], black: [] },
    canDefend: false,
    defaultGoal: 'win',
    verifyWithEngine: false,
    isElementaryMate: true,
    fallbackFen: '8/8/8/3k4/8/8/4Q3/4K3 w - - 0 1',
    guide: {
      summary: 'Réduisez progressivement la « boîte » autour du roi adverse, puis approchez votre roi pour conclure au bord.',
      principles: [
        'Placez la dame à distance de cavalier du roi adverse pour le repousser vers un bord.',
        'Une fois le roi confiné sur la dernière rangée, gelez la dame et amenez votre roi.',
        'Concluez par un mat collé (dame protégée par le roi) ou sur la bande.',
      ],
      pitfalls: [
        'Attention au pat ! Laissez toujours au moins deux cases libres au roi adverse tant que votre roi n’est pas arrivé.',
      ],
    },
  },
  {
    id: 'kr-k',
    group: 'mates',
    name: 'Tour vs Roi',
    shortLabel: 'T vs R',
    difficulty: 1,
    material: { white: ['r'], black: [] },
    canDefend: false,
    defaultGoal: 'win',
    verifyWithEngine: false,
    isElementaryMate: true,
    fallbackFen: '8/8/8/4k3/8/8/3R4/4K3 w - - 0 1',
    guide: {
      summary: 'Utilisez votre tour pour couper le roi adverse et votre roi pour prendre l’opposition et le repousser jusqu’au bord.',
      principles: [
        'Coupez le roi adverse avec la tour pour réduire son rectangle.',
        'Amenez votre roi en face du sien (opposition) : donnez alors échec avec la tour pour lui faire perdre une rangée.',
        'Utilisez un coup d’attente de tour pour forcer le roi adverse à entrer en opposition.',
      ],
      pitfalls: [
        'Ne donnez pas d’échecs inutiles sans l’appui de votre roi : il s’échapperait vers le centre.',
        'Surveillez le pat dans les coins.',
      ],
    },
  },
  {
    id: 'kbb-k',
    group: 'mates',
    name: '2 Fous vs Roi',
    shortLabel: '2F vs R',
    difficulty: 2,
    material: { white: ['b', 'b'], black: [] },
    canDefend: false,
    defaultGoal: 'win',
    verifyWithEngine: false,
    isElementaryMate: true,
    constraints: { oppositeColorBishops: true },
    fallbackFen: '8/8/8/4k3/8/8/2BB4/4K3 w - - 0 1',
    guide: {
      summary: 'Les deux fous côte à côte forment un mur infranchissable qui refoule le roi vers un coin avec l’aide du roi.',
      principles: [
        'Placez vos deux fous sur deux diagonales adjacentes pour couper l’échiquier.',
        'Avancez votre roi pour pousser le roi adverse vers un bord, puis vers un coin.',
        'Dans le coin, utilisez un coup de tempo avec un fou pour forcer le mat sans pat.',
      ],
      pitfalls: [
        'Attention au pat quand le roi adverse est coincé sur la case du coin.',
      ],
    },
  },
  {
    id: 'kbn-k',
    group: 'mates',
    name: 'Fou + Cavalier vs Roi',
    shortLabel: 'F+C vs R',
    difficulty: 3,
    material: { white: ['b', 'n'], black: [] },
    canDefend: false,
    defaultGoal: 'win',
    verifyWithEngine: false,
    isElementaryMate: true,
    fallbackFen: '8/8/8/4k3/8/8/2BN4/4K3 w - - 0 1',
    guide: {
      summary: 'Le mat n’est possible que dans un coin de la couleur de votre fou : chassez le roi vers le bon coin par la méthode du W.',
      principles: [
        'Repoussez d’abord le roi adverse sur n’importe quel bord avec roi + fou + cavalier.',
        'Si le roi fuit vers le mauvais coin, manœuvrez le cavalier en « W » (ex. c7-b5-d6-e8) pour le guider vers le coin de la couleur du fou.',
        'Contrôlez les cases de fuite avec le fou pendant que le cavalier alterne la couleur contrôlée.',
      ],
      pitfalls: [
        'Surveillez la règle des 50 coups : le mat demande jusqu’à 33 coups optimaux.',
      ],
    },
  },

  // ---- Finales de pions ----
  {
    id: 'kp-k',
    group: 'pawns',
    name: 'Roi + Pion vs Roi',
    shortLabel: 'R+P vs R',
    difficulty: 1,
    material: { white: ['p'], black: [] },
    canDefend: true,
    defaultGoal: 'win',
    verifyWithEngine: true,
    constraints: { whitePawnRank: [2, 6] },
    seedFens: [
      '4k3/8/8/8/4P3/4K3/8/8 w - - 0 1',
      '8/3k4/8/8/3K4/3P4/8/8 w - - 0 1',
      '8/8/4k3/8/4K3/4P3/8/8 w - - 0 1',
      '8/8/2k5/8/2P1K3/8/8/8 w - - 0 1',
    ],
    fallbackFen: '4k3/8/8/8/4K3/4P3/8/8 w - - 0 1',
    guide: {
      summary: 'Le roi doit précéder son pion pour conquérir les cases clés et prendre l’opposition.',
      principles: [
        'En attaque : placez votre roi devant le pion et visez l’une des trois cases clés (2 rangées devant le pion, ou 1 rangée devant dès la 5e).',
        'Prenez l’opposition directe (rois face à face séparés d’une case, trait à l’adversaire) pour contourner.',
        'En défense : gardez votre roi devant le pion et prenez l’opposition dès que le roi attaquant avance.',
      ],
      pitfalls: [
        'Un pion tour (colonnes a/h) est nul si le roi défenseur atteint le coin de promotion.',
        'Pousser le pion trop tôt avant que votre roi ne soit devant conduit souvent à la nulle.',
      ],
    },
  },
  {
    id: 'kpp-kp',
    group: 'pawns',
    name: '2 Pions vs 1 Pion',
    shortLabel: '2P vs P',
    difficulty: 2,
    material: { white: ['p', 'p'], black: ['p'] },
    canDefend: true,
    defaultGoal: 'win',
    verifyWithEngine: true,
    constraints: { whitePawnRank: [2, 6], blackPawnRank: [3, 7] },
    seedFens: [
      '8/5pk1/8/8/4PP2/5K2/8/8 w - - 0 1',
      '8/2p5/3k4/8/2P5/3K1P2/8/8 w - - 0 1',
    ],
    fallbackFen: '8/5pk1/8/8/4PP2/5K2/8/8 w - - 0 1',
    guide: {
      summary: 'Créez un pion passé éloigné pour détourner le roi adverse ou percez grâce à l’activité de votre roi.',
      principles: [
        'Activez votre roi au centre avant de pousser vos pions.',
        'Servez-vous du pion passé comme leurre pour aller capturer le pion adverse.',
        'Évitez les échanges de pions qui mèneraient à un R+P vs R nul (pion tour ou opposition perdue).',
      ],
      pitfalls: [
        'Laisser le roi adverse bloquer vos deux pions ensemble peut annuler la position.',
      ],
    },
  },
  {
    id: 'pawn-race',
    group: 'pawns',
    name: 'Course de pions passés',
    shortLabel: 'Course P',
    difficulty: 2,
    material: { white: ['p', 'p'], black: ['p', 'p'] },
    canDefend: false,
    defaultGoal: 'win',
    verifyWithEngine: true,
    constraints: { whitePawnRank: [3, 6], blackPawnRank: [3, 6] },
    seedFens: [
      '8/1p6/8/1P4p1/6P1/5k2/8/5K2 w - - 0 1',
      '8/p7/8/1P1k4/6p1/8/6P1/3K4 w - - 0 1',
    ],
    fallbackFen: '8/p7/8/1P1k4/6p1/8/6P1/3K4 w - - 0 1',
    guide: {
      summary: 'Calculez précisément la règle du carré et vérifiez si une promotion arrive avec échec.',
      principles: [
        'Appliquez la règle du carré pour savoir immédiatement si un roi rattrape un pion passé.',
        'Un coup de roi qui s’approche à la fois de son pion et du pion adverse (coup de Réti) fait souvent gagner un tempo.',
        'Vérifiez toujours la géométrie après la double promotion (échecs, enfilades).',
      ],
      pitfalls: [
        'Promouvoir un coup trop tard ou sur une case exposée à un échec décisif.',
      ],
    },
  },

  // ---- Finales techniques classiques ----
  {
    id: 'krp-kr',
    group: 'technical',
    name: 'Tour + Pion vs Tour',
    shortLabel: 'T+P vs T',
    difficulty: 2,
    material: { white: ['r', 'p'], black: ['r'] },
    canDefend: true,
    defaultGoal: 'win',
    verifyWithEngine: true,
    constraints: { whitePawnRank: [4, 7] },
    seedFens: [
      // Lucena (classique gagnante)
      '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1',
      // Variante Lucena sur colonne e
      '3K1k2/4P3/8/8/8/8/7r/3R4 w - - 0 1',
      // Philidor inversée (attaque avec roi actif)
      '4k3/R7/4PK2/8/8/8/8/4r3 w - - 0 1',
    ],
    fallbackFen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1',
    guide: {
      summary: 'La finale pratique la plus fréquente : maîtrisez le pont de Lucena en attaque et la position de Philidor en défense.',
      principles: [
        'Lucena (attaque) : coupez le roi adverse d’une colonne, montez votre tour sur la 4e rangée pour « construire le pont » contre les échecs verticaux.',
        'Philidor (défense) : gardez la tour sur la 6e rangée jusqu’à ce que le pion y avance, puis passez derrière pour donner des échecs par l’arrière.',
        'En finale de tours, l’activité de la tour prime presque toujours sur le matériel.',
      ],
      pitfalls: [
        'En attaque, sortir le roi sans avoir préparé le pont expose à une pluie d’échecs.',
        'En défense, laisser la tour passive sur la 1re rangée est souvent perdant.',
      ],
    },
  },
  {
    id: 'kq-kr',
    group: 'technical',
    name: 'Dame vs Tour',
    shortLabel: 'D vs T',
    difficulty: 3,
    material: { white: ['q'], black: ['r'] },
    canDefend: false,
    defaultGoal: 'win',
    verifyWithEngine: true,
    seedFens: [
      '8/8/3k4/3r4/8/3K4/3Q4/8 w - - 0 1',
      '4k3/4r3/8/8/4Q3/4K3/8/8 w - - 0 1',
    ],
    fallbackFen: '8/8/3k4/3r4/8/3K4/3Q4/8 w - - 0 1',
    guide: {
      summary: 'Repoussez le duo Roi+Tour au bord, puis utilisez des triangulations de dame pour forcer la tour à s’éloigner de son roi et la gagner par fourchette.',
      principles: [
        'Centralisez votre dame et approchez votre roi pour pousser le roi adverse vers le bord.',
        'Quand la tour est collée à son roi (position de Philidor), cherchez un zugzwang par triangulation de dame.',
        'Dès que la tour s’éloigne du roi, chassez-la par des séries d’échecs menant à une double attaque.',
      ],
      pitfalls: [
        'Évitez les enfilades ou les clouages qui permettent au défenseur de sacrifier sa tour contre votre dame ou de forcer le pat.',
      ],
    },
  },
  {
    id: 'kq-kp7',
    group: 'technical',
    name: 'Dame vs Pion en 7e',
    shortLabel: 'D vs P7',
    difficulty: 2,
    material: { white: ['q'], black: ['p'] },
    canDefend: true,
    defaultGoal: 'win',
    verifyWithEngine: true,
    constraints: { blackPawnRank: [2, 2] },
    seedFens: [
      // Pion central (gagnant)
      '8/8/8/8/5K2/8/3kp3/Q7 w - - 0 1',
      // Pion cavalier (gagnant)
      '8/8/8/6K1/8/8/1kp5/Q7 w - - 0 1',
    ],
    fallbackFen: '8/8/8/8/5K2/8/3kp3/Q7 w - - 0 1',
    guide: {
      summary: 'Multipliez les échecs pour forcer le roi adverse à venir devant son propre pion, ce qui vous offre un tempo pour rapprocher votre roi.',
      principles: [
        'Gagnez contre un pion central (d/e) ou cavalier (b/g) en forçant le roi devant son pion puis en approchant votre roi d’une case.',
        'Répétez l’escalier d’échecs jusqu’à ce que votre roi participe au mat ou à la capture du pion.',
        'Contre un pion fou (c/f) ou tour (a/h), le défenseur a des ressources de pat si votre roi est trop loin.',
      ],
      pitfalls: [
        'Ne laissez pas le défenseur promouvoir gratuitement : chaque coup sans échec doit clouer ou contrôler la case de promotion.',
      ],
    },
  },
  {
    id: 'kbp-kb-same',
    group: 'technical',
    name: 'Fous de même couleur',
    shortLabel: 'F+P vs F (même)',
    difficulty: 2,
    material: { white: ['b', 'p'], black: ['b'] },
    canDefend: true,
    defaultGoal: 'win',
    verifyWithEngine: true,
    constraints: { sameColorBishops: true, whitePawnRank: [4, 6] },
    seedFens: [
      '8/4k3/4P3/3K4/5B2/8/3b4/8 w - - 0 1',
    ],
    fallbackFen: '8/4k3/4P3/3K4/5B2/8/3b4/8 w - - 0 1',
    guide: {
      summary: 'Chassez le fou défenseur de la diagonale de contrôle en l’attaquant ou en provoquant un échange de fous gagnant.',
      principles: [
        'Placez votre roi devant le pion ou sur les cases de la couleur opposée au fou adverse.',
        'Utilisez votre fou pour dévier le fou adverse de la diagonale qui surveille la case de promotion.',
        'Vérifiez que la finale de pions résultante après un échange de fous est bien gagnante.',
      ],
      pitfalls: [
        'Un fou adverse actif contrôlant la case de promotion avec un pion tour peut sauver la nulle.',
      ],
    },
  },
  {
    id: 'kbp-kb-opp',
    group: 'technical',
    name: 'Fous de couleurs opposées',
    shortLabel: 'F+2P vs F (opp.)',
    difficulty: 2,
    material: { white: ['b', 'p', 'p'], black: ['b'] },
    canDefend: true,
    defaultGoal: 'win',
    verifyWithEngine: true,
    constraints: { oppositeColorBishops: true, whitePawnRank: [4, 6] },
    seedFens: [
      '8/2b1k3/8/2P2P2/3K4/5B2/8/8 w - - 0 1',
    ],
    fallbackFen: '8/2b1k3/8/2P2P2/3K4/5B2/8/8 w - - 0 1',
    guide: {
      summary: 'Avec deux pions passés éloignés, forcez le fou et le roi adverses à se disperser pour en promouvoir un.',
      principles: [
        'Écartez vos deux pions passés d’au moins deux colonnes pour empêcher un blocus unique.',
        'Avancez les pions sur la couleur de votre propre fou pour limiter le fou adverse, ou créez un sacrifice de diversion.',
        'En défense, construisez un blocus sur la couleur de votre fou.',
      ],
      pitfalls: [
        'Deux pions liés sur la même diagonale peuvent parfois être bloqués par un seul fou et le roi.',
      ],
    },
  },
  {
    id: 'knp-k',
    group: 'technical',
    name: 'Cavalier + Pion vs Roi',
    shortLabel: 'C+P vs R',
    difficulty: 1,
    material: { white: ['n', 'p'], black: [] },
    canDefend: false,
    defaultGoal: 'win',
    verifyWithEngine: true,
    constraints: { whitePawnRank: [3, 6] },
    seedFens: [
      '8/5k2/8/4KP2/3N4/8/8/8 w - - 0 1',
    ],
    fallbackFen: '8/5k2/8/4KP2/3N4/8/8/8 w - - 0 1',
    guide: {
      summary: 'Accompagnez le pion avec votre roi et votre cavalier pour écarter le roi adverse de la case de promotion.',
      principles: [
        'Contrôlez la case devant le pion avec le cavalier et approchez votre roi.',
        'Ne sacrifiez pas le cavalier sauf si la finale R+P vs R obtenue est trivialement gagnante.',
      ],
      pitfalls: [
        'Attention au pion tour (a/h) bloqué en 7e rangée devant un roi adverse : le cavalier ne peut pas perdre un tempo !',
      ],
    },
  },
];

export function getEndgamePreset(id: string): EndgamePreset | undefined {
  return ENDGAME_PRESETS.find((p) => p.id === id);
}

export function createCustomPreset(material: MaterialSpec): EndgamePreset {
  const fmt = (pieces: readonly EndgamePieceCode[]) => {
    if (pieces.length === 0) return 'R';
    const map: Record<EndgamePieceCode, string> = { q: 'D', r: 'T', b: 'F', n: 'C', p: 'P' };
    return `R+${pieces.map((p) => map[p]).join('')}`;
  };
  return {
    id: 'custom',
    group: 'custom',
    name: `Finale libre (${fmt(material.white)} vs ${fmt(material.black)})`,
    shortLabel: `${fmt(material.white)} vs ${fmt(material.black)}`,
    difficulty: 2,
    material,
    canDefend: true,
    defaultGoal: 'win',
    verifyWithEngine: false,
    fallbackFen: '8/8/8/4k3/8/8/4R3/4K3 w - - 0 1',
    guide: {
      summary: 'Position libre générée à partir du matériel choisi. Utilisez les principes généraux des finales : activité du roi, pions passés et coordination des pièces.',
      principles: [
        'Activez votre roi au plus vite : en finale, le roi est une pièce d’attaque.',
        'Créez ou poussez vos pions passés soutenus par vos pièces.',
        'Évitez les simplifications qui mènent à une position théoriquement nulle.',
      ],
      pitfalls: [
        'Vérifiez toujours les menaces de pat avant d’enfermer le roi adverse.',
      ],
    },
  };
}
