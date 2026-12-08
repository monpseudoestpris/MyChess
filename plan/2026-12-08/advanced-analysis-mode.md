# Mode Analyse Avancé (Temps par coup, Variantes complètes, Dangers & Occasions ratées)

Créé le : 2026-12-08 · Statut : TERMINÉ

## Demande & Objectif Vérifiable
Enrichir le mode analyse (**Bilan Stockfish**) pour permettre :
1. De régler le temps de réflexion sur chaque coup (`timePerPlyMs` via `go movetime`, + nombre de lignes `multipv` 1–4, avec estimation de durée totale).
2. De rejouer la partie avec, sur chaque coup :
   - les meilleurs coups candidats du moteur déroulables jusqu'au bout sur le plateau 2D/3D (PV complète de 10+ coups, cliquable et lisible en lecture auto),
   - les dangers sur chaque coup des deux côtés (Blancs & Noirs : menaces moteur/réfutations + pièces en prise/attaquées/mat en 1/échecs),
   - les occasions ratées (mat raté, gain décisif raté, tactique ratée) avec navigation filtrée et aperçu de la variante gagnante.

Critères de succès : `npm run typecheck`, `npm test` (tous tests existants + nouveaux tests unitaires serveur & web) et `npm run build` verts.

## Décisions Validées (One-Way Doors)
- Tous les ajouts sont rétrocompatibles (Two-Way Doors) : champs optionnels sur `review.start` / `review.started` / `ReviewedMove` / `ArrowSpec`.
- Explorateur PV non destructif (`usePvPreview`) projeté sur le plateau principal 2D/3D sans modifier la partie.

## Découpage & Suivi des Tranches
- [x] **T1 — Protocole, temps par coup réglable & enrichissement du rapport (`shared/` + `server/`)**
  `[Two-Way] · [Runtime] · [~280 lines / 4 files] · [Seams checked: Yes]`
- [x] **T2 — Modules purs : Dangers des 2 côtés & Explorateur complet de PV (`web/src/domain/`)**
  `[Two-Way] · [Static] · [~320 lines / 2 files] · [Seams checked: N/A]`
- [x] **T3 — Hooks React & UI du Mode Analyse Enrichi (`web/src/state/` + `web/src/components/game/`)**
  `[Two-Way] · [Runtime] · [~480 lines / 6 files] · [Seams checked: Yes]`
- [x] **T4 — Intégration Plateau 2D/3D (Aperçu PV & Flèches Sémantiques)**
  `[Two-Way] · [Runtime] · [~180 lines / 4 files] · [Seams checked: Yes]`

## Journal de Preuves
- **T1–T4 vérifiées ensemble** :
  - Fichiers modifiés : `shared/src/review.ts`, `shared/src/protocol.ts`, `server/src/analysis/gameReviewer.ts`, `web/src/state/useGameReview.ts`, `web/src/components/game/GameReviewPanel.tsx`, `web/src/components/game/GameReviewPanel.module.css`, `web/src/components/board/boardTypes.ts`, `web/src/components/board2d/BoardArrowsOverlay.tsx`, `web/src/components/board3d/ChessScene3D.ts`, `web/src/App.tsx`.
  - Fichiers créés : `web/src/domain/pvExplorer.ts`, `web/src/domain/tacticalThreats.ts`, `web/src/state/usePvPreview.ts`, `web/src/components/game/PvLinePlayer.tsx`, `web/src/components/game/PvLinePlayer.module.css`, `web/tests/pvExplorer.test.ts`, `web/tests/tacticalThreats.test.ts`.
  - Tests mis à jour : `server/tests/gameReviewer.test.ts`, `web/tests/review.test.ts`.
  - Commandes : `npm run typecheck` (0 erreur), `npm test` (80 serveur + 111 web = 191/191 verts), `npm run build` (vert en 1,73 s).

## Prochaine Tranche
Aucune — plan terminé.
