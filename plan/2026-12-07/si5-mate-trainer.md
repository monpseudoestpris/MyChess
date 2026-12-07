# Extraction des mats (.si5) & Onglet dédié « Mats »

Créé le : 2026-12-07 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
- Extraire / filtrer à la volée les parties se terminant par un **échec et mat** depuis la base locale `.si5` (ainsi que `.si4` et `.pgn`), sans pré-indexation bloquante.
- Proposer un **onglet dédié « Mats »** dans la barre latérale principale pour s'entraîner en mode interactif : positionner l'échiquier **côté vainqueur**, exactement **$N$ coups avant le mat** ($N$ paramétrable : `1`, `2`, `3`, `4`, `5`… jusqu'à `10`), avec indices, révélation, statistiques de série/précision et accès à la partie complète / analyse Stockfish.

## 2. Décisions Validées (One-Way Doors)
- **Option B retenue par l'utilisateur** : onglet dédié **« Mats »** dans la barre latérale principale (réutilisant la base active `.si5` / `.si4` / `.pgn`, avec possibilité d'ouvrir/changer de base directement dans le panneau).
- **Mode interactif** retenu (tirage à la volée + filtre « Terminées par échec et mat uniquement » dans **Bases**, sans export PGN de lot).

## 3. Découpage & Suivi des Tranches
- [x] **T1 — Détecteur de mat rapide & filtrage serveur**
  `[Two-Way] · [Runtime] · [~280 lines / 6 files] · [Seams checked: Yes]`
- [x] **T2 — Logique pure « Résoudre un mat » (N coups avant, côté vainqueur)**
  `[Two-Way] · [Runtime] · [~160 lines / 2 files] · [Seams checked: Yes]`
- [x] **T3 — Onglet dédié « Mats » & filtre Mat dans Bases**
  `[Two-Way] · [Runtime] · [~260 lines / 6 files] · [Seams checked: Yes]`

## 4. Journal de Preuves
- **T1** : `server/src/databases/scidMateDetector.ts`, `shared/src/databases.ts`, `server/src/databases/databaseCommon.ts`, `server/src/routes/databaseRoutes.ts`, `server/src/databases/scid5Reader.ts`, `server/src/databases/scid4Reader.ts`, `server/src/databases/pgnReader.ts`, `server/tests/scidMateDetector.test.ts`.
  - `npm run test --workspace=@rcg/server` : **79/79** verts (dont 8 nouveaux tests de détection de mat SCID/PGN).
- **T2** : `web/src/domain/guessMoveSession.ts`, `web/tests/guessMoveSession.test.ts`.
  - `npm run test --workspace=@rcg/web` : **82/82** verts (dont `createSolveMateSession` 1..N coups et acceptation mat alternatif).
- **T3** : `web/src/services/apiClient.ts`, `web/src/state/useMateTrainer.ts`, `web/src/components/mates/MateTrainerPanel.tsx`, `web/src/components/mates/MateTrainerPanel.module.css`, `web/src/components/viewer/GameViewerPanel.tsx`, `web/src/App.tsx`.
  - `npm run typecheck`, `npm test` (79 serveur + 82 web = **161/161**) et `npm run build` vérifiés.

## 5. Prochaine Tranche
Aucune — plan terminé.
