# Module d'apprentissage des ouvertures (Opening Trainer)

Créé le : 2026-12-05 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
- **Demande** : Ajouter un module d'apprentissage des ouvertures s'appuyant sur la base `lichess-org/chess-openings`.
- **Critères de succès** :
  1. Nouvel onglet **Ouvertures** dans la barre latérale, utilisant directement le plateau 2D/3D (flèches d'indice, retournement `F`, navigation `←`/`→`).
  2. Sélection d'une ouverture parmi les 3 865 lignes ECO (recherche texte/ECO, filtre par volume A–E et statut de révision, tirage aléatoire sur lignes ≥ 4 demi-coups).
  3. Entraînement interactif côté **Blancs**, **Noirs** ou **Deux camps** : coups adverses joués automatiquement, validation des coups utilisateur, mode **Guidé** (flèche du coup suivant) vs mode **Test**, indices à 2 niveaux, révélation de ligne, bouton **Jouer ici**.
  4. Suivi de progression persisté dans `localStorage` (ouvertures maîtrisées, série, bilan, réinitialisation) avec repli sécurisé en cas de sandbox/CSP.
  5. `npm run typecheck`, `npm test` et `npm run build` verts avec tests unitaires dédiés (`web/tests/openingTrainer.test.ts`).

## 2. Décisions Validées (One-Way Doors)
- Persistance de la progression d'apprentissage dans `localStorage` (`mychess.openingProgress.v1`) avec garde `try/catch` (zéro complexité serveur supplémentaire, réversible).
- Réutilisation stricte de `GameState` / `fromPgn` / `OpeningIndex` sans dupliquer les règles d'échecs.

## 3. Découpage & Suivi des Tranches
- [x] **T1 — Moteur pur `web/src/domain/openingTrainer.ts` et tests `web/tests/openingTrainer.test.ts`**
  `[Two-Way] · [Runtime] · [~240 lines / 2 files] · [Seams checked: Yes]`
- [x] **T2 — Hook `web/src/state/useOpeningTrainer.ts`, panneau `OpeningTrainerPanel.tsx` et câblage `App.tsx`**
  `[Two-Way] · [Runtime] · [~320 lines / 3 files] · [Seams checked: Yes]`

## 4. Journal de Preuves
- Commande : `npm run typecheck && npm test && npm run build`
- Résultats :
  - `typecheck` : 0 erreur (`shared`, `server`, `web`).
  - `@rcg/server` : 35/35 passés (5 fichiers).
  - `@rcg/web` : 37/37 passés (6 fichiers, dont 4 tests `openingTrainer.test.ts`).
  - `vite build` : réussi en 1,26 s.

## 5. Prochaine Tranche
Aucune — plan terminé.
