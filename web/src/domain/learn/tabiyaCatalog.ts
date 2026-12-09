import type { HumanOpeningMoveStat, HumanOpeningPositionNode, PieceColor } from '@rcg/shared';
import type { SquareHighlight } from '../../components/board/boardTypes';

export interface TabiyaDefinition {
  readonly id: string;
  readonly name: string;
  readonly subtitle: string;
  readonly ecoCode: string;
  /** Préfixe ECO utilisé pour tirer une vraie partie modèle dans la base .si5. */
  readonly dbEcoFilter: string;
  readonly defaultSide: PieceColor;
  readonly fen: string;
  readonly summary: string;
  readonly whitePlans: readonly [string, string, string];
  readonly blackPlans: readonly [string, string, string];
  readonly structuralHighlights: readonly SquareHighlight[];
  readonly recommendedOpponent: string;
}

export const TABIYA_CATALOG: readonly TabiyaDefinition[] = [
  {
    id: 'carlsbad',
    name: 'Structure de Carlsbad',
    subtitle: 'Attaque de minorité vs Attaque sur l’aile Roi',
    ecoCode: 'D36',
    dbEcoFilter: 'D3',
    defaultSide: 'w',
    fen: 'r1bq1rk1/pp1nbppp/2p1pn2/3p2B1/2PP4/2NBPN2/PPQ2PPP/R4RK1 w - - 6 10',
    summary: 'Issue de la variante d’échange du Gambit Dame (cxd5 exd5), cette structure oppose l’attaque de minorité blanche (b2-b4-b5 pour créer un pion arriéré en c6) au jeu actif noir sur l’aile Roi.',
    whitePlans: [
      'Préparer l’avance b2-b4-b5 avec Ta1-b1 pour affaiblir le pion noir c6.',
      'Contrôler la case d’avant-poste c5 et empêcher la libération ...c6-c5.',
      'Échanger le fou de cases blanches adverse si les Noirs visent h2.',
    ],
    blackPlans: [
      'Installer un Cavalier indélogeable en e4 soutenu par ...f5.',
      'Transférer les pièces lourdes vers l’aile Roi (De8-h5 ou Tf8-e8-e6).',
      'Freiner b4-b5 par ...a5 au moment opportun.',
    ],
    structuralHighlights: [
      { square: 'c6', color: '#e7786a', opacity: 0.34, badge: 'c6' },
      { square: 'b5', color: '#e5c481', opacity: 0.32, badge: 'b5' },
      { square: 'e4', color: '#6fd18e', opacity: 0.3, badge: 'e4' },
    ],
    recommendedOpponent: 'Maia 1600 ou Maître Séverin l’Équarrisseur',
  },
  {
    id: 'iqp-d4',
    name: 'Pion Dame Isolé (IQP)',
    subtitle: 'Dynamisme & rupture d4-d5 vs Blocus en d5',
    ecoCode: 'D42',
    dbEcoFilter: 'D4',
    defaultSide: 'w',
    fen: 'r1bq1rk1/pp2bppp/2n1pn2/8/3P4/2NB1N2/PP3PPP/R1BQR1K1 w - - 0 11',
    summary: 'Le pion blanc isolé en d4 offre de l’espace, des colonnes ouvertes (c et e) et l’avant-poste e5, mais devient une cible fixe en finale si les Noirs échangent les pièces mineures.',
    whitePlans: [
      'Éviter les échanges de pièces mineures et viser l’aile Roi (Fc2 + Dd3, batterie sur h7).',
      'Calculer en permanence la rupture dynamique d4-d5 pour ouvrir toutes les lignes.',
      'Utiliser la case forte e5 pour un Cavalier soutenu par Te1.',
    ],
    blackPlans: [
      'Verrouiller fermement la case de blocus d5 avec un Cavalier (jamais avec un pion).',
      'Échanger trois paires de pièces mineures pour entrer dans une finale supérieure.',
      'Mettre le pion d4 sous pression directe (Ff6, Td8, Cc6).',
    ],
    structuralHighlights: [
      { square: 'd4', color: '#e8b85a', opacity: 0.38, badge: 'IQP' },
      { square: 'd5', color: '#e7786a', opacity: 0.34, badge: 'd5' },
      { square: 'e5', color: '#6fd18e', opacity: 0.32, badge: 'e5' },
    ],
    recommendedOpponent: 'Nimzowitsch ou Maia 1700',
  },
  {
    id: 'kid-mar-del-plata',
    name: 'Chaîne Est-Indienne Fermée',
    subtitle: 'Course d’assauts sur ailes opposées (c4-c5 vs ...f5-f4)',
    ecoCode: 'E99',
    dbEcoFilter: 'E9',
    defaultSide: 'b',
    fen: 'r1bq1rk1/ppp1n1bp/3p1np1/3Pp3/2P1P3/2N1BP2/PP2B1PP/R2QNRK1 b - - 3 11',
    summary: 'Le centre est totalement verrouillé (d5/e4 contre d6/e5) : chaque camp attaque du côté où pointe sa chaîne de pions — les Blancs percent à l’aile Dame par c4-c5, les Noirs lancent une marée humaine sur le Roi blanc par ...f5-f4-g5.',
    whitePlans: [
      'Ouvrir la colonne c le plus vite possible par b2-b4 et c4-c5 (quitte à sacrifier un pion).',
      'Infiltrer un Cavalier en b6 ou c7 sur les cases blanches affaiblies.',
      'Garder son sang-froid à l’aile Roi et défendre la 2e rangée (Tf2, Ff1).',
    ],
    blackPlans: [
      'Pousser ...f7-f5 puis ...f4 pour enfermer le Fou blanc de cases noires.',
      'Lancer la tempête de pions ...g5-g4-h5 avec transfert Rf7 / Th8 / Dg8.',
      'Sacrifier en h3 ou g4 dès que les pièces lourdes noires convergent sur le Roi.',
    ],
    structuralHighlights: [
      { square: 'c5', color: '#6fd18e', opacity: 0.34, badge: 'c5' },
      { square: 'f5', color: '#e7786a', opacity: 0.38, badge: 'f5' },
      { square: 'f4', color: '#e8b85a', opacity: 0.3, badge: 'f4' },
    ],
    recommendedOpponent: 'Kasparov, Tal ou Kenji « Vent Divin »',
  },
  {
    id: 'maroczy-bind',
    name: 'Étau de Maroczy & Hérisson',
    subtitle: 'Compression spatiale (c4+e4) vs Ressort explosif (...b5 / ...d5)',
    ecoCode: 'B38',
    dbEcoFilter: 'B3',
    defaultSide: 'w',
    fen: 'r2q1rk1/1p1nbppp/p2ppn2/8/2P1P3/2N1B3/PP1NBPPP/R2Q1RK1 w - - 2 12',
    summary: 'Les pions blancs c4 et e4 confisquent la case d5. Les Noirs se replient sur les trois premières rangées en « Hérisson » (pions a6, b6, d6, e6) en guettant l’instant précis pour faire exploser la position par ...b5 ou ...d5.',
    whitePlans: [
      'Maintenir un contrôle absolu de d5 et b5 (f3, Tc1, Dd2, Tfd1).',
      'Grignoter de l’espace sans créer de faiblesses permanentes derrière ses pions.',
      'Préparer lentement b2-b4 ou f4 seulement quand ...d5 et ...b5 sont neutralisés.',
    ],
    blackPlans: [
      'Placer les pièces en ressort derrière les pions (Fb7, Tc8, Dc7, Te8).',
      'Surveiller en permanence les deux ruptures libératrices ...b6-b5 et ...d6-d5.',
      'Harceler le pion e4 dès que les Blancs s’aventurent trop loin.',
    ],
    structuralHighlights: [
      { square: 'd5', color: '#e5c481', opacity: 0.38, badge: 'd5' },
      { square: 'b5', color: '#e7786a', opacity: 0.32, badge: 'b5' },
    ],
    recommendedOpponent: 'Madame Paranoïa ou Karpov',
  },
  {
    id: 'french-advance',
    name: 'Chaîne Française d’Avance',
    subtitle: 'Siège de la base d4 vs Assaut sur l’aile Roi',
    ecoCode: 'C02',
    dbEcoFilter: 'C02',
    defaultSide: 'b',
    fen: 'r1b1k2r/pp2nppp/1qn1p3/3pP3/3P4/P1PB1N2/2P2PPP/R1BQK2R b KQkq - 2 9',
    summary: 'Selon le précepte de Nimzowitsch, les Noirs attaquent la base de la chaîne blanche (d4) avec ...c5, ...Cc6, ...Db6 et ...Cf5, tandis que les Blancs défendent d4 et profitent de leur espace en e5 pour viser h7.',
    whitePlans: [
      'Surprotéger solidement le pion d4 (c3, Fe3/Fb2) sans céder la case b2.',
      'Chasser ou échanger le Cavalier noir qui vise f5.',
      'Lancer h2-h4-h5 et utiliser le Fou d3 contre le roque noir.',
    ],
    blackPlans: [
      'Accumuler le maximum de pression sur d4 et b2 (Cc6, Db6, Cf5, Fd7).',
      'Échanger son mauvais Fou de cases blanches par ...Fa6 ou ...Fb5.',
      'Retarder le petit roque tant que le sacrifice grec Fxh7+ est dangereux.',
    ],
    structuralHighlights: [
      { square: 'd4', color: '#e7786a', opacity: 0.38, badge: 'd4' },
      { square: 'e5', color: '#6fd18e', opacity: 0.32, badge: 'e5' },
      { square: 'f5', color: '#e5c481', opacity: 0.3, badge: 'f5' },
    ],
    recommendedOpponent: 'Général Tortue ou Korchnoï',
  },
  {
    id: 'sicilian-dragon',
    name: 'Sicilienne Dragon (Roques opposés)',
    subtitle: 'Attaque yougoslave h4-h5 vs Contre-feu sur la colonne c',
    ecoCode: 'B78',
    dbEcoFilter: 'B7',
    defaultSide: 'w',
    fen: 'r1bq1rk1/pp2ppbp/2np1np1/8/3NP3/2N1BP2/PPPQ2PP/2KR1B1R w - - 5 10',
    summary: 'La position la plus tranchante des échecs : chaque camp a roqué du côté opposé. Un seul temps perdu décide de la partie entre h4-h5 + Bh6 côté Blancs et le sacrifice thématique de qualité ...Txc3 côté Noirs.',
    whitePlans: [
      'Pousser h2-h4-h5 sans perdre un seul temps et échanger le Fou Dragon par Fh6.',
      'Jouer Fc4 pour clouer f7 et empêcher la libération centrale ...d6-d5.',
      'Protéger son Roi en b1 (Rb1) contre les sacrifices sur la colonne c.',
    ],
    blackPlans: [
      'Doubler sur la colonne c (Tc8, Da5) et préparer le sacrifice de qualité ...Txc3.',
      'Chercher à tout prix le contre-coup central ...d6-d5 ou l’avance ...b5-b4.',
      'Préserver le Fou g7 (...Fh8 sur Fh6) tant qu’il rayonne sur b2.',
    ],
    structuralHighlights: [
      { square: 'h5', color: '#6fd18e', opacity: 0.34, badge: 'h5' },
      { square: 'c3', color: '#e7786a', opacity: 0.38, badge: 'Txc3' },
      { square: 'g7', color: '#e5c481', opacity: 0.3, badge: 'Fg7' },
    ],
    recommendedOpponent: 'Baron Von Boulet ou Topalov',
  },
  {
    id: 'hanging-pawns',
    name: 'Pions Pendants (c5 + d5)',
    subtitle: 'Phalange mobile vs Cibles vulnérables au blocus',
    ecoCode: 'D58',
    dbEcoFilter: 'D5',
    defaultSide: 'b',
    fen: 'r2q1rk1/pb2bppp/1p2pn2/2pp4/3P4/1P1BPN2/PB1N1PPP/R2Q1RK1 b - - 0 11',
    summary: 'Côte à côte sur une colonne semi-ouverte, les pions pendants c5 et d5 contrôlent un immense éventail de cases centrales mais deviennent très fragiles si l’adversaire force l’avance de l’un d’eux et bloque la paire.',
    whitePlans: [
      'Mettre une pression directe sur c5 et d5 (Tc1, De2, Ce5, dxc5 au bon moment).',
      'Forcer l’avance ...c4 ou ...d4 pour installer un blocus solide sur les cases de couleur opposée.',
      'Simplifier vers la finale où la paire c5-d5 manque de soutien.',
    ],
    blackPlans: [
      'Maintenir les deux pions côte à côte en 5e rangée tant qu’ils brident les pièces blanches.',
      'Préparer une poussée décisive ...d5-d4 qui ouvre la grande diagonale au Fou b7.',
      'Conserver un maximum de pièces pour alimenter une attaque sur l’aile Roi.',
    ],
    structuralHighlights: [
      { square: 'c5', color: '#e8b85a', opacity: 0.38, badge: 'c5' },
      { square: 'd5', color: '#e8b85a', opacity: 0.38, badge: 'd5' },
    ],
    recommendedOpponent: 'Spassky ou Maia 1800',
  },
  {
    id: 'sveshnikov-d5',
    name: 'Trou de Sveshnikov (Case d5)',
    subtitle: 'Avant-poste éternel en d5 vs Paire de Fous & ...f5',
    ecoCode: 'B33',
    dbEcoFilter: 'B33',
    defaultSide: 'b',
    fen: 'r1bqkb1r/1p3ppp/p1np1n2/4p1B1/4P3/1NN5/PPP2PPP/R2QKB1R b KQkq - 1 9',
    summary: 'Les Noirs ont volontairement créé un pion arriéré en d6 et cédé la case d5 aux Blancs en échange d’un jeu de pièces ultra-dynamique, de la paire de Fous et de la poussée active ...f7-f5.',
    whitePlans: [
      'Ancrer un Cavalier en d5 (Fxf6 suivi de Cd5) et limiter le Fou de cases noires adverse.',
      'Préparer la rupture c2-c3 ou a2-a4 à l’aile Dame.',
      'Surveiller la poussée noire ...f5 en contrôlant e4.',
    ],
    blackPlans: [
      'Développer ...Fe7, ...Fe6 et chasser ou échanger le Cavalier blanc installé en d5.',
      'Lancer le contre-jeu dynamique ...f7-f5 dès le petit roque effectué.',
      'Exploiter la paire de Fous dès que le centre s’ouvre.',
    ],
    structuralHighlights: [
      { square: 'd5', color: '#6fd18e', opacity: 0.4, badge: 'd5' },
      { square: 'd6', color: '#e7786a', opacity: 0.32, badge: 'd6' },
      { square: 'f5', color: '#e5c481', opacity: 0.32, badge: 'f5' },
    ],
    recommendedOpponent: 'Maia 1900 ou Anand',
  },
  {
    id: 'stonewall',
    name: 'Mur de Pierre (Stonewall)',
    subtitle: 'Forteresse sur cases noires vs Trou chronique en e5',
    ecoCode: 'A90',
    dbEcoFilter: 'A9',
    defaultSide: 'w',
    fen: 'rnbq1rk1/ppp1b1pp/4pn2/3p1p2/2PP4/2N2NP1/PP2PPBP/R1BQ1RK1 w - - 0 8',
    summary: 'Avec leurs pions c6-d5-e6-f5, les Noirs verrouillent la case e4 mais abandonnent à jamais la case blanche e5 et enferment leur propre Fou c8.',
    whitePlans: [
      'Échanger les Fous de cases blanches (Ff4 ou Fa3) pour priver les Noirs de leur seul gardien.',
      'Installer un Cavalier impérial en e5 soutenu par Cd2-f3.',
      'Ouvrir l’aile Dame par b2-b4-b5 pendant que l’attaque noire patine.',
    ],
    blackPlans: [
      'Ancrer un Cavalier en e4 et transférer Dame + Tour vers l’aile Roi (De8-h5, Tf6-h6).',
      'Recycler le mauvais Fou c8 via ...Fd7-e8-h5.',
      'Empêcher l’échange des Fous de cases blanches dans de mauvaises conditions.',
    ],
    structuralHighlights: [
      { square: 'e5', color: '#6fd18e', opacity: 0.42, badge: 'e5' },
      { square: 'e4', color: '#e7786a', opacity: 0.34, badge: 'e4' },
    ],
    recommendedOpponent: 'Le Bétonneur ou Maia 1500',
  },
  {
    id: 'berlin-endgame',
    name: 'Finale Berlinoise sans Dames',
    subtitle: 'Majorité 4 contre 3 à l’aile Roi vs Paire de Fous & pions doublés',
    ecoCode: 'C67',
    dbEcoFilter: 'C67',
    defaultSide: 'w',
    fen: 'r1b1k2r/ppp2ppp/2p2n2/4p3/4P3/5N2/PPP2PPP/R1B2RK1 w kq - 0 9',
    summary: 'Les Dames ont disparu dès le 8e coup et le Roi noir a perdu le roque, mais les Noirs possèdent la paire de Fous. Un laboratoire pur de technique positionnelle moderne.',
    whitePlans: [
      'Mobiliser sa majorité saine 4 contre 3 à l’aile Roi (f4 ou h3 + g4) pour créer un pion passé.',
      'Gêner la coordination du Roi noir resté en e8/c8 par Td1 et Cc3.',
      'Échanger l’un des deux Fous noirs pour éteindre leur compensation.',
    ],
    blackPlans: [
      'Mettre le Roi à l’abri en c7 ou e7 et connecter les Tours.',
      'Activer la paire de Fous sur les deux ailes (Fe6, Fc5/Fd6).',
      'Contenir la majorité blanche à l’aile Roi par ...h6 et ...g5 si nécessaire.',
    ],
    structuralHighlights: [
      { square: 'e5', color: '#e5c481', opacity: 0.32, badge: 'e5' },
      { square: 'c6', color: '#e7786a', opacity: 0.3, badge: 'c6' },
    ],
    recommendedOpponent: 'Maître Séverin l’Équarrisseur ou Kramnik/Karpov',
  },
  {
    id: 'benko-gambit',
    name: 'Gambit Benko Accepté',
    subtitle: 'Colonnes a & b ouvertes à long terme contre un pion net',
    ecoCode: 'A58',
    dbEcoFilter: 'A5',
    defaultSide: 'b',
    fen: 'rn1qkb1r/4pp1p/3p1np1/2pP4/4P3/2N5/1PP2PPP/R1BQK1NR b KQkq - 0 8',
    summary: 'Les Noirs ont sacrifié un pion entier dès l’ouverture sans chercher de mat rapide : leur compensation est purement positionnelle et perdure jusque dans la finale grâce aux colonnes semi-ouvertes a et b.',
    whitePlans: [
      'Effectuer le roque artificiel (g3, Fg2, Cge2, O-O) ou consolider b2 avec Tb1 et b3.',
      'Échanger le redoutable Fou g7 noir.',
      'Préparer une percée centrale e4-e5 une fois l’aile Dame stabilisée.',
    ],
    blackPlans: [
      'Exercer une pression étouffante sur a2 et b2 avec Fg7, Da5, Tfb8 et Nbd7-b6.',
      'Échanger les Dames volontiers : la compensation noire reste intacte en finale !',
      'Saper le centre blanc par ...e6 ou ...c4 au moment opportun.',
    ],
    structuralHighlights: [
      { square: 'b2', color: '#e7786a', opacity: 0.38, badge: 'b2' },
      { square: 'a2', color: '#e8b85a', opacity: 0.32, badge: 'a2' },
    ],
    recommendedOpponent: 'Topalov ou Maia 1700',
  },
  {
    id: 'open-italian-giuoco',
    name: 'Giuoco Pianissimo Moderne',
    subtitle: 'Manœuvres lentes c3-d4 et Cbd2-f1-g3',
    ecoCode: 'C54',
    dbEcoFilter: 'C5',
    defaultSide: 'w',
    fen: 'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2PP1N2/PP1N1PPP/R1BQ1RK1 w - - 1 8',
    summary: 'La tabiya reine des tournois modernes : pas de contact immédiat, mais une lutte de manœuvres subtiles (Cf1-g3, a4, Te1, d3-d4) où la moindre imprécision de placement coûte l’initiative.',
    whitePlans: [
      ' Transférer le Cavalier b1 via d2-f1-g3 pour viser f5 et h5.',
      'Sécuriser le Fou c4 contre ...Ca5 / ...Fe6 par a2-a4 ou Fb3.',
      'Préparer la rupture centrale d3-d4 uniquement quand toutes les pièces sont prêtes.',
    ],
    blackPlans: [
      'Gagner de l’espace à l’aile Dame par ...a6 et ...Fa7 pour mettre leur Fou hors d’atteinte.',
      'Neutraliser le Fou blanc par ...Fe6 ou contre-attaquer au centre par ...d5.',
      'Recycler le Cavalier c6 vers e7-g6 pour défendre l’aile Roi.',
    ],
    structuralHighlights: [
      { square: 'd4', color: '#6fd18e', opacity: 0.34, badge: 'd4' },
      { square: 'f5', color: '#e5c481', opacity: 0.32, badge: 'f5' },
    ],
    recommendedOpponent: 'Maia 1500 ou Lasker',
  },
];

/** Normalise un FEN sur ses 4 premiers champs pour interroger un `HumanOpeningTreeResponse`. */
export function normalizeFenKey4(fen: string): string {
  return fen.trim().split(/\s+/).slice(0, 4).join(' ');
}

/**
 * Tire un coup au hasard pondéré par les fréquences humaines réelles de la base.
 * Retourne `null` si la position compte trop peu de parties (`minGames`, défaut 2) -> sortie de théorie.
 */
export function pickWeightedHumanMove(
  node: HumanOpeningPositionNode | undefined,
  minGames = 2,
  rng: () => number = Math.random,
): HumanOpeningMoveStat | null {
  if (!node || node.totalGames < minGames || node.moves.length === 0) return null;
  const totalWeight = node.moves.reduce((acc, m) => acc + m.games, 0);
  if (totalWeight <= 0) return null;
  let ticket = rng() * totalWeight;
  for (const mv of node.moves) {
    ticket -= mv.games;
    if (ticket <= 0) return mv;
  }
  return node.moves[node.moves.length - 1] ?? null;
}
