# Intégration des dépôts Three.js (ibra-kdbra, CIS-Ajay, morph-chess)

- **Créé le** : 2026-12-04
- **Statut** : TERMINÉ

## Demande & Objectif Vérifiable
Intégrer dans la vue 3D de `mychess` les ressources 3D des trois dépôts GitHub :
1. `ibra-kdbra/Chessboard-three.js` : 3 jeux de pièces 3D (`Classic`, `Iconic`, `Minions`).
2. `CIS-Ajay/chess_threeJs` : 1 jeu de pièces 3D GLTF/GLB (`Sketchfab GLTF`).
3. `AmethystineAlpaca/morph-chess` : 2 jeux de pièces 3D gemmes (`Ruby`, `Night Oath`) + 2 plateaux 3D sculpturaux (`Dusk Mirror`, `Midnight Silver`).

## Décisions Validées (One-Way Doors)
- **Périmètre** : 6 jeux de pièces 3D + plateaux `Dusk Mirror` & `Midnight Silver` (sans effets shatter/audio/Brilliance).
- **UX** : Sélecteur « Modèle 3D » distinct du sélecteur « Pièces » (matériaux) en mode 3D.

## Découpage & Suivi des Tranches
- [x] **T1** : Copie des assets 3D & modules vendor `morph-chess`, notices de licences (`THIRD_PARTY_LICENSES.md`) et registre `pieceModelRegistry.ts`.
  `[Two-Way] · [Static] · [~120 lines / 3 files + static assets] · [Seams checked: Yes]`
- [x] **T2** : Extension de `PieceSetProvider` + fournisseurs `IbraJsonPieceProvider` et `CisAjayGltfPieceProvider` (`externalPieceProviders.ts`).
  `[Two-Way] · [Runtime] · [~190 lines / 2 files] · [Seams checked: Yes]`
- [x] **T3** : Façade Morph Chess (`morphChessProvider.ts`) pour `Ruby`, `Night Oath`, `Dusk Mirror` et `Midnight Silver` + ajout des 2 thèmes dans `boardThemes.ts` et `shared/src/themes.ts`.
  `[Two-Way] · [Runtime] · [~220 lines / 4 files] · [Seams checked: Yes]`
- [x] **T4** : Branchement dans `ChessScene3D`, `ChessBoard3D`, `ChessBoardContainer`, `App.tsx`, tests unitaires (`web/tests/themes.test.ts`), validation complète (`typecheck`, `test`, `build`) et mise à jour `HANDOFF.md`.
  `[Two-Way] · [Runtime] · [~175 lines / 5 files] · [Seams checked: Yes]`

## Journal de Preuves
- `npm run typecheck` : vert sur `@rcg/shared`, `@rcg/server` et `@rcg/web` (0 erreur).
- `npm test` : vert — 27 tests serveur (`4 files`) + 24 tests web (`3 files`, dont 3 tests dans `web/tests/themes.test.ts` couvrant les 11 thèmes d'échiquiers et les 7 modèles 3D).
- `npm run build` : vert (`112 modules transformed`, `dist/assets/midnight-marble-*.png` et `dist/models/{ibra,cis-ajay}` présents).

## Prochaine Tranche
Aucune — plan terminé.
