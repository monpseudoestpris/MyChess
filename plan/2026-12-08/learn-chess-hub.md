# Plan — Onglet « Apprendre » (MyChess)

Créé le : 2026-12-08 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
Créer un onglet unifié **Apprendre** dans la barre latérale de MyChess regroupant **Ouvertures** et **Finales** existants ainsi que 5 nouveaux ateliers pédagogiques exploitant Stockfish/Maia, les bases `.si5`/`.si4`/`.pgn`, les puzzles Lichess `.csv.zst` et un analyseur positionnel pur (`chess.js`).

## 2. Décisions Validées (One-Way Doors)
- **Navigation latérale** : **Ouvertures** et **Finales** regroupés dans **Apprendre** ; **Bases**, **Mats** et **Problèmes** conservés en accès rapide dans le rail avec ponts 1-clic depuis **Apprendre**.
- **Format des articles** : 12 articles interactifs en français (format *livre vivant* avec diagrammes synchronisés sur le plateau 2D/3D et mini-défis validés automatiquement par `chess.js`).
- **Esthétique** : stricte conformité à `DESIGN.md` (Obsidienne & Or Champagne, icônes SVG `Icon.tsx`, `tabular-nums`).

## 3. Découpage & Suivi des Tranches
- [x] **T1 — Socle « Apprendre », surlignage de cases 2D & regroupement Ouvertures/Finales**
  `[Two-Way] · [Runtime] · [~280 lignes / 6 fichiers] · [Seams checked: Yes]`
- [x] **T2 — Analyseur positionnel pur (`positionFeatures.ts`) & Atelier « Contrôle du centre »**
  `[Two-Way] · [Runtime] · [~420 lignes / 5 fichiers] · [Seams checked: N/A]`
- [x] **T3 — Catalogue & Entraîneur « Figures de mat » (16 schémas + ponts Lichess/`.si5`)**
  `[Two-Way] · [Runtime] · [~450 lignes / 5 fichiers] · [Seams checked: N/A]`
- [x] **T4 — Atelier « Juger une position » (Stockfish + Base `.si5` + Facteurs positionnels)**
  `[Two-Way] · [Runtime] · [~460 lignes / 5 fichiers] · [Seams checked: Yes]`
- [x] **T5 — Atelier « Tactique & Stratégie » (16 fiches + exercices + ponts Lichess/moteur)**
  `[Two-Way] · [Runtime] · [~430 lignes / 5 fichiers] · [Seams checked: N/A]`
- [x] **T6 — Bibliothèque d’« Articles Interactifs » (12 articles) & Finitions**
  `[Two-Way] · [Runtime] · [~500 lignes / 6 fichiers] · [Seams checked: N/A]`

## 4. Journal de Preuves
- **T1** : `boardTypes.ts`, `ChessBoard2D.tsx`, `Icon.tsx`, `LearnSubNav.tsx`, `LearnHub.module.css`, `App.tsx` — `npm run typecheck` vert.
- **T2** : `positionFeatures.ts`, `centerExercises.ts`, `useCenterLab.ts`, `CenterControlPanel.tsx`, `useLearnHub.ts`, `web/tests/positionFeatures.test.ts` (4/4 verts).
- **T3** : `matingPatterns.ts`, `useMatingPatterns.ts`, `MatingPatternsPanel.tsx`, `web/tests/matingPatterns.test.ts` (16/16 figures vérifiées `isCheckmate() === true`).
- **T4** : `positionJudge.ts`, `usePositionJudge.ts`, `PositionJudgePanel.tsx`, `web/tests/positionJudge.test.ts` (4/4 verts, évaluation Stockfish MultiPV 3 lignes via `review.start` + extraction `.si5`).
- **T5** : `tacticsStrategyCatalog.ts`, `useTacticsStrategy.ts`, `TacticsStrategyPanel.tsx`, `web/tests/tacticsStrategy.test.ts` (16/16 fiches vérifiées).
- **T6** : `articlesTypes.ts`, `articlesContentPart1.ts`, `articlesContentPart2.ts`, `useLearnArticles.ts`, `LearnArticlesPanel.tsx`, `web/tests/learnArticles.test.ts` (12/12 articles vérifiés).
- **Validation globale finale** : `npm run typecheck && npm test && npm run build` — **110 serveur + 127 web = 237/237 tests verts**, build Vite production vert (`1.74s`).

## 5. Prochaine Tranche
Aucune — plan terminé.
