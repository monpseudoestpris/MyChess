# Plan — Pack C : Bases Vivantes, Tabiyas & Solitaire Chess Intelligent (MyChess)

Créé le : 2026-12-09 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
Troisième volet de la feuille de route d'apprentissage MyChess (suivi immédiatement du **Pack D — Calcul Pur & Syzygy 3–5 pièces**) :
1. **Solitaire Chess Intelligent (« Devine le coup du maître » avec tolérance Stockfish)** dans l'onglet **Bases** :
   - Valide toute alternative du joueur évaluée à `ΔWin% ≤ 3,5 %` (environ `≤ 0,30` pion) du meilleur coup moteur sans briser la série (`streak`), tout en affichant le coup historique du grand maître avant d'avancer dans la partie.
2. **Arbre d'ouverture pondéré par fréquences humaines `.si5`/`.si4`/`.pgn` & Détecteur de « Nœuds critiques »** :
   - Filtre par tranche Elo réelle (`minElo` + `maxElo`, ex. `1400–1900`) et code `ECO` ;
   - Compilation rapide à la volée d'un arbre des `20` premiers demi-coups (`POST /api/databases/opening-tree`) avec probabilités humaines de jeu, scores `V/N/D` et détection automatique des **Nœuds critiques** (positions où le 2e coup populaire fait chuter brutalement le taux de réussite d'au moins `15 %`).
3. **Atelier `Apprendre → Tabiyas` (Sparring par structures de pions, Ouverture dictée par la base avec alerte « Hors théorie » & Inversion de camp temporaire)** :
   - **12 Tabiyas classiques** (Carlsbad, Pion Dame Isolé, Est-Indienne fermée, Étau de Maroczy, Française avancée, Dragon roques opposés, Pions pendants, Sveshnikov, Stonewall, Majorité Berlinoise, Gambit Benko, Tirage réel `.si5`) jouables dès le 10e–14e coup contre Maia, Rodent ou Stockfish avec plans des deux camps ;
   - **Mode Théorie Humaine `.si5`** : l'adversaire pioche ses coups selon les fréquences humaines de la tranche Elo choisie, allume le badge **« Hors théorie »** dès la sortie de la base, puis passe la main au moteur ;
   - **Bouton « Échanger les camps (4 coups) »** : permet d'inverser temporairement les couleurs pendant 4 coups complets pour observer comment le moteur convertit ou défend votre position, avec option de reprendre ou de rembobiner avant l'échange.

## 2. Décisions Validées (One-Way Doors)
- Filtre `maxElo?: number` strictement additif sur `GameFilter` (`Scid5Reader`, `Scid4Reader`, `PgnReader`).
- Compilation bornée en mémoire (`maxGames <= 3000`, `maxPlies <= 20`) sans index disque lourd.

## 3. Découpage & Suivi des Tranches
- [x] **T1 — Filtre `maxElo`, compilateur `humanOpeningTree.ts`, route `/api/databases/opening-tree` & tests serveur**
  `[Two-Way] · [Runtime] · [~310 lignes / 8 fichiers] · [Seams checked: Yes]`
- [x] **T2 — Tolérance Stockfish dans `Bases` (`guessMoveSession.ts`, `useGameViewer.ts`, `GuessMoveControls.tsx`) & catalogue `tabiyaCatalog.ts` + tests**
  `[Two-Way] · [Runtime] · [~360 lignes / 6 fichiers] · [Seams checked: Yes]`
- [x] **T3 — Hook `useTabiyaSparring.ts` & panneau `TabiyaSparringPanel.tsx` (`Apprendre → Tabiyas`)**
  `[Two-Way] · [Runtime] · [~450 lignes / 6 fichiers] · [Seams checked: Yes]`

## 4. Journal de Preuves
- `npm run typecheck` : **0 erreur** (`@rcg/shared`, `@rcg/server`, `@rcg/web`).
- `npx vitest run server/tests/humanOpeningTree.test.ts server/tests/databasesApi.test.ts web/tests/tabiyaAndGuess.test.ts web/tests/guessMoveSession.test.ts` : **4 suites / 10 tests passés**.

## 5. Prochaine Tranche
Aucune — plan Pack C terminé. Enchaînement sur `plan/2026-12-09/pack-d-calcul-pur-et-syzygy.md`.
