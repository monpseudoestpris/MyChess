# Mode Entraînement aux Finales

Créé le : 2026-12-06 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
Ajouter un onglet **Finales** dans MyChess permettant de choisir un type de finale (mats élémentaires, finales de pions, finales techniques classiques, ou compositeur libre de matériel), de générer une position aléatoire jouable (vérifiée rapidement par le moteur UCI si configuré), de la résoudre contre le moteur UCI (force max ou Elo réglable) avec 3 niveaux de conseils (Sans aide / À la demande / Guidé), des fiches méthode pliables, une détection de gaffe avec annulation, un bouton « Objectif atteint » dès avantage décisif, et un suivi de progression persisté par catégorie.

## 2. Décisions Validées (One-Way Doors)
Aucune One-Way Door (aucune modification serveur, schéma ou protocole WebSocket : `useEndgameTrainer` réutilise le protocole `/ws` existant sur une connexion dédiée).

## 3. Découpage & Suivi des Tranches
- [x] **T1 — Domaine Finales (catalogue, générateur aléatoire, session & progression) + tests**
  `[Two-Way] · [Static] · [~480 lines / 4 files] · [Seams checked: N/A]`
- [x] **T2 — Hook d'orchestration UCI `useEndgameTrainer`**
  `[Two-Way] · [Runtime] · [~320 lines / 1 file] · [Seams checked: N/A]`
- [x] **T3 — UI `EndgameTrainerPanel`, styles scopés & intégration `App.tsx`**
  `[Two-Way] · [Runtime] · [~450 lines / 4 files] · [Seams checked: N/A]`

## 4. Journal de Preuves
- Fichiers créés : `web/src/domain/endgameCatalog.ts`, `web/src/domain/endgameGenerator.ts`, `web/src/domain/endgameSession.ts`, `web/src/state/useEndgameTrainer.ts`, `web/src/components/endgames/EndgameTrainerPanel.tsx`, `web/src/components/endgames/EndgameTrainerPanel.module.css`, `web/tests/endgameDomain.test.ts`.
- Fichiers modifiés : `web/src/components/ui/Icon.tsx`, `web/src/App.tsx`.
- Commandes exécutées :
  - `npm run typecheck` : vert (0 erreur sur `shared`, `server`, `web`).
  - `npm test` : vert (**35 serveur + 48 web** dont 8 tests `endgameDomain.test.ts`).
  - `npm run build` : vert (bundle production Vite + `tsc` en 1,38 s).

## 5. Prochaine Tranche
Aucune — plan terminé.
