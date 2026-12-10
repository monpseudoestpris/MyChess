# 05 — Bases de Données (.si5/.si4/.pgn), Mats & Problèmes Lichess

> Périmètre : `server/src/databases/`, `server/src/routes/databaseRoutes.ts`, `server/src/storage/gameDbStore.ts`, `server/src/puzzles/`, `server/src/storage/puzzleStore.ts`, `shared/src/{databases,puzzles}.ts`, `web/src/domain/{guessMoveSession,puzzleSession}.ts`, `web/src/state/{useGameViewer,useMateTrainer,usePuzzleMode}.ts`.

## 1. Bases de Parties (`/api/databases/*`)

### Formats & Contrats HTTP
- **3 formats supportés** (`GameDatabaseService`) :
  - **SCID 5 (`.si5`/`.sn5`/`.sg5`)** : entrées `56` octets, noms LEB128+UTF-8, chunks ~4 Mo, max `2 Mo`/partie.
  - **SCID 4 (`.si4`/`.sn4`/`.sg4`)** : en-tête `182` octets, entrées `47` octets, noms front-coded, chunks ~4 Mo, max `2 Mo`/partie.
  - **PGN (`.pgn`)** : indexation par chunks `1 Mo`, plafond `500 000` parties, max `2 Mo`/partie.
- **Persistance (`data/databases.json`)** : mémorise `activePath` et `recent` (max `10`), réouverture paresseuse via `ensureLoaded()`. Chemin absolu requis, rejet des fichiers sensibles.
- **Endpoints** :
  - `GET /api/databases/status` → état de la base active et récents.
  - `POST /api/databases/open` `{ filePath }` → ouvre et indexe la base.
  - `GET /api/databases/games` → recherche paginée (1-based, `pageSize` `1..200`, défaut `50`) avec filtres : `player` (tokens multi-mots insensibles aux accents/ordre sur Blanc ou Noir), `white`, `black`, `event`, `eco` (préfixe insensible à la casse), `result` (`1-0|0-1|1/2-1/2|*`), `minYear`/`maxYear`, `minElo`/`maxElo` (évalués sur `max(whiteElo, blackElo)`), `minPlies`, `endsInMate`.
  - `GET /api/databases/players` (`q`, `prefix` A–Z, `page`, `pageSize` `1..200`) → index des joueurs.
  - `GET /api/databases/games/:index` → partie décodée (en-têtes + coups/arborescence).
  - `POST /api/databases/random` (`GameFilter`) → tirage aléatoire (`404` si aucun match).
  - `POST /api/databases/opening-tree` (`{ minElo, maxElo, eco, maxGames, maxPlies }`) → arbre d'ouverture humain.
  - `POST /api/databases/random-endgame` (`{ maxPieces, minElo }`) → finale réelle extraite (`404` si introuvable).

### Détection de Mat, Arbre d'Ouverture Humain & Extracteur de Finales
- **Filtre `endsInMate`** : en PGN, vérifie `#` sur le dernier coup + résultat décisif ; en SCID 4/5, filtre `resultCode ∈ {1, 2}` puis décode la ligne principale binaire zéro-allocation via `scidMateDetector.ts` (avec prise en passant ; budget scan `2500 ms`, sondes aléatoires `2000`/`4000`).
- **Arbre d'ouverture humain (`humanOpeningTree.ts`)** : échantillonne jusqu'à `maxGames` (défaut `1200`, borné `[10, 3000]`, `minPlies: 6`) sur `maxPlies` (défaut `18`, borné `[4, 24]`) depuis `startpos` uniquement, indexé par `fenKey` (4 premiers champs FEN). **Nœuds critiques** : `totalGames >= 8`, `>= 2` coups, 2e coup `>= 2` parties, chute de score `first - second >= 15` pts ; top `12` triés par `scoreDropPct * log2(totalGames + 1)`.
- **Extracteur de finales (`endgameExtractor.ts`)** : `maxPieces ∈ [3, 7]` (défaut `5`), ignore `startFen` custom et parties `< 24` demi-coups ; renvoie la première position ayant `3 <= pieceCount <= maxPieces`, `2` rois et `remainingPlies >= 4` (`28` sondes aléatoires `minPlies: 60`, puis balayage pas de 7 sur `min(total, 180)` parties).

## 2. Solitaire Chess & Onglet Mats

- **Bases (`useGameViewer.ts`, `guessMoveSession.ts`)** : 3 modes : `browse` (relecture libre), `guess-game` (deviner tous les coups d'un camp), `guess-single` (coup aléatoire milieu/fin).
  - **Tolérance Stockfish** (activée par défaut : `engineTolerance: true`, sonde `240 ms`, `multipv: 2`) : valide tout coup alternatif ayant une perte `<= 3,5 %` Win (`GUESS_ENGINE_WIN_LOSS_TOLERANCE = 3.5`) sans casser la série, puis poursuit sur la ligne historique du maître.
- **Onglet `Mats` (`useMateTrainer.ts`)** : tire des parties `endsInMate: true` depuis la base active, recule de `1..10` coups côté vainqueur (défaut `2`, persisté dans `mychess.mateMovesBefore.v1`), filtres joueur/ECO/résultat/Elo/années, indices, stats, ponts vers `Bases` et `Analyser`. Accepte tout mat alternatif légal immédiat.

## 3. Problèmes Tactiques Lichess (`/api/puzzles/*`)

- **Format (`puzzleDatabase.ts`)** : `.csv.zst` (décompressé en streaming via `spawn('zstd', ['-dc', '--', filePath], { shell: false })`) ou `.csv` (8–10 colonnes Lichess : `PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl[,OpeningTags]`). Validation stricte : FEN `>= 4` champs, `>= 2` coups UCI, rating `100..4000`, `gameUrl` `^https://lichess.org/`. Timeouts `15 s` (initial) / `10 s` (ciblé).
- **Indexation & sélection** : échantillonnage stratifié par tranches de `100` Elo (`1 500`/tranche, max `150 000` lignes lues, plafond pool `25 000`, top `60` thèmes exposés). Si `< 5` candidats non vus (`recentIds`), scan ciblé jusqu'à `400 000` lignes (`25` puzzles, plafond `30 000`). Mode adaptatif : bande `[rating - 150, rating + 150]` bornée `[400, 3500]`.
- **Endpoints & persistance (`data/puzzles.json`)** :
  - `GET /api/puzzles/status`, `POST /api/puzzles/load` `{ filePath }`, `POST /api/puzzles/next` `{ minRating?, maxRating?, theme?, adaptive? }` (`400` si non chargé, `404` si aucun), `POST /api/puzzles/result` `{ puzzleId, puzzleRating, solved, usedHint? }`, `PUT /api/puzzles/progress` `{ rating?, resetStats? }`.
  - Stocke `{ filePath, rating (1200), solved, failed, streak, bestStreak, recentIds (max 500) }`. Elo mis à jour via `computeEloUpdate` (`win` ssi `solved && !usedHint`, côté UI `usedHint = usedHint || mistakes > 0`).
  - Côté UI (`usePuzzleMode.ts`) : coup d'amorce joué après `320 ms`, réponses automatiques après `350 ms`.

## 4. Critères d'Acceptation Vérifiables

- L'ouverture d'un fichier `.si5`/`.si4`/`.pgn` relatif ou sensible est refusée (`400`).
- Le détecteur `endsInMate` valide les mats exacts y compris les positions avec prise en passant légale.
- En Solitaire Chess avec tolérance Stockfish, un coup alternatif perdant `<= 3,5 %` Win conserve la série intacte.
- Un problème résolu après un indice ou une erreur (`usedHint` ou `mistakes > 0`) n'augmente pas le classement Elo puzzles (compté comme `loss`).
