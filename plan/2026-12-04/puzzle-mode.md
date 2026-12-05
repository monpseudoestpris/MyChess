# Mode Positions à Résoudre (Puzzles Lichess `.csv.zst`)

Créé le : 2026-12-04 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
Ajouter un mode **Problèmes** (positions tactiques à résoudre) capable de charger un fichier local `lichess_db_puzzle.csv.zst` (ou `.csv`), d'en extraire des puzzles par Elo et par thème sans saturer la mémoire, de jouer les coups sur le plateau 2D/3D existant avec validation, indices, solution et suivi de l'Elo tactique.

Critères de succès :
- Chargement streaming sécurisé d'un fichier `.csv.zst` via `zstd -dc` (sans shell, avec validation de chemin et bornes mémoire/temps).
- API REST locale (`/api/puzzles/*`) couverte par tests d'intégration avec un vrai fichier `.csv.zst`.
- Logique de session puzzle (coup d'amorce adverse, réponses automatiques, acceptation des mats alternatifs, indices, solution) couverte par tests unitaires.
- Nouvel onglet **Problèmes** dans la barre latérale réutilisant le plateau 2D/3D existant.
- `npm run typecheck`, `npm test` et `npm run build` verts.

## 2. Décisions Validées (One-Way Doors)
- Aucune nouvelle dépendance npm : décompression streaming via `/usr/bin/zstd` (`spawn('zstd', ['-dc', '--', filePath], { shell: false })`) avec repli lecture directe pour `.csv`.
- Persistance du chemin du fichier et de la progression tactique dans `data/puzzles.json`.
- Pool mémoire stratifié par tranche d'Elo (~25 000 puzzles max) + scan streaming ciblé avec arrêt anticipé si un filtre rare n'a pas assez de candidats.

## 3. Découpage & Suivi des Tranches
- [x] **T1** — Contrats partagés (`shared/src/puzzles.ts`), moteur `PuzzleDatabase` (streaming `.csv.zst`/`.csv`, pool stratifié + scan ciblé), `PuzzleStore` (`data/puzzles.json`) et tests unitaires (`server/tests/puzzles.test.ts`).
  `[Two-Way] · [Runtime] · [~380 lines / 5 files] · [Seams checked: N/A]`
- [x] **T2** — Routes REST `/api/puzzles/*` dans `server/src/routes/apiRouter.ts`, câblage dans `server/src/index.ts` et tests d'intégration dans `server/tests/api.test.ts`.
  `[Two-Way] · [Runtime] · [~140 lines / 3 files] · [Seams checked: Yes]`
- [x] **T3** — Domaine pur `web/src/domain/puzzleSession.ts`, tests unitaires `web/tests/puzzleSession.test.ts` et méthodes client dans `web/src/services/apiClient.ts`.
  `[Two-Way] · [Static] · [~220 lines / 3 files] · [Seams checked: N/A]`
- [x] **T4** — Hook `web/src/state/usePuzzleMode.ts`, composant `web/src/components/puzzles/PuzzlePanel.tsx`, icône `puzzle`, intégration dans `web/src/App.tsx` et styles dans `web/src/styles/layout.css`, puis vérification complète.
  `[Two-Way] · [Runtime] · [~360 lines / 5 files] · [Seams checked: Yes]`

## 4. Journal de Preuves
- **T1** : `shared/src/puzzles.ts`, `shared/src/index.ts`, `server/src/puzzles/puzzleDatabase.ts`, `server/src/storage/puzzleStore.ts`, `server/tests/puzzles.test.ts` → `npm run typecheck && npm test --workspace=server` (33 tests passés dont 6 puzzles avec un vrai `.csv.zst`).
- **T2** : `server/src/routes/apiRouter.ts`, `server/src/index.ts`, `server/tests/api.test.ts` → `npm run typecheck && npm test --workspace=server` (34 tests passés dont intégration `/api/puzzles/load`, `/next`, `/result`).
- **T3** : `web/src/domain/puzzleSession.ts`, `web/tests/puzzleSession.test.ts`, `web/src/services/apiClient.ts` → `npm run typecheck && npm test --workspace=web` (28 tests passés dont 4 `puzzleSession`).
- **T4** : `web/src/state/usePuzzleMode.ts`, `web/src/components/puzzles/PuzzlePanel.tsx`, `web/src/components/ui/Icon.tsx`, `web/src/App.tsx`, `web/src/styles/layout.css` → `npm run typecheck && npm test && npm run build` (0 erreur TS, 34 tests serveur + 28 tests web verts, build Vite OK en 1.27s).

## 5. Prochaine Tranche
Aucune — plan terminé.
