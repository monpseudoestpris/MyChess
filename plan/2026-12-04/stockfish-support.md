# Plan — Support Stockfish

Créé le : 2026-12-04 · Statut : TERMINÉ

## Demande & Objectif Vérifiable
Ajouter le support complet de Stockfish (détection de dialecte, parsing WDL, options UCI persistées par moteur, réglage de force Elo/Skill Level en partie, catalogue d'options, et affichage WDL en analyse).
Critères : `npm run typecheck`, `npm test`, `npm run build` verts, avec nouveaux tests serveur couvrant Stockfish.

## Découpage & Suivi
- [x] S1 : Contrat `shared` (`stockfish`, `EngineConfig.options`, `UciInfoLine.wdl`) + `detectDialect`, `uciParser` (WDL), `EngineOrchestrator` (options par défaut du moteur), `apiRouter` (`options` + catalogue Stockfish) + tests serveur.
- [x] S2 : UI `EngineManagerModal` (dialecte Stockfish + éditeur d'options UCI par défaut), `NewGameControls` + `useChessApp` (réglage de force `UCI_Elo` / `Skill Level` pour Stockfish), `AnalysisPanel` (affichage WDL).
- [x] S3 : Vérification finale (`typecheck`, `test`, `build`), `README.md` et `HANDOFF.md`.

## Journal de Preuves
- `npm run typecheck` : OK (shared, server, web).
- `npm test` : 21 tests serveur + 21 tests web OK.
- `npm run build` : OK (`dist/assets/index-BUIsE-Dl.js`).
