# Export PGN & Bilan de partie Stockfish

Créé le : 2026-12-07 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
Permettre après (ou pendant) une partie :
1. D'exporter et télécharger la partie en fichier `.pgn` horodaté avec en-têtes complets (`Event`, `Site`, `Date`, `White`, `Black`, `WhiteElo`, `BlackElo`, `Result`, `Termination`, `TimeControl`, `ECO`, `Opening`), en PGN brut ou annoté Stockfish (`$1`/`$6`/`$2`/`$4`, `{ [%eval ...] }`, variante SAN du meilleur coup).
2. D'analyser l'ensemble de la partie avec Stockfish (ou tout moteur UCI) pour calculer la précision (`%`) et l'ACPL par camp, classer chaque coup (`book`, `great`, `best`, `excellent`, `good`, `inaccuracy`, `mistake`, `blunder`), tracer la courbe d'évaluation interactive, naviguer d'erreur en erreur et afficher les flèches du meilleur coup manqué et de la réfutation.

## 2. Décisions Validées (One-Way Doors)
- **Sauvegarde PGN** : téléchargement `.pgn` via le navigateur (brut ou annoté Stockfish), sans stockage disque serveur additionnel.
- **Préréglage Stockfish par défaut** : **Équilibré** (`depth: 16`, `multipv: 2`, `maxTimePerPlyMs: 900`), avec sélecteur `Rapide` (`depth: 12`, `multipv: 1`, `maxTimePerPlyMs: 450`) / `Équilibré` / `Approfondi` (`depth: 20`, `multipv: 2`, `maxTimePerPlyMs: 1800`).
- **Protocole WebSocket** : ajout additif de `review.start` / `review.stop` et `review.started` / `review.ply` / `review.done` / `review.error` sur `/ws`.

## 3. Découpage & Suivi des Tranches
- [x] **T1** — Domaine pur : classification des coups, précision & export PGN (`shared/src/review.ts`, `shared/src/index.ts`, `web/src/domain/pgnExport.ts`, tests).
  `[Two-Way] · [Static] · [~320 lines / 4 files] · [Seams checked: Yes]`
- [x] **T2** — Service d'analyse Stockfish serveur & protocole WS (`shared/src/protocol.ts`, `server/src/analysis/gameReviewer.ts`, `server/src/ws/wsServer.ts`, `server/tests/gameReviewer.test.ts`).
  `[One-Way] · [Runtime] · [~280 lines / 4 files] · [Seams checked: Yes]`
- [x] **T3** — Export PGN direct dans l'UI existante (`Icon.tsx`, `PgnFenModal.tsx`, `MoveHistoryPanel.tsx`, `PlayerHistoryPanel.tsx`, `App.tsx`).
  `[Two-Way] · [Runtime] · [~220 lines / 5 files] · [Seams checked: Yes]`
- [x] **T4** — Hook `useGameReview`, courbe d'évaluation SVG & panneau Bilan (`useChessApp.ts`, `useGameReview.ts`, `EvalCurveChart.tsx` + CSS, `GameReviewPanel.tsx` + CSS).
  `[Two-Way] · [Runtime] · [~450 lines / 6 files] · [Seams checked: Yes]`
- [x] **T5** — Intégration finale dans `App.tsx`, flèches & `EvalBar` + vérification complète (`App.tsx`, `layout.css`, doc & tests).
  `[Two-Way] · [Runtime] · [~180 lines / 3 files] · [Seams checked: Yes]`

## 4. Journal de Preuves
- **T1** :
  - Fichiers : `shared/src/review.ts`, `shared/src/index.ts`, `web/src/domain/pgnExport.ts`, `web/tests/review.test.ts`, `web/tests/pgnExport.test.ts`.
  - Commandes : `npm run typecheck && npm test --workspace=web` → 0 erreur TS, 14 fichiers / 73 tests web verts.
- **T2** :
  - Fichiers : `shared/src/protocol.ts`, `server/src/analysis/gameReviewer.ts`, `server/src/ws/wsServer.ts`, `server/tests/gameReviewer.test.ts`.
  - Commandes : `npm run typecheck && npm test --workspace=server` → 0 erreur TS, 11 fichiers / 58 tests serveur verts.
- **T3** :
  - Fichiers : `web/src/components/ui/Icon.tsx`, `web/src/components/game/PgnFenModal.tsx`, `web/src/components/game/MoveHistoryPanel.tsx`, `web/src/components/game/PlayerHistoryPanel.tsx`, `web/src/App.tsx`, `web/src/styles/layout.css`.
  - Commandes : `npm run typecheck && npm run build && npm test` → 0 erreur TS, build Vite OK, 58 serveur + 73 web = 131/131 tests verts.
- **T4** :
  - Fichiers : `web/src/state/useChessApp.ts`, `web/src/state/useGameReview.ts`, `web/src/components/game/EvalCurveChart.tsx`, `web/src/components/game/EvalCurveChart.module.css`, `web/src/components/game/GameReviewPanel.tsx`, `web/src/components/game/GameReviewPanel.module.css`.
  - Commandes : `npm run typecheck && npm run build && npm test` → 0 erreur TS, build Vite OK, 58 serveur + 73 web = 131/131 tests verts.
- **T5** :
  - Fichiers : `web/src/App.tsx`, `web/src/styles/layout.css`, `plan/2026-12-07/pgn-export-and-stockfish-review.md`, `HANDOFF.md`.
  - Commandes : `npm run typecheck && npm run build && npm test` → 0 erreur TS, build Vite OK (`dist/assets/index-aBDCOe0b.js`, 174 modules), 11 fichiers / 58 tests serveur + 14 fichiers / 73 tests web = 131/131 tests verts.

## 5. Prochaine Tranche
Aucune (plan terminé).
