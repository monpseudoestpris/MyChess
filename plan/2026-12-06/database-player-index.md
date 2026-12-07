# Index des joueurs dans les bases de parties

Créé le : 2026-12-06 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
Ajouter un index des joueurs présents dans la base ouverte (`.si5`, `.si4`, `.pgn`) :
- Lister les joueurs de manière paginée avec recherche par nom (`q`) et filtre par initiale (`prefix` A–Z), sans jamais bloquer ni surcharger une base multi-Go (13,5M+ parties).
- Cliquer sur un joueur filtre immédiatement la liste des parties sur ce joueur et affiche ses parties (avec pastille de filtre actif effaçable en 1 clic).

## 2. Décisions Validées (One-Way Doors)
Aucune (ajout d'un endpoint `GET /api/databases/players` rétro-compatible + onglet interne `Parties | Joueurs` dans `GameViewerPanel`).

## 3. Découpage & Suivi des Tranches
- [x] **T1 — Backend : contrat partagé, `listPlayers` (.si5 / .si4 / .pgn), route API & tests**
  `[Two-Way] · [Runtime] · [~160 lines / 6 files] · [Seams checked: Yes]`
  Types `PlayerIndexEntry` / `PlayerIndexPage` / `PlayerIndexQuery` dans `shared/src/databases.ts`, helper `queryPlayerIndex` dans `databaseCommon.ts`, implémentation sur `Scid5Reader`, `Scid4Reader`, `PgnReader`, `GameDatabaseService`, route `GET /api/databases/players` et tests serveur.
- [x] **T2 — Frontend : client API, vue « Joueurs » (recherche, A–Z, pagination) et clic -> parties**
  `[Two-Way] · [Runtime] · [~180 lines / 4 files] · [Seams checked: Yes]`
  `api.listDatabasePlayers` dans `apiClient.ts`, composant `PlayerIndexView.tsx` + intégration par onglets `Parties | Joueurs` dans `GameViewerPanel.tsx` avec pastille joueur actif.

## 4. Journal de Preuves
- **T1** : `shared/src/databases.ts`, `server/src/databases/{databaseCommon,scid5Reader,scid4Reader,pgnReader,gameDatabaseService}.ts`, `server/src/routes/databaseRoutes.ts`, `server/tests/databasesApi.test.ts` — `npm run typecheck`, `vitest run tests/databasesApi.test.ts` (2/2).
- **T2** : `web/src/services/apiClient.ts`, `web/src/components/viewer/{PlayerIndexView.tsx,PlayerIndexView.module.css,GameViewerPanel.tsx}` — `npm run typecheck`, `npm test` (51 serveur + 60 web) et `npm run build` verts.

## 5. Prochaine Tranche
Aucune (plan terminé).
