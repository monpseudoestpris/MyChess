# Plan — Pack D : Calcul Pur sans Bouger les Pièces & Finales Syzygy 3–5 Pièces (MyChess)

Créé le : 2026-12-09 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
Quatrième et dernier volet de la feuille de route d'apprentissage MyChess :
1. **Atelier `Apprendre → Calcul` (« Calcul sans bouger les pièces » & « Coups candidats de Kotov »)** :
   - L'échiquier reste **figé sur la position de départ** pendant que l'élève sélectionne d'abord **2 à 3 coups candidats** au premier coup, puis compose une variante complète de **3 ou 4 demi-coups** (`1. Mon coup → 2. Meilleure défense adverse → 3. Ma suite [→ 4. Réponse]`) visualisée par des flèches numérotées (`#1`, `#2`, `#3`, `#4`) et badges sur le plateau 2D/3D (clic plateau ou saisie/sélection SAN par pièce) ;
   - **Validation Stockfish (`MultiPV 2` + `WDL`)** : vérifie non seulement la justesse du 1er coup (et sa présence parmi les coups candidats), mais aussi si l'élève a anticipé la **vraie meilleure défense** de l'adversaire plutôt qu'une réplique complaisante (*hope chess*), avec score de rigueur et rejeu sur l'échiquier ;
   - Sources : **12 études de calcul curatées**, tirage depuis la **base `.si5`** ou import de la **position de la partie en cours**.
2. **Téléchargeur & Configurateur local Tablebases Syzygy (`3–4` pièces rapide & `5` pièces complet) + Auto-branchement `SyzygyPath`** :
   - Téléchargement HTTPS strictement sur liste blanche (`https://tablebase.lichess.ovh/tables/standard/...`, re-validé à chaque redirection, timeouts, bornes de taille, noms canoniques `^K[QRBNP]{0,4}vK[QRBNP]{0,4}\.rtb[wz]$`, écriture atomique `.part` et reprise incrémentale) dans `data/syzygy/` ;
   - Choix du **Pack 3–4 pièces (35 tables / 70 fichiers `.rtbw`+`.rtbz`, ~6,8 Mo)** et option **Pack 5 pièces (110 tables / 220 fichiers, ~939 Mo)**, ou sélection d'un dossier Syzygy local existant ;
   - Configuration automatique non destructive de l'option UCI `SyzygyPath` sur tous les moteurs Stockfish enregistrés dans `EngineStore`, exposée dans `Moteurs → Télécharger & installer`.
3. **Drills chirurgicaux de conversion & de survie sur finales réelles `.si5` (`Apprendre → Finales`)** :
   - Extraction serveur zéro-dépendance (`POST /api/databases/random-endgame`) de finales réelles à `3–5` pièces (exactes Syzygy) ou `5–7` pièces issues de la base `.si5`/`.si4`/`.pgn` ouverte ;
   - Détection automatique du contrat théorique (`UCI_ShowWDL` + `SyzygyPath` : **Convertir un gain** vs **Sauver une nulle théorique**) et **mode survie strict** qui réinitialise immédiatement au coup fautif dès que le verdict théorique bascule (`Gain → Nulle/Perte` ou `Nulle → Perte`).

## 2. Décisions Validées & Sécurité (One-Way Doors)
- **Sécurité téléchargement (`security-audit`)** : ajout exclusif de `tablebase.lichess.ovh` en `https:` dans `HTTPS_ONLY_HOSTS` (`engineCatalog.ts`), suivi manuel des redirections via `fetchWithAllowlist`, validation par expression régulière stricte de chaque nom `.rtbw`/`.rtbz` généré côté serveur (zéro URL fournie par le client), confinement du dossier cible via `validateInstallDir`, plafond de `32 Mo` par fichier `.rtbw`/`.rtbz` et rejet de toute réponse HTML d'erreur.
- **Anti-accrétion (`safe-refactor`)** : logique d'extraction serveur isolée dans le module Sprout `server/src/databases/endgameExtractor.ts`, installateur Syzygy isolé dans `server/src/engines/syzygyInstaller.ts`, et logique WDL/survie isolée dans `web/src/domain/endgameDrill.ts`.

## 3. Découpage & Suivi des Tranches
- [x] **T1 — Domaine pur & Atelier `Apprendre → Calcul` (`blindCalculation.ts`, `useBlindCalculation.ts`, `BlindCalculationPanel.tsx` + tests)**
  `[Two-Way] · [Runtime] · [~460 lignes / 6 fichiers] · [Seams checked: Yes]`
- [x] **T2 — Téléchargeur/Configurateur Syzygy 3–4–5 pièces & auto-branchement `SyzygyPath` (`syzygyInstaller.ts`, routes, `EngineInstallerTab.tsx` + tests)**
  `[Two-Way] · [Runtime] · [~390 lignes / 8 fichiers] · [Seams checked: Yes]`
- [x] **T3 — Extracteur `.si5` de finales réelles & Drills de conversion/survie WDL stricts (`endgameExtractor.ts`, `endgameDrill.ts`, `useEndgameTrainer.ts`, `EndgameTrainerPanel.tsx` + tests)**
  `[Two-Way] · [Runtime] · [~360 lignes / 7 fichiers] · [Seams checked: Yes]`

## 4. Journal de Preuves
- `npm run typecheck` : **0 erreur** (`@rcg/shared`, `@rcg/server`, `@rcg/web`).
- Suites de tests web & serveur (`web/tests/*`, `syzygyInstaller.test.ts`, `endgameExtractor.test.ts`, `humanOpeningTree.test.ts`, `databasesApi.test.ts`, `engineCatalog.test.ts`, `engineInstaller.test.ts`, `engineInstallRoutes.test.ts`, `srsApi.test.ts`) : **50 suites / 172 tests passés (100 %)**.
- `npm run build` : **succès (`dist/` compilé en 2,21 s)**.

## 5. Prochaine Tranche
Aucune — les Packs A, B, C et D sont tous terminés.
