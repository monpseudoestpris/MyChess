# Plan : Environnement 3D « Acropole Romaine » & Pièces Romaines Sculptées

Créé le : 2026-12-07 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
Créer un environnement 3D d'échiquier inspiré de la photo fournie (« Greek Acropolis Chess » revisité avec pièces romaines) :
- **Échiquier 3D sculptural** (`acropolis-roman` — **Acropole Romaine (3D)**) : cases biseautées **or métallique** et **terre cuite romaine**, périmètre de ruines en marbre blanc, portique 4 colonnes à gauche, grand temple 6 colonnes à l'arrière-droit, mur arrière central avec emblème de foudre ailée dorée, statue dorée sur colonne dorée à l'arrière-gauche, statue terre cuite sur podium terre cuite à droite, le tout posé sur une table en bois chaud.
- **Jeu de pièces 3D romaines** (`procedural-roman` — **Romain Impérial (sculpté)**) + style de couleurs dédié (`roman-gold-terracotta` — **Or Impérial & Terre Cuite**) : Légionnaire au *scutum* & *gladius* (Pion), Colonne cannelée (Tour), Destrier ailé / Pégase impérial cabré (Cavalier), Sénateur/*Aquilifer* en toge avec étendard (Fou), Impératrice *Augusta* en *stola* & diadème (Dame), Empereur *Imperator* en cuirasse, cape & sceptre à l'aigle (Roi).
- **Critères vérifiables** :
  - `npm run typecheck` vert (shared, server, web).
  - Tests unitaires géométriques dédiés (`romanGeometry3d.test.ts`, `acropolisBoard3d.test.ts`, `themes.test.ts`) verts : sommets/normales finis, socles ancrés à `y = 0`, hiérarchie de hauteurs `Pion < Tour < Dame < Roi`, empreinte `< 1×1`, `dispose()` sans fuite, et présence de tous les éléments architecturaux du diorama.
  - `npm run build` vert.

## 2. Décisions Validées (One-Way Doors)
- Aucun One-Way Door : extension additive des registres `boardThemes`, `pieceStyles`, `pieceModelRegistry`, `pieceModelFactory` et de l'union `customBoard3d` dans `shared/src/themes.ts`.

## 3. Découpage & Suivi des Tranches
- [x] **T1 — Primitives & Pièces 3D Romaines (`procedural-roman`) + Style `roman-gold-terracotta`**
  `[Two-Way] · [Runtime] · [~450 lines / 5 files] · [Seams checked: Yes]`
  - Créer `web/src/themes/romanSculptPrimitives.ts` et `web/src/themes/romanGeometry3d.ts` (réutilisation des helpers géométriques communs de `greekSculptPrimitives.ts`).
  - Ajouter le style `roman-gold-terracotta` dans `web/src/themes/pieceStyles.ts`.
  - Enregistrer `procedural-roman` dans `web/src/themes/pieceModelRegistry.ts` et `web/src/themes/pieceModelFactory.ts`.
  - Ajouter `web/tests/romanGeometry3d.test.ts` et mettre à jour `web/tests/themes.test.ts`.
- [x] **T2 — Environnement 3D « Acropole Romaine » (`acropolis-roman`) & Intégration `ChessScene3D`**
  `[Two-Way] · [Runtime] · [~450 lines / 4 files] · [Seams checked: Yes]`
  - Créer `web/src/themes/acropolisBoard3d.ts` (diorama complet : table en bois, dalle marbre, cases or & terre cuite, ruines, portique 4 colonnes, temple 6 colonnes, mur à foudre ailée dorée, statue dorée sur colonne, statue terre cuite sur podium).
  - Étendre `customBoard3d` dans `shared/src/themes.ts`, enregistrer `acropolis-roman` dans `web/src/themes/boardThemes.ts` et raccorder `ChessScene3D.ts`.
  - Ajouter `web/tests/acropolisBoard3d.test.ts` et mettre à jour `web/tests/themes.test.ts`.
- [x] **T3 — Vérification Finale, Build & Handoff**
  `[Two-Way] · [Runtime] · [~20 lines / 2 files] · [Seams checked: Yes]`
  - Exécuter `npm run typecheck`, `npm test`, `npm run build` et vérifier le diff.
  - Marquer le plan `TERMINÉ` et mettre à jour `HANDOFF.md`.

## 4. Journal de Preuves
- **T1–T3** :
  - Nouveaux fichiers : `web/src/themes/romanSculptPrimitives.ts`, `web/src/themes/romanGeometry3d.ts`, `web/src/themes/acropolisBoard3d.ts`, `web/tests/romanGeometry3d.test.ts`, `web/tests/acropolisBoard3d.test.ts`.
  - Fichiers modifiés : `shared/src/themes.ts`, `web/src/themes/boardThemes.ts`, `web/src/themes/pieceStyles.ts`, `web/src/themes/pieceModelRegistry.ts`, `web/src/themes/pieceModelFactory.ts`, `web/src/components/board3d/ChessScene3D.ts`, `web/tests/themes.test.ts`.
  - Vérifications exécutées : `npm run typecheck` (vert : shared, server, web), `npm test` (vert : 79 serveur + 96 web = 175/175), `npm run build` (vert : `vite build` 1.60s).

## 5. Prochaine Tranche
Aucune — plan terminé.
