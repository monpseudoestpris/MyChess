/**
 * Archétypes de personnalités aléatoires. Chacun impose des plages de paramètres volontairement plus extrêmes
 * que celles des personnalités fournies avec Rodent (qui servent de base « équilibrée »), tout en restant sous
 * les maxima acceptés par les moteurs (poids 0–500) et en préservant l'ordre Pion < Mineure < Tour < Dame.
 * La force de jeu reste bridée par l'Elo choisi : un style extrême donne un adversaire typé, pas un adversaire fou.
 */
export type ArchetypeId = 'equilibre' | 'defensif' | 'agressif' | 'visseur' | 'pions' | 'materialiste' | 'echangeur' | 'acrobate';

type Ranges = Readonly<Record<string, readonly [number, number]>>;

export interface Archetype {
  id: ArchetypeId;
  label: string;
  blurb: string;
  epithets: readonly string[];
  /** Plages imposées par moteur ; absent = archétype non disponible pour ce moteur */
  rodent4?: Ranges;
  rodent5?: Ranges;
}

export const ARCHETYPES: readonly Archetype[] = [
  {
    id: 'equilibre', label: 'Équilibré', blurb: 'Un style classique, dans les plages des personnalités fournies.',
    epithets: [],
  },
  {
    id: 'defensif', label: 'Super défensif', blurb: "Se barricade, redoute l'attaque adverse et accepte volontiers la nulle.",
    epithets: ['le Rempart', 'la Muraille', 'le Cloîtré', 'le Bunker', 'la Forteresse', 'le Hérisson'],
    rodent4: {
      OppAttack: [180, 400], OwnAttack: [10, 60], PawnShield: [200, 450], PawnStorm: [0, 50], KingTropism: [0, 10],
      OwnMobility: [35, 75], Contempt: [-40, -15], KnightLikesClosed: [8, 14], PawnChains: [130, 220], Space: [0, 40], Material: [100, 125],
    },
    rodent5: {
      OwnSafety: [160, 320], OppSafety: [30, 80], OppThreats: [130, 250], OwnThreats: [40, 80], OwnMobility: [50, 85],
      kingTropism: [-60, 0], forwardness: [-150, -40], likesClosed: [60, 220], hceWeight: [75, 100],
    },
  },
  {
    id: 'agressif', label: 'Super agressif', blurb: "Attaque le roi à tout prix et sacrifie volontiers du matériel.",
    epithets: ['le Pyromane', 'le Kamikaze', 'le Boucher', 'la Tornade', 'le Boute-feu', 'le Corsaire'],
    rodent4: {
      OwnAttack: [330, 500], OppAttack: [30, 70], PawnStorm: [180, 400], KingTropism: [90, 180], PiecePressure: [150, 260],
      OwnMobility: [130, 230], PawnShield: [40, 100], Material: [60, 85], Contempt: [20, 50], KeepQueen: [20, 50], RookLikesOpen: [4, 9],
    },
    rodent5: {
      OppSafety: [180, 340], OwnThreats: [150, 300], OwnSafety: [30, 80], OppThreats: [60, 90], kingTropism: [90, 220],
      forwardness: [70, 200], OwnMobility: [130, 230], likesClosed: [-220, -60], OwnMaterial: [70, 90], hceWeight: [75, 100],
    },
  },
  {
    id: 'visseur', label: 'Visseur', blurb: "Étouffe lentement : espace, structure, pions passés, aucun contre-jeu pour l'adversaire.",
    epithets: ["l'Étau", 'le Boa', 'le Python', 'le Laminoir', 'la Meule', 'le Tisserand'],
    rodent4: {
      OppMobility: [130, 260], Space: [110, 220], Outposts: [130, 200], PawnStructure: [140, 240], PawnChains: [140, 230], PawnMass: [130, 220],
      PassedPawns: [140, 250], Lines: [130, 220], OwnAttack: [60, 110], OppAttack: [100, 140], KnightLikesClosed: [7, 12], Contempt: [10, 35],
      KeepPawn: [3, 10], PrimaryPstWeight: [55, 60],
    },
    rodent5: {
      OppMobility: [150, 300], OwnMobility: [110, 170], OwnPawns: [130, 220], OwnPassers: [130, 230], OppPawns: [100, 130],
      likesClosed: [60, 200], forwardness: [0, 50], kingTropism: [-10, 20], hceWeight: [75, 100],
    },
  },
  {
    id: 'pions', label: 'Pousse-pions', blurb: 'Ne pense qu\'à ses pions : il les valorise, les pousse en masse et refuse de les échanger.',
    epithets: ['le Fantassin', 'le Pousse-bois', 'le Cantonnier', 'le Laboureur', 'la Piétaille', 'le Paysan'],
    rodent4: {
      PawnValueMg: [120, 190], PawnValueEg: [130, 200], KeepPawn: [18, 50], PawnStorm: [180, 400], PawnMass: [160, 320], PawnChains: [150, 300],
      PassedPawns: [200, 420], PawnStructure: [150, 260], OwnMobility: [10, 45], KnightValueMg: [255, 300], KnightValueEg: [255, 300],
      BishopValueMg: [260, 305], BishopValueEg: [260, 305], RookValueMg: [420, 480], RookValueEg: [430, 500], KeepKnight: [-12, 0],
      KeepBishop: [-12, 0], Space: [60, 140],
    },
    rodent5: {
      OwnPawns: [260, 450], OwnPassers: [260, 450], OppPawns: [130, 250], OwnMobility: [10, 45], OwnThreats: [30, 70],
      forwardness: [100, 250], OwnPST: [120, 220], OwnMaterial: [60, 85], hceWeight: [80, 100],
    },
  },
  {
    id: 'materialiste', label: 'Comptable', blurb: "S'accroche à chaque point de matériel : n'échange rien et ne sacrifie jamais.",
    epithets: ['le Comptable', "l'Avare", 'le Thésauriseur', "l'Usurier", 'le Boutiquier', "l'Intendant"],
    rodent4: {
      Material: [125, 200], KeepPawn: [6, 20], KeepKnight: [8, 25], KeepBishop: [8, 25], KeepRook: [6, 25], KeepQueen: [25, 60],
      OwnAttack: [40, 90], OppAttack: [100, 160], Contempt: [20, 45], ExchangeImbalance: [0, 10],
    },
    rodent5: {
      OwnMaterial: [150, 260], OppMaterial: [100, 140], OwnSafety: [120, 200], OwnThreats: [50, 85], OppSafety: [60, 90], hceWeight: [75, 100],
    },
  },
  {
    id: 'echangeur', label: 'Simplificateur', blurb: 'Échange tout ce qui peut l\'être pour filer vers la finale.',
    epithets: ['le Démolisseur', 'le Liquidateur', 'le Rabot', 'le Dégraisseur', 'le Raboteur'],
    rodent4: {
      KeepPawn: [-20, -4], KeepKnight: [-25, -6], KeepBishop: [-25, -6], KeepRook: [-25, -8], KeepQueen: [-60, -25], Contempt: [-30, -5],
      ExchangeImbalance: [10, 30], OwnAttack: [60, 110], PassedPawns: [120, 200],
    },
  },
  {
    id: 'acrobate', label: 'Acrobate', blurb: 'Pièces hyperactives, colonnes ouvertes, jeu ouvert et espace.',
    epithets: ["l'Acrobate", 'le Funambule', 'le Trapéziste', 'le Vif-argent', "l'Écureuil"],
    rodent4: {
      OwnMobility: [210, 400], FlatMobility: [70, 110], Lines: [140, 220], Outposts: [110, 180], RookLikesOpen: [3, 8], OwnAttack: [110, 220],
      KeepRook: [-5, 5], Space: [60, 140], BishopPairMg: [70, 110], BishopPairEg: [70, 110],
    },
    rodent5: {
      OwnMobility: [210, 400], OppMobility: [100, 150], forwardness: [30, 120], likesClosed: [-150, -30], OwnThreats: [110, 200], hceWeight: [75, 100],
    },
  },
];

export const archetypeById = (id: ArchetypeId): Archetype => ARCHETYPES.find((a) => a.id === id) as Archetype;

export const supports = (a: Archetype, dialect: 'rodent4' | 'rodent5'): boolean => a.id === 'equilibre' || !!a[dialect];
