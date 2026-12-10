# 03 — Partie, Pendule, Compétition & Export PGN

> Périmètre : `web/src/domain/{chessGame,clockController,moveCheck,gameResultSummary,pgnExport}.ts`, `web/src/state/useChessApp.ts`, `server/src/competition/matchmaker.ts`, `server/src/storage/profileStore.ts`, `shared/src/competition.ts`.

## 1. Moteur de Partie, Pendule & Conditions de Fin

- **Arbitrage (`chessGame.ts`)** : `statusAt` évalue dans l'ordre : échec et mat (`checkmate`), pat (`stalemate`), matériel insuffisant (`insufficient`), triple répétition (via `chess.js` **et** comptage d'historique sur les 4 premiers champs FEN), puis règle des 50 coups (`fifty-moves`).
- **Pendule (`clockController.ts`, `useChessApp.ts`)** :
  - Cadences préréglées : `3+2`, `5+3`, `10+5`, `15+10`, et `Sans pendule (0)` (mode `movetime: settings.moveTimeMs`, défaut `1000 ms`). Configuration figée au démarrage de la partie.
  - Tick toutes les `100 ms`, automatiquement gelé pendant la vérification Stockfish (`moveChecking`) et l'affichage de la modale « Es-tu sûr de ton coup ? ». Format `0:0X.X` sous `10 s`, sinon `m:ss`.
  - **Règle FIDE roi seul au temps** : lorsque le temps d'un camp atteint `0`, si l'adversaire ne possède que son roi (`hasOnlyKing`), la partie se termine par nulle `1/2-1/2` (`reason: 'insufficient'`) ; sinon victoire de l'adversaire au temps (`reason: 'timeout'`).
- **Annulation (`undoMove`)** : annule `2` demi-coups en Humain vs Moteur quand c'est le trait de l'humain, sinon `1` demi-coup ; marque `undoUsed = true` (empêche l'enregistrement Elo/historique automatique hors Compétition) et réaligne la pendule.
- **Abandon (`resign`)** : en Humain vs Moteur, s'applique toujours au camp humain ; sinon au camp au trait.
- **Modale de fin (`GameResultModal` / `gameResultSummary.ts`)** : affiche vainqueur, score, explication en français (mat, temps écoulé, abandon, pat, triple répétition, 50 coups, matériel insuffisant) et actions (Voir l'échiquier, Sauver PGN, Analyser, Rejouer).

## 2. Détection Gaffe « Es-tu sûr de ton coup ? » (`moveCheck.ts`)

- Option persistée (`mychess.moveCheck.v1`, **désactivée par défaut**). Automatiquement désactivée en mode Compétition et hors vue `Partie`.
- Pré-évaluation silencieuse `450 ms` (cache LRU de `24` FEN). Lors d'un coup humain : prévisualisation optimiste (`pendingMove` maintient la pièce sur la case cible), pause pendule, timeout sécurité `5000 ms`, évaluation avant (`350 ms` si hors cache) + après (`400 ms`).
- Passe sans alerte si le coup termine la partie ou correspond au `bestMove` moteur.
- **Seuils d'alerte (`BLUNDER_CP = 350`)** :
  1. Permet un mat forcé adverse inexistant avant le coup.
  2. Laisse échapper un mat forcé en faveur du joueur vers une position qui n'est ni mat forcé ni `>= +350 cp`.
  3. Perte `cpLoss >= 350` centipions, **sauf** position déjà écrasante (`prev >= 700 && next >= 400`) ou déjà perdue (`prev <= -600 && next <= -600`).

## 3. Modes de Jeu, Compétition & Matchmaking

- **Modes dans `Partie` (`NewGameControls.tsx`)** :
  - `opponent` (Adversaire) : Humain vs moteur/personnalité (sélection visuelle, pré-sélection ~1300 Elo).
  - `mystery` (Adversaire Mystère) : identité et Elo masqués dans `PlayerBanner` jusqu'à `phase === 'over'`, enregistré avec `mode: 'mystery'`.
  - `duel` (Duel libre) : Humain vs Humain ou Moteur vs Moteur.
- **Mode Compétition (verrouillages UI dans `App.tsx`)** :
  - Au lancement : coupe l'analyse continue (`analysisOn`), le conseil auto (`advisorAuto`), efface `advisorHint`, verrouille `intuitionSurface = 'none'` (coupe sondes, indices en cascade et Scan `Alt`), désactive « Es-tu sûr de ton coup ? », masque le toggle et les flèches ECO, et désactive `AdvisorPanel` (`canPlayHint = false`).
- **Matchmaking (`POST /api/competition/propose`, `matchmaker.ts`)** :
  - Filtre les personnalités officielles disponibles dans la bande `[playerElo - 40, playerElo + 160]`. Si vide, sélectionne les `5` plus proches de `playerElo + 50`.
  - Tirage uniforme, couleur `w`/`b` à 50/50, livre d'ouverture aléatoire (`BookStore`) pour `rodent4`/`rodent5`.
  - Repli sans personnalité officielle : moteur aléatoire avec `pickOpponentElo` dans `[playerElo + 25, playerElo + 110]` borné `[800, 2800]`.

## 4. Profil, Classement Elo FIDE & Palmarès (`profileStore.ts`, `shared/src/competition.ts`)

- **Endpoints** : `GET /api/profile`, `PUT /api/profile` (`{ name?, elo?, resetHistory? }`), `POST /api/profile/duel` (`{ personalityId, outcome }`), `POST /api/competition/result`.
- **Modèle `profile.json`** : défaut `name: 'Joueur'`, `initialElo: 1200`, `elo: 1200`, compteurs `gamesPlayed`/`wins`/`draws`/`losses`, `history` (plafond `MAX_HISTORY = 200`, plus récentes en tête, `pgn` max `16 384` car., `openingName` max `120` car.), et `duels` (`V/N/D` + `lastPlayedIso` indexé par `personalityId` officiel).
- **Formule Elo FIDE (`computeEloUpdate`)** :
  - Facteur `K` : `40` si `gamesPlayed < 30`, `20` si `elo < 2400`, `10` si `elo >= 2400`.
  - `expected = 1 / (1 + 10 ** ((opponentElo - playerElo) / 400))`, `newElo = clamp(round(playerElo + K * (score - expected)), 400, 3000)`.
  - Validation `PUT /profile` : `name` `1..40` car., `elo` borné `[400, 2900]`.

## 5. Export PGN (`pgnExport.ts`)

- Génère un `.pgn` complet avec en-têtes `Event`, `Site`, `Date`, `Round`, `White`, `Black`, `WhiteElo`, `BlackElo`, `Result`, `Termination`, `TimeControl`, `ECO`, `Opening` (plus `SetUp`/`FEN` si départ non standard).
- Si un `GameReviewReport` est disponible, option d'export annoté Stockfish injectant les NAGs (`$1`, `$6`, `$2`, `$4`), `{ [%eval ...] }` orienté Blancs et variantes SAN (`4` plis) sur imprécisions/erreurs/gaffes.

## 6. Cas Limites & Critères d'Acceptation

- Un drapeau tombé face à un adversaire ne disposant que de son roi donne `1/2-1/2` (`insufficient`), jamais une défaite au temps.
- Pendant l'affichage de « Es-tu sûr de ton coup ? », la pendule reste figée ; si le joueur annule le coup, la pièce revient sur sa case d'origine.
- En Compétition, aucune aide moteur (analyse, conseil, flèches, intuition, Scan `Alt`, vérificateur de gaffe) n'est accessible.
- L'historique `profile.json` ne dépasse jamais `200` parties ; les duels n'acceptent que des `personalityId` présents dans le registre officiel.
