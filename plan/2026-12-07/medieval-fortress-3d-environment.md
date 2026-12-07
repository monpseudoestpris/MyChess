# Plan : Environnement 3D « Citadelle Médiévale » & Pièces Médiévales Sculptées

Créé le : 2026-12-07 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
Créer un environnement 3D d'échiquier et un jeu de pièces médiévales inspirés de la seconde photo fournie (forteresse gothique en pierre sombre crénelée + armées Bronze antique vs Acier sombre sur socles hexagonaux) :
- **Échiquier 3D sculptural** (`medieval-fortress` — **Citadelle Médiévale (3D)**) : plateau de 64 dalles de pierre biseautées (ardoise claire & basalte sombre) entouré de remparts crénelés, corbeaux/mâchicoulis, murs de donjon à contreforts et fenêtres ogivales/meurtrières sur les 4 faces.
- **Jeu de pièces 3D médiévales** (`procedural-medieval` — **Médiéval Citadelle (sculpté)**) + style de couleurs dédié (`medieval-bronze-iron` — **Bronze Antique & Acier Sombre**) : Fantassin au *chapel de fer*, bouclier & lance (Pion), Donjon cylindrique crénelé à mâchicoulis (Tour), Chevalier monté en armure à la lance (Cavalier), Évêque en chape & mitre pointue (Fou), Reine couronnée à l'étendard royal (Dame), Roi en armure, manteau royal & épée (Roi) sur socles hexagonaux biseautés.
- **Critères vérifiables** :
  - `npm run typecheck`, `npm test` (dont `medievalGeometry3d.test.ts`, `medievalBoard3d.test.ts`, `themes.test.ts`) et `npm run build` verts.

## 2. Décisions Validées (One-Way Doors)
- Aucun One-Way Door : extension additive des registres `boardThemes`, `pieceStyles`, `pieceModelRegistry`, `pieceModelFactory` et de l'union `customBoard3d` dans `shared/src/themes.ts`.

## 3. Découpage & Suivi des Tranches
- [x] **T1 — Primitives & Pièces 3D Médiévales (`procedural-medieval`) + Style `medieval-bronze-iron`**
  `[Two-Way] · [Runtime] · [~480 lines / 5 files] · [Seams checked: Yes]`
  - Créer `web/src/themes/medievalSculptPrimitives.ts` et `web/src/themes/medievalGeometry3d.ts`.
  - Ajouter `medieval-bronze-iron` dans `web/src/themes/pieceStyles.ts`.
  - Enregistrer `procedural-medieval` dans `web/src/themes/pieceModelRegistry.ts` et `web/src/themes/pieceModelFactory.ts`.
  - Ajouter `web/tests/medievalGeometry3d.test.ts`.
- [x] **T2 — Environnement 3D « Citadelle Médiévale » (`medieval-fortress`) & Intégration `ChessScene3D`**
  `[Two-Way] · [Runtime] · [~400 lines / 4 files] · [Seams checked: Yes]`
  - Créer `web/src/themes/medievalBoard3d.ts`.
  - Étendre `customBoard3d` dans `shared/src/themes.ts`, enregistrer `medieval-fortress` dans `web/src/themes/boardThemes.ts` et raccorder `ChessScene3D.ts`.
  - Ajouter `web/tests/medievalBoard3d.test.ts` et mettre à jour `web/tests/themes.test.ts`.
- [x] **T3 — Vérification Finale, Build & Handoff**
  `[Two-Way] · [Runtime] · [~20 lines / 2 files] · [Seams checked: Yes]`
  - Exécuter `npm run typecheck`, `npm test`, `npm run build`.
  - Marquer le plan `TERMINÉ` et mettre à jour `HANDOFF.md`.

## 4. Journal de Preuves
- **T1–T3** :
  - Nouveaux fichiers : `web/src/themes/medievalSculptPrimitives.ts`, `web/src/themes/medievalGeometry3d.ts`, `web/src/themes/medievalBoard3d.ts`, `web/tests/medievalGeometry3d.test.ts`, `web/tests/medievalBoard3d.test.ts`.
  - Fichiers modifiés : `shared/src/themes.ts`, `web/src/themes/boardThemes.ts`, `web/src/themes/pieceStyles.ts`, `web/src/themes/pieceModelRegistry.ts`, `web/src/themes/pieceModelFactory.ts`, `web/src/components/board3d/ChessScene3D.ts`, `web/tests/themes.test.ts`.
  - Vérifications exécutées : `npm run typecheck` (vert : shared, server, web), `npm test` (vert : 79 serveur + 99 web = 178/178), `npm run build` (vert : `vite build` 1.61s).

## 5. Prochaine Tranche
Aucune — plan terminé.
