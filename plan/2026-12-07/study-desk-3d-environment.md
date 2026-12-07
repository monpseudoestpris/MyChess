# Plan : Environnement 3D « Bureau d'Étude » (Pot de Fleur, Stylos, Lampe & Mug)

Créé le : 2026-12-07 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
Créer un environnement 3D chaleureux **Bureau d'Étude (3D)** (`study-desk`) autour de l'échiquier :
- Bureau en bois chaud avec sous-main en cuir, échiquier en érable & noyer à liseré laiton (surface `y = 0`, zéro Z-fighting), **pot de fleur** en terre cuite avec feuillage vert et boutons floraux, **pot à crayons garni de stylos & crayons**, **carnet de notes** avec stylo posé, **mug de café** sur sous-verre, **pile de livres d'échecs** et **lampe de bureau** en laiton à abat-jour vert émeraude éclairant doucement le plateau.
- Critères : `npm run typecheck`, `npm test` (dont `studyDeskBoard3d.test.ts` avec garde anti-Z-fighting) et `npm run build` verts.

## 2. Décisions Validées (One-Way Doors)
- Aucun One-Way Door : extension additive de `customBoard3d` dans `shared/src/themes.ts` et enregistrement dans `boardThemes.ts` & `ChessScene3D.ts`.

## 3. Découpage & Suivi des Tranches
- [x] **T1 — Diorama 3D `studyDeskBoard3d.ts`, Câblage & Tests**
  `[Two-Way] · [Runtime] · [~380 lines / 5 files] · [Seams checked: Yes]`
  - Créer `web/src/themes/studyDeskBoard3d.ts`.
  - Ajouter `'study-desk'` à `shared/src/themes.ts`, `web/src/themes/boardThemes.ts` et `web/src/components/board3d/ChessScene3D.ts`.
  - Ajouter `web/tests/studyDeskBoard3d.test.ts` et mettre à jour `web/tests/themes.test.ts`.
- [x] **T2 — Vérification Finale, Build & Handoff**
  `[Two-Way] · [Runtime] · [~20 lines / 2 files] · [Seams checked: Yes]`
  - `npm run typecheck`, `npm test`, `npm run build`, mise à jour `plan/` & `HANDOFF.md`.

## 4. Journal de Preuves
- **T1–T2** :
  - Nouveaux fichiers : `web/src/themes/studyDeskBoard3d.ts`, `web/tests/studyDeskBoard3d.test.ts`.
  - Fichiers modifiés : `shared/src/themes.ts`, `web/src/themes/boardThemes.ts`, `web/src/components/board3d/ChessScene3D.ts`, `web/tests/themes.test.ts`.
  - Vérifications exécutées : `npm run typecheck` (vert), `npm test` (79 serveur + 103 web = 182/182), `npm run build` (`vite build` 1.69s).

## 5. Prochaine Tranche
Aucune — plan terminé.
