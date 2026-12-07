# Viewer de parties (.si5, .si4, .pgn)

Créé le : 2026-12-06 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
- **Demande** : Ajouter un viewer de parties d'échecs supportant les formats SCID 5 (`.si5`/`.sn5`/`.sg5`), SCID 4 (`.si4`/`.sn4`/`.sg4`) et PGN (`.pgn`).
- **Critères de succès** :
  1. Nouvel onglet **Bases** dans la barre latérale, réutilisant le plateau 2D/3D existant (`ChessBoardContainer`), les barres de joueurs (noms, Elo, événement, date, ECO, résultat), la barre d'évaluation (`EvalBar`) et les raccourcis clavier (`←`, `→`, `Home`, `End`, `F`).
  2. Ouverture directe côté serveur via le sélecteur de fichiers existant (`FilePickerModal`) pour les fichiers `.si5`, `.si4` (résolution automatique du triplet `.si*`/`.sn*`/`.sg*`) et `.pgn` multi-parties, avec mémorisation des bases récentes dans `data/databases.json`.
  3. Liste paginée des parties avec recherche et filtres (joueur, événement, code ECO, résultat, plage d'années, Elo minimum) et navigation rapide partie précédente / suivante, sans saturer la mémoire navigateur sur les grosses bases.
  4. Feuille de coups complète avec ligne principale, commentaires (`{...}`), annotations NAG (`!`, `?`, `!!`, `!?`, `±`, etc.) et sous-variantes (RAV) cliquables.
  5. Lecture automatique (Play/Pause + vitesse), analyse moteur intégrée (`AnalysisPanel` + flèches MultiPV sur la position consultée), copie FEN/PGN et bouton **Jouer depuis cette position** vers l'onglet **Partie**.
  6. Tirage d'une **partie au hasard** (respectant les filtres actifs) et **2 modes d'entraînement interactifs** sur le plateau 2D/3D :
     - **Deviner les coups** (*Guess the Move*) : rejouer toute une partie du côté choisi (Blancs, Noirs ou camp du vainqueur), coups adverses joués automatiquement, feuille de coups masquée au-delà du coup courant (anti-spoiler), indices à 2 niveaux (pièce puis flèche), révélation et score de précision.
     - **Un coup au hasard** : tirer une partie et une position aléatoires (milieu/fin de partie), deviner le coup suivant sur le plateau, indices/révélation, enchaînement rapide **Suivant** ou bascule **Voir la partie complète**.
  7. Zéro nouvelle dépendance npm ; `npm run typecheck`, `npm test` et `npm run build` verts avec tests unitaires dédiés pour PGN, décodeur SCID, lecteurs `.si4`/`.si5`, routes API, arbre de coups et sessions de devinette.

## 2. Décisions Validées (One-Way Doors)
- **Lecture côté serveur uniquement** : lecture disque directe via `@rcg/server` (comme `PuzzleDatabase`), sélection via `FilePickerModal`, gestion automatique des triplets `.si4`/`.sn4`/`.sg4` et `.si5`/`.sn5`/`.sg5`, persistance de la base active et des bases récentes dans `data/databases.json`.
- **Feuille de coups enrichie** : support complet de la ligne principale, des commentaires, des NAGs et des sous-variantes (RAV) cliquables.
- **Intégration complète dans le viewer** : analyse moteur (`EvalBar` + `AnalysisPanel` + flèches MultiPV), lecture auto, bouton « Jouer depuis cette position », tirage de partie au hasard et modes interactifs **Deviner les coups** / **Un coup au hasard**.
- **Parseurs TypeScript natifs (zéro dépendance externe)** : implémentation pure TS pour `.pgn`, `.sg4`/`.sg5`, `.si4`/`.sn4` et `.si5`/`.sn5` côté serveur ; enrichissement SAN/FEN côté client via `chess.js` déjà présent dans `@rcg/web`.
- **Architecture « Multi-Go / 13M+ parties » (ex. Lumbra's Gigabase : `.si5` 720 Mo, `.sn5` 23 Mo, `.sg5` 3,5 Go)** :
  - **Zéro chargement de l'index en objets JS** : `.si5` et `.si4` restent sur disque (`fd` ouvert) ; ouverture instantanée (seul le namebase `.sn5`/`.sn4` est chargé en RAM + `stat` sur `.si*` pour `totalGames`).
  - **Offsets 64 bits obligatoires** : lecture des offsets `.sg5` (> 3,5 Go) sans troncature 32 bits (`Number` sûr jusqu'à `2^53` / `BigInt`, `statSync(..., { bigint: true })`).
  - **Pagination sans filtre O(1)** : lecture directe des seuls `pageSize × 56` octets dans `.si5` (< 1 ms).
  - **Filtrage par blocs séquentiels (4 Mo)** : pré-filtrage du namebase `.sn5`/`.sn4` en bitset (`Uint8Array`) d'IDs, puis scan binaire zéro-allocation sur `.si5`/`.si4` par blocs de 4 Mo avec arrêt anticipé / `hasMore` (plafond de temps borné pour rester réactif).
  - **Tirage au hasard ultra-rapide** : O(1) direct sans filtre ; avec filtre, sondage aléatoire rapide (jusqu'à 2 000 sondes O(1) dans `.si*`) avec repli sur scan séquentiel par blocs pour les filtres très rares (ex. un joueur précis).

## 3. Découpage & Suivi des Tranches
- [x] **T1 — Contrats partagés `@rcg/shared` (`shared/src/databases.ts`, `shared/src/index.ts`)**
  `[One-Way] · [Static] · [~140 lines / 2 files] · [Seams checked: Yes]`
  Définir les types canoniques (`GameDbFormat`, `GameDbInfo`, `GameSummary`, `GameFilter`, `GamePage`, `MoveNode`, `LoadedGame`).
- [x] **T2 — Lecteur PGN multi-parties indexé (`server/src/databases/pgnReader.ts`, `server/tests/pgnReader.test.ts`)**
  `[Two-Way] · [Runtime] · [~380 lines / 2 files] · [Seams checked: Yes]`
  Validation de chemin (`PathGuardError`), indexation streaming par offsets d'octets, filtrage/pagination, parsing complet d'une partie à la demande (en-têtes, FEN custom, commentaires, NAGs, RAV imbriquées).
- [x] **T3 — Décodeur binaire SCID `.sg4`/`.sg5` (`server/src/databases/scidGameDecoder.ts`, `server/tests/scidGameDecoder.test.ts`)**
  `[Two-Way] · [Runtime] · [~420 lines / 2 files] · [Seams checked: Yes]`
  Décodage pur TS des coups SCID (table dynamique de 16 pièces/camp, 1 octet + 2 octets dame, roques, en passant, promotions, coup nul, FEN custom, extra tags, NAGs, commentaires, RAV) vers `MoveNode[]` UCI.
- [x] **T4 — Lecteurs SCID 5 et SCID 4 haute performance (`server/src/databases/scid5Reader.ts`, `server/src/databases/scid4Reader.ts`, `server/tests/scidReaders.test.ts`)**
  `[Two-Way] · [Runtime] · [~480 lines / 3 files] · [Seams checked: Yes]`
  Lecture `.sn5`/`.si5` (56 octets/entrée, offsets `.sg5` 64 bits > 4 Go) et `.sn4`/`.si4` (en-tête 182 octets + 47 octets/entrée + front-coding), zéro chargement complet de `.si*` en RAM, pagination O(1), filtrage par bitset namebase + scan séquentiel par blocs de 4 Mo, tirage aléatoire hybride (sondage O(1) + repli scan) et décodage de partie via `scidGameDecoder`.
- [x] **T5 — Façade `GameDatabaseService`, `GameDbStore` et routes `/api/databases/*`**
  `[Two-Way] · [Runtime] · [~370 lines / 5 files] · [Seams checked: Yes]`
  Créer `server/src/databases/gameDatabaseService.ts`, `server/src/storage/gameDbStore.ts`, `server/src/routes/databaseRoutes.ts` (monté dans `apiRouter.ts`, incluant `POST /api/databases/random` avec filtres + `minPlies`) et tests `server/tests/databasesApi.test.ts`.
- [x] **T6 — Arbre de coups pur et hook `useGameViewer` (`web/src/domain/gameTree.ts`, `web/src/state/useGameViewer.ts`, `web/src/services/apiClient.ts`, `web/tests/gameTree.test.ts`)**
  `[Two-Way] · [Runtime] · [~380 lines / 4 files] · [Seams checked: Yes]`
  Enrichissement SAN/FEN/statut via `chess.js`, navigation arbre/RAV par `nodeId`, formatage NAG, export PGN/FEN, lecture auto et client API.
- [x] **T7 — Interface Viewer (`GameViewerPanel.tsx`, `AnnotatedMoveList.tsx`), styles et câblage `App.tsx`**
  `[Two-Way] · [Runtime] · [~460 lines / 5 files] · [Seams checked: Yes]`
  Onglet **Bases**, sélecteur via `FilePickerModal`, filtres + liste paginée, bouton **Partie au hasard**, feuille de coups annotée avec RAV cliquables, lecture auto, analyse moteur (`EvalBar` + `AnalysisPanel` + flèches MultiPV) et bouton « Jouer depuis cette position ».
- [x] **T8 — Modes interactifs « Deviner les coups » et « Un coup au hasard » (`web/src/domain/guessMoveSession.ts`, `web/src/components/viewer/GuessMoveControls.tsx`, câblage `useGameViewer.ts` / `App.tsx`, `web/tests/guessMoveSession.test.ts`)**
  `[Two-Way] · [Runtime] · [~420 lines / 5 files] · [Seams checked: Yes]`
  Moteur pur pour les 2 modes (camp choisi / camp du vainqueur, auto-play adverse, anti-spoiler dans la feuille de coups, sélection de position aléatoire en milieu/fin de partie, indices 2 niveaux, révélation, score/série, bouton **Position suivante** / **Voir la partie**) + plateau interactif dans `App.tsx` + tests unitaires.

## 4. Journal de Preuves
- Commande : `npm run typecheck && npm test && npm run build`
- Résultats :
  - `typecheck` : 0 erreur (`@rcg/shared`, `@rcg/server`, `@rcg/web`).
  - `@rcg/server` : **47/47 passés** (9 fichiers, dont `pgnReader.test.ts`, `scidGameDecoder.test.ts`, `scidReaders.test.ts`, `databasesApi.test.ts`).
  - `@rcg/web` : **52/52 passés** (9 fichiers, dont `gameTree.test.ts` et `guessMoveSession.test.ts`).
  - `vite build` : réussi en 1,41 s.

## 5. Prochaine Tranche
Aucune — plan terminé.
