# Plan : Environnement 3D « Terre du Milieu » & 12 Pièces Asymétriques (Communauté vs Mordor)

Créé le : 2026-12-07 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
Créer un jeu d'échecs 3D inspiré du *Seigneur des Anneaux* (d'après la photo fournie) avec **12 sculptures asymétriques distinctes** (6 Blancs : La Communauté en ivoire doré sur socles crénelés de Minas Tirith ; 6 Noirs : Mordor en obsidienne noire sur socles sombres) et un **environnement 3D dédié** (`middle-earth-mordor` — **Terre du Milieu (3D)**) :
- **Pièces Blanches (`w`)** : Hobbit (Pion), Nain à la double hache (Tour), Elfe archer monté (Cavalier), Magicien au chapeau pointu & bâton (Fou), Reine Elfe à la fiole (Dame), Roi du Gondor à la couronne ailée & épée (Roi).
- **Pièces Noires (`b`)** : Uruk-hai au bouclier & lame (Pion), Tour Sombre à deux cornes (Tour), Cavalier Noir / Nazgûl (Cavalier), Sorcier Noir au bâton & Palantír (Fou), Araignée Géante / Reine Sombre (Dame), Seigneur des Ténèbres au heaume à 7 pointes & masse (Roi).
- **Diorama 3D** : 64 dalles marbre ambre & obsidienne volcanique, cadre sombre incrusté d'un liseré doré ardent, tour **Barad-dûr** avec **Œil de feu** pulsant à l'arrière-gauche et **Montagne du Destin** rougeoyante à l'arrière-droit.
- **Critères vérifiables** : `npm run typecheck`, `npm test` (dont `lotrGeometry3d.test.ts` testant les 12 pièces `w`/`b`, `lotrBoard3d.test.ts`, `themes.test.ts`) et `npm run build` verts.

## 2. Décisions Validées (One-Way Doors)
- Aucun One-Way Door : extension additive des registres et exploitation du paramètre `color` déjà passé à `PieceSetProvider.createPiece(type, material, color)`.

## 3. Découpage & Suivi des Tranches
- [x] **T1 — Primitives & 12 Pièces 3D Asymétriques (`procedural-lotr`) + Style `lotr-ivory-obsidian`**
  `[Two-Way] · [Runtime] · [~520 lines / 5 files] · [Seams checked: Yes]`
  - Créer `web/src/themes/lotrSculptPrimitives.ts` et `web/src/themes/lotrGeometry3d.ts`.
  - Ajouter `lotr-ivory-obsidian` dans `web/src/themes/pieceStyles.ts`.
  - Enregistrer `procedural-lotr` dans `web/src/themes/pieceModelRegistry.ts` et `web/src/themes/pieceModelFactory.ts`.
  - Ajouter `web/tests/lotrGeometry3d.test.ts`.
- [x] **T2 — Environnement 3D « Terre du Milieu (3D) » (`middle-earth-mordor`) & Intégration `ChessScene3D`**
  `[Two-Way] · [Runtime] · [~360 lines / 4 files] · [Seams checked: Yes]`
  - Créer `web/src/themes/lotrBoard3d.ts` (dalles marbre/obsidienne, liseré de l'Anneau ardent, Barad-dûr + Œil ardent animé, Montagne du Destin).
  - Étendre `customBoard3d` dans `shared/src/themes.ts`, enregistrer `middle-earth-mordor` dans `web/src/themes/boardThemes.ts` et raccorder `ChessScene3D.ts`.
  - Ajouter `web/tests/lotrBoard3d.test.ts` et mettre à jour `web/tests/themes.test.ts`.
- [x] **T3 — Vérification Finale, Build & Handoff**
  `[Two-Way] · [Runtime] · [~20 lines / 2 files] · [Seams checked: Yes]`
  - Exécuter `npm run typecheck`, `npm test`, `npm run build`.
  - Marquer le plan `TERMINÉ` et mettre à jour `HANDOFF.md`.

## 4. Journal de Preuves
- **T1–T3** :
  - Nouveaux fichiers : `web/src/themes/lotrSculptPrimitives.ts`, `web/src/themes/lotrGeometry3d.ts`, `web/src/themes/lotrBoard3d.ts`, `web/tests/lotrGeometry3d.test.ts`, `web/tests/lotrBoard3d.test.ts`.
  - Fichiers modifiés : `shared/src/themes.ts`, `web/src/themes/boardThemes.ts`, `web/src/themes/pieceStyles.ts`, `web/src/themes/pieceModelRegistry.ts`, `web/src/themes/pieceModelFactory.ts`, `web/src/themes/romanSculptPrimitives.ts` (clamp `v` dans `buildRomanPaludamentumGeometry`), `web/src/components/board3d/ChessScene3D.ts`, `web/tests/themes.test.ts`.
  - Vérifications exécutées : `npm run typecheck` (vert : shared, server, web), `npm test` (vert : 79 serveur + 102 web = 181/181), `npm run build` (vert : `vite build` 1.62s).

## 5. Prochaine Tranche
Aucune — plan terminé.
