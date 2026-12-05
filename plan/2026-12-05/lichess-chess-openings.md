# Intégration de `lichess-org/chess-openings` (ECO)

Créé le : 2026-12-05 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
- **Demande** : Ajouter proprement `https://github.com/lichess-org/chess-openings` au projet.
- **Critères de succès** :
  1. Sources officielles (`a.tsv`..`e.tsv`, licence CC0 1.0) vendored dans `vendor/chess-openings/` et documentées dans `THIRD_PARTY_LICENSES.md`.
  2. Script reproductible `tools/build-openings.mjs` (`npm run openings:build`) compilant les TSV en index statique `web/public/openings/eco.json` (3 865 ouvertures, 0 ignorée) sans alourdir le bundle JS.
  3. Module domaine `web/src/domain/openings.ts` avec détection d'ouverture O(1) tolérant les transpositions (`detectOpening`) et recherche (`searchOpenings`), couvert par `web/tests/openings.test.ts`.
  4. Intégration UI : affichage en direct du code ECO et du nom de l'ouverture dans `MoveHistoryPanel`, onglet de recherche/chargement « Ouvertures » + en-têtes `ECO`/`Opening` à l'export PGN dans `PgnFenModal`.
  5. `npm run typecheck`, `npm test` et `npm run build` verts.

## 2. Décisions Validées (One-Way Doors)
- Licence CC0 1.0 (domaine public) : vendoring direct des TSV sources + précompilation en `web/public/openings/eco.json` chargé paresseusement par `fetch`.
- Clé d'indexation : les 4 premiers champs de la FEN produite par `chess.js` (placement, trait, roques, en passant), assurant une parité exacte avec `GameState` et la gestion native des transpositions.

## 3. Découpage & Suivi des Tranches
- [x] **T1 — Vendoring TSV, script de build `tools/build-openings.mjs` et génération `web/public/openings/eco.json`**
  `[Two-Way] · [Static] · [~90 lines / 4 files] · [Seams checked: N/A]`
- [x] **T2 — Domaine `web/src/domain/openings.ts`, hook `useOpenings.ts` et tests `web/tests/openings.test.ts`**
  `[Two-Way] · [Runtime] · [~160 lines / 3 files] · [Seams checked: Yes]`
- [x] **T3 — Intégration UI (`MoveHistoryPanel`, `PgnFenModal`, `App`) et `THIRD_PARTY_LICENSES.md`**
  `[Two-Way] · [Runtime] · [~130 lines / 5 files] · [Seams checked: Yes]`

## 4. Journal de Preuves
- `npm run openings:build` : `web/public/openings/eco.json` généré (3 865 ouvertures, 653,5 Ko, 0 ignorée).
- `npm run typecheck && npm test && npm run build` :
  - `typecheck` vert (3 workspaces)
  - `server` : 35/35 passés (5 fichiers)
  - `web` : 33/33 passés (5 fichiers, dont 4 tests `openings.test.ts`)
  - `vite build` vert en 1,24 s.

## 5. Prochaine Tranche
Aucune — plan terminé.
