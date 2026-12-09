# Plan — Vague 2 de 8 Personnalités « Extrêmes » (Nul en ouverture, Roi Promeneur, Perroquet, Sans Finale…)

Créé le : 2026-12-09 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
Enrichir la collection **`extreme` (« Extrêmes »)** de **8 nouvelles personnalités caricaturées** (passant de 8 à **16 Extrêmes** : 8 Rodent IV + 8 Rodent V, soit **160 personnalités officielles** au total) ciblant les défauts asymétriques par phase de jeu (catastrophique en ouverture, perroquet qui s'écroule hors théorie, obsédé de la Dame précoce, génie incapable de jouer une finale, aveugle tactique, pousse-pion borgne) :
- **Rodent IV (4 nouvelles)** :
  1. **Gaston Brouillon** (*Le Désastre d'Ouverture*, `1920 Elo`) — joue **1.Ch3 / 2.Ca3** et **1...Ch6 / 2...Ca6** (`PrimaryPstWeight=0`, `SecondaryPstWeight=0`, `PawnShield=15`), mais devient redoutable en milieu de jeu (`SearchSkill=10`, `PiecePressure=440`) si l'on ne punit pas son début calamiteux.
  2. **Célestin Par-Cœur** (*Le Perroquet de Théorie*, `1260 Elo`) — récite 12 demi-coups de *Partie Espagnole Fermée* ou de *Sicilienne Najdorf* comme un maître (`repertoireMaxPlies=12`), puis s'écroule dès le coup 7 hors de ses fiches (`SearchSkill=1`, `Selectivity=480`).
  3. **Duchesse Belladone** (*L'Obsédée de la Dame*, `1560 Elo`) — sort sa Dame au 2e coup (`2.Dh5` / `2...Dh4`) et perd dix temps à la sauver (`QueenValueMg=1500`, `QueenValueEg=1500`, `KeepQueen=100`, `MinorVsQueen=-50`, `PrimaryPstWeight=15`).
  4. **Professeur Sablier** (*Le Génie Sans Finale*, `2020 Elo`) — dévore sa pendule (`SlowMover=500`), joue un milieu de jeu magistral (`Outposts=480`, `PrimaryPstWeight=200`), mais ne sait pas convertir la moindre finale (`PassedPawns=0`, `PawnValueEg=50`, `RookValueEg=300`, `Contempt=-85`).
- **Rodent V (4 nouvelles)** :
  5. **Sa Majesté Théodore** (*Le Roi Promeneur*, `1760 Elo`) — joue la *Promenade Royale / Bongcloud* (`1.e4 e5 2.Re2` & `2...Re7`) avec `OwnSafety=0`, `OwnPST=0`, `forwardness=220`.
  6. **Capitaine Crabe** (*L'Attaquant par les Coins*, `1620 Elo`) — snobe le centre pour pousser `1.a4` et `2.h4` (*Ouverture du Crabe* / *Défense des Deux Flancs*) avec `OwnPST=0`, `OwnPawns=15`, `OwnMobility=480`.
  7. **Prosper Lunatique** (*Le Stratège dans la Lune*, `1660 Elo`) — bâtit une structure académique (`OwnPawns=500`, `OwnPST=500`) mais oublie 100 % des menaces tactiques adverses (`OppThreats=0`, `OwnThreats=0`, `OwnSafety=25`).
  8. **Félix Pousse-Pion** (*Le Sprinter Borgne*, `1590 Elo`) — fonce à Dame avec ses propres pions (`OwnPassers=500`, `forwardness=240`) en ignorant totalement les pions passés adverses (`OppPassers=0`, `OppMobility=0`).

## 2. Décisions Validées (One-Way Doors)
- Ajout des champs optionnels `strictFavoriteOpenings?: boolean` et `repertoireMaxPlies?: number` sur `OfficialPersonalityMeta` afin que ces caricatures jouent **systématiquement** leur ouverture signature (ou leur récitation profonde de 12 plis pour *Célestin Par-Cœur*) lors d'un match.

## 3. Découpage & Suivi des Tranches
- [x] **T1 — Ouvertures signatures (`openingRepertoire.ts`), options de répertoire (`engineOrchestrator.ts`), specs `extremePersonalities.ts` & 8 fichiers `.txt`**
  `[Two-Way] · [Runtime] · [~340 lignes / 12 fichiers] · [Seams checked: Yes]`
- [x] **T2 — Génération & conversion `480×600` `.webp` des 8 nouveaux portraits studio**
  `[Two-Way] · [Static] · [8 assets .webp] · [Seams checked: N/A]`
- [x] **T3 — Mise à jour des tests (`160` personnalités), `typecheck`, tests & `build`**
  `[Two-Way] · [Static] · [~35 lignes / 3 fichiers de test] · [Seams checked: Yes]`

## 4. Journal de Preuves
- **Fichiers créés / modifiés** :
  - `shared/src/personality.ts`, `server/src/personalities/openingRepertoire.ts`, `server/src/match/engineOrchestrator.ts`, `server/src/personalities/extremePersonalities.ts`
  - `data/personalities/rodent4/extreme-{gaston-brouillon,celestin-par-coeur,duchesse-belladone,professeur-sablier}.txt`
  - `data/personalities/rodent5/extreme-{roi-theodore,capitaine-crabe,prosper-lunatique,felix-pousse-pion}.txt`
  - `web/public/portraits/extreme/{gaston-brouillon,celestin-par-coeur,duchesse-belladone,professeur-sablier,roi-theodore,capitaine-crabe,prosper-lunatique,felix-pousse-pion}.webp` (`480×600`, `19 Ko` à `54 Ko`)
  - `server/tests/{rodentCatalog,openingRepertoire,api}.test.ts`
- **Commandes & résultats réels** :
  - `npx vitest run --reporter=basic server/tests/rodentCatalog.test.ts server/tests/openingRepertoire.test.ts server/tests/api.test.ts` : **26/26 tests verts** (`160` personnalités officielles uniques dont `16` Extrêmes, `149` Rodent + `11` Lc0/Maia).
  - `npm run typecheck` : **0 erreur TypeScript**.
  - `npm run build` : **build Vite production vert**.

## 5. Prochaine Tranche
Aucune (`TERMINÉ`). Prochain volet de la feuille de route : **Pack C — Bases Vivantes : Solitaire Chess Intelligent, Sparring par Tabiyas & Théorie Humaine `.si5`**.
