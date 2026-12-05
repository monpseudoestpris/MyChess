# Modèles de pièces 2D

Créé le : 2026-12-05 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
- **Demande** : Ajouter d'autres modèles de pièces 2D (en complément du seul modèle Staunton procédural actuel).
- **Critères de succès** :
  1. Registre `pieceModels2d.ts` exposant **7 modèles 2D** distincts (`staunton-classic`, `tournament-merida`, `bauhaus`, `minimal-flat`, `gothic-medieval`, `art-deco`, `pixel-retro`), tous compatibles avec les 11 styles de couleurs (`pieceStyles.ts`), avec fallback sûr vers `staunton-classic`.
  2. Géométrie SVG complète (`0..1`) pour les 6 types de pièces (`p`, `r`, `n`, `b`, `q`, `k`), sans dépendance réseau ni licence tierce.
  3. Sélecteur **Modèle 2D** dans la barre d'outils du plateau en mode 2D, persisté dans `localStorage` (`mychess.pieceModel2d`) et appliqué au plateau 2D + modale de promotion.
  4. `npm run typecheck`, `npm test` et `npm run build` verts.

## 2. Décisions Validées (One-Way Doors)
- Aucun One-Way Door : ajout purement additif côté frontend (`pieceModel2dId?: string`, fallback `staunton-classic`).
- Le changement de modèle 2D conserve le style de couleurs (`pieceStyleId`) choisi afin d'autoriser librement toutes les combinaisons.

## 3. Découpage & Suivi des Tranches
- [x] **T1** — Registre & géométries SVG des 7 modèles 2D + `PieceSprite2D` + tests unitaires
  `[Two-Way] · [Static] · [~380 lines / 4 files] · [Seams checked: Yes]`
- [x] **T2** — Sélecteur UI « Modèle 2D », câblage `ChessBoard2D` / `PromotionModal` / `ChessBoard3D` / `App.tsx` & vérifications finales
  `[Two-Way] · [Runtime] · [~60 lines / 6 files] · [Seams checked: Yes]`

## 4. Journal de Preuves
- **T1** : créés `web/src/themes/pieceModels2d.ts`, `web/src/themes/pieceModels2dSets.ts` ; modifiés `web/src/themes/pieceSprites2d.tsx`, `web/tests/themes.test.ts`.
  - `npm run typecheck && npm test` : vert (35 serveur + 40 web).
- **T2** : modifiés `web/src/components/board/boardTypes.ts`, `web/src/components/board/ChessBoardContainer.tsx`, `web/src/components/board2d/ChessBoard2D.tsx`, `web/src/components/board2d/PromotionModal.tsx`, `web/src/components/board3d/ChessBoard3D.tsx`, `web/src/App.tsx`.
  - `npm run typecheck && npm test && npm run build` : vert (35 serveur + 40 web, `vite build` 1,33 s).

## 5. Prochaine Tranche
Aucune — plan terminé.
