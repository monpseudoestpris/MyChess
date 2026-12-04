import type { PersonalityCatalogItem } from '@rcg/shared';

/**
 * Catalogue de métadonnées pour l'éditeur visuel.
 * NB : seuls des paramètres communément documentés sont listés ici ; l'éditeur complète
 * dynamiquement avec les options réellement exposées par le binaire (`uci` / `alloptions`).
 */
const both = ['rodent4', 'rodent5'] as const;
const item = (
  name: string, group: string, label: string, description: string,
  min: number, max: number, def: string,
): PersonalityCatalogItem => ({ name, group, label, description, type: 'spin', min, max, default: def, dialects: [...both] });

export const RODENT_CATALOG: PersonalityCatalogItem[] = [
  { name: 'UCI_LimitStrength', group: 'Force', label: 'Limiter la force', description: 'Active la limitation Elo.', type: 'check', default: 'false', dialects: [...both] },
  item('UCI_Elo', 'Force', 'Elo cible', 'Force cible quand la limitation est active.', 800, 2800, '2800'),
  item('Hash', 'Force', 'Table de hachage (Mo)', 'Mémoire allouée à la table de transposition.', 1, 4096, '16'),
  item('OwnAttack', 'Attaque & Roi', 'Attaque propre', "Poids (%) des attaques contre le roi adverse.", 0, 500, '100'),
  item('OppAttack', 'Attaque & Roi', 'Attaque adverse', 'Poids (%) accordé aux menaces adverses.', 0, 500, '100'),
  item('OwnMobility', 'Mobilité & Style', 'Mobilité propre', 'Poids (%) de la mobilité des pièces.', 0, 500, '100'),
  item('OppMobility', 'Mobilité & Style', 'Mobilité adverse', 'Poids (%) de la mobilité adverse.', 0, 500, '100'),
  item('PawnValueMg', 'Matériel', 'Pion (milieu)', 'Valeur du pion en milieu de partie.', 50, 200, '100'),
  item('PawnValueEg', 'Matériel', 'Pion (finale)', 'Valeur du pion en finale.', 50, 200, '100'),
  item('KnightValueMg', 'Matériel', 'Cavalier (milieu)', 'Valeur du cavalier en milieu de partie.', 200, 500, '325'),
  item('KnightValueEg', 'Matériel', 'Cavalier (finale)', 'Valeur du cavalier en finale.', 200, 500, '325'),
  item('BishopValueMg', 'Matériel', 'Fou (milieu)', 'Valeur du fou en milieu de partie.', 200, 500, '335'),
  item('BishopValueEg', 'Matériel', 'Fou (finale)', 'Valeur du fou en finale.', 200, 500, '335'),
  item('RookValueMg', 'Matériel', 'Tour (milieu)', 'Valeur de la tour en milieu de partie.', 300, 800, '500'),
  item('RookValueEg', 'Matériel', 'Tour (finale)', 'Valeur de la tour en finale.', 300, 800, '500'),
  item('QueenValueMg', 'Matériel', 'Dame (milieu)', 'Valeur de la dame en milieu de partie.', 600, 1500, '975'),
  item('QueenValueEg', 'Matériel', 'Dame (finale)', 'Valeur de la dame en finale.', 600, 1500, '975'),
  { name: 'PersonalityFile', group: 'Fichiers', label: 'Fichier de personnalité', description: 'Fichier chargé par le moteur.', type: 'string', dialects: [...both] },
  { name: 'nnuePath', group: 'Fichiers', label: 'Réseau NNUE', description: 'Chemin du réseau (Rodent V).', type: 'string', dialects: ['rodent5'] },
  { name: 'mainBookPath', group: 'Fichiers', label: 'Livre principal', description: 'Livre Polyglot principal (Rodent V).', type: 'string', dialects: ['rodent5'] },
  { name: 'guideBookPath', group: 'Fichiers', label: 'Livre guide', description: 'Livre guide (Rodent V).', type: 'string', dialects: ['rodent5'] },
];
