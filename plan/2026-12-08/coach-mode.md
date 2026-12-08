# Plan — Mode Coach Interactif (MyChess)

Créé le : 2026-12-08 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
Ajouter un **Mode Coach** dans l’onglet **Apprendre** permettant de jouer une partie complète contre le Coach (Blancs ou Noirs, Elo calibré 1000–2200 / Max) avec retour pédagogique immédiat **dès le premier coup de l’ouverture** : verdict, 3 meilleurs choix alternatifs animables sur le plateau (`PvLinePlayer`), risques & punitions des coups moyens ou mauvais, et pause avec reprise du coup.

## 2. Décisions Validées (One-Way Doors)
- Premier sous-onglet **Coach** dans **Apprendre** (`LearnSubNav`), réutilisant `LearnBoardSnapshot` et `PvLinePlayer`.
- Évaluation dès le coup 1 via `review.start` (`startFen: fenBefore`, `moves: [playedUci]`, `multipv: 3`) sur un client WebSocket dédié.

## 3. Découpage & Suivi des Tranches
- [x] **T1 — Domaine pur d’analyse Coach (`coachAnalysis.ts`) & tests unitaires**
  `[Two-Way] · [Static] · [~280 lignes / 2 fichiers] · [Seams checked: N/A]`
- [x] **T2 — Hook `useCoachMode.ts`, panneau `CoachModePanel.tsx` & intégration dans `Apprendre`**
  `[Two-Way] · [Runtime] · [~480 lignes / 5 fichiers] · [Seams checked: Yes]`

## 4. Journal de Preuves
- `npm run typecheck && npm test && npm run build` : **0 erreur TypeScript**, **110 serveur + 129 web = 239/239 tests verts** (dont `web/tests/coachAnalysis.test.ts`), build Vite production vert (`1,75 s`).

## 5. Prochaine Tranche
Aucune — plan terminé.
