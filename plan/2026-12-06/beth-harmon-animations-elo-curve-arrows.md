# Plan — Beth Harmon (12 ans & Max), Animations, Courbe Elo & Flèches en Relief

Statut : TERMINÉ
Date : 2026-12-06

## Objectifs
1. Ajouter **Beth Harmon (12 ans)** sur Rodent IV (1480 Elo fixe, ligue `club`) et **Beth Harmon (Niveau Max)** sur Rodent V (3000 Elo max, `unboundedStrength: true` avec `UCI_LimitStrength = false`, ligue `elite`), avec génération des fichiers `.txt` UCI, portraits `.webp` 480×600 et tests serveur.
2. Animer le déplacement fluide des pièces en 2D (SVG `requestAnimationFrame` sur refs sans re-render React, y compris roques et navigation PGN/`.si4`/`.si5`) et en 3D (`ChessScene3D`), et donner un véritable relief aux flèches sur l'échiquier (ombre portée, dégradé biseauté, base sculptée en 2D ; géométrie cylindre/cône/disque en 3D).
3. Enregistrer l'historique complet des parties Humain vs Moteur/Personnalité (modes Partie, Mystère, Compétition) jusqu'à 200 parties avec classement Elo fictif calculé, courbe Elo SVG interactive, filtres, statistiques et relecture PGN directe.

## Tranches d'exécution
- [x] **T8 — Beth Harmon (12 ans & Niveau Max)** : métadonnées `shared/src/personality.ts`, entrées `r4-31` & `r5-31`, `unboundedStrength` dans `officialRegistry.ts` & `engineOrchestrator.ts`, `.txt`, badges `3000 MAX`, 2 portraits `.webp`, tests `rodentCatalog.test.ts` & `api.test.ts`.
- [x] **T9 — Animations de déplacement 2D/3D & Flèches en relief** : helper pur `pieceAnimation.ts` + tests unitaires, `ChessBoard2D.tsx`, `BoardArrowsOverlay.tsx`, `ChessScene3D.ts`.
- [x] **T10 — Historique complet, Elo fictif & Courbe SVG** : extension `CompetitionMatchRecord`, `ProfileStore` (`MAX_HISTORY = 200`), route `/api/competition/result`, `EloCurveChart.tsx`, `PlayerHistoryPanel.tsx`, intégration `App.tsx` (4e onglet `Elo & Parties`) & `CompetitionPanel.tsx`, tests serveur.
- [x] **T11 — Vérification globale & Clôture** : `npm run typecheck`, `npm test`, `npm run build`, QA visuelle navigateur sur serveur local isolé, mise à jour `README.md`, `HANDOFF.md` et clôture du plan.
