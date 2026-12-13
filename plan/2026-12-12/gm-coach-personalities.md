# Plan — Personnalités de Coachs Grands Maîtres (Mode Coach Hybride & Commentateur IA)

Créé le : 2026-12-12 · Statut : TERMINÉ

## 1. En-tête
- **Portée** : Mode Coach hybride (`Apprendre → Coach`) + Commentateur Prof IA (`Partie` libre, `Bilan Stockfish`, `Discussion` contextuelle).
- **Branche / dépôt** : Workspace principal SquareOne (`shared/`, `server/`, `web/`, `specs/`).

## 2. Demande & Objectif Vérifiable
Permettre à l'utilisateur de choisir son Coach parmi les **26 profils Grands Maîtres** existants (`22` Rodent IV + `4` Rodent V, avec **8 icônes vedettes** en accès rapide + option **Coach Classique · Neutre**), en combinant :
1. **Analyse Hybride parallèle (`Stockfish` + `Rodent IV/V`)** : Stockfish reste le juge objectif (`verdict`, `cpLoss`, `winLoss`, `dangers`), tandis que la personnalité UCI Rodent du GM tourne en parallèle (`slot: 'style'`, `500 ms`, `MultiPV 2`, `UCI_LimitStrength = false`, `UseBook/OwnBook = false`) pour proposer « L'œil du Maître » avec variante rejouable via `PvLinePlayer`.
2. **Adversaire stylé à Elo d'entraînement modulable** : en Mode Coach, le GM joue avec sa personnalité `.txt` et ses ouvertures favorites tout en s'adaptant au niveau choisi (`1000..2200` ou `Max`) via `overrideOfficialElo: true` (sans altérer l'Elo fixe des matchs libres ni la Compétition FIDE).
3. **Voix pédagogique unifiée (Hors-ligne + Prof IA Vertex)** : commentaires locaux incarnés dans `coachAnalysis.ts` et prompts Vertex AI personnalisés sur liste blanche stricte (`coachPersonaId`), partagés via `mychess.coachPersona.v1`.

### Deltas de Spécifications (`specs/04-analyse-intuition-et-coach.md`)
- **MODIFIED `§1 Bilan de Partie Stockfish (GameReviewer)`** : ajout de `personality?: string` et `slot?: 'primary' | 'style'` sur `review.start` (double instance `GameReviewer` sur `/ws`) avec forçage `UCI_LimitStrength = false`, `UseBook = false`, `OwnBook = false`.
- **ADDED `§4.1 Personnalités de Coachs Grands Maîtres (Mode Coach Hybride)`** : catalogue `shared/src/coachPersona.ts` (`26` GM + `8` vedettes + `Neutre`), persistance `mychess.coachPersona.v1`, double sonde parallèle et repli transparent vers `Stockfish + Voix GM`.
- **MODIFIED `§5 Prof d'Échecs IA Optionnel`** : validation liste blanche `coachPersonaId` + `gmStyleMove` dans `AiCoachService` / `chessPromptBuilder.ts` et sélecteur compact synchronisé sur les surfaces `Prof IA`.

## 3. Décisions Validées (One-Way Doors)
- **Hybride** : Stockfish juge l'objectivité + personnalité Rodent GM pour « L'œil du Maître » et le jeu en face (`overrideOfficialElo` isolé au Mode Coach).
- **Catalogue** : Les 26 fiches de la collection `grandmaster` + 8 vedettes (`Tal`, `Kasparov`, `Fischer`, `Karpov`, `Petrossian`, `Nimzowitsch`, `Botvinnik`, `Rubinstein`) + `Coach Classique`.
- **Surfaces** : `Apprendre → Coach` + `Prof IA` (`Direct`, `Bilan`, `Discussion`), coupé en Compétition FIDE.

## 4. Découpage & Suivi des Tranches
- [x] **T1 — Domaine Partagé des 26 Coachs GM & Contrats WS / IA** `[One-Way] · [Static] · [~240 lines / 4 files] · [Seams checked: Yes]`
- [x] **T2 — Backend Hybride (`GameReviewer`, `EngineOrchestrator`, `wsServer`) & Prompts Vertex AI** `[Two-Way] · [Runtime] · [~220 lines / 6 files] · [Seams checked: Yes]`
- [x] **T3 — Logique Hybride Frontend, Commentaires GM Hors-Ligne & État Partagé** `[Two-Way] · [Runtime] · [~280 lines / 6 files] · [Seams checked: Yes]`
- [x] **T4 — UI Grand Cercle (`CoachPersonaPicker` & Surfaces Prof IA) + `specs/` & `HANDOFF.md`** `[Two-Way] · [Runtime] · [~290 lines / 8 files] · [Seams checked: Yes]`

## 5. Journal de Preuves
- **T1** : `shared/src/coachPersona.ts`, `shared/src/protocol.ts`, `shared/src/ai.ts`, `shared/src/index.ts`. Vérifié par `npm run typecheck` (`0` erreur).
- **T2** : `server/src/analysis/gameReviewer.ts`, `server/src/match/engineOrchestrator.ts`, `server/src/ws/wsServer.ts`, `server/src/ai/{aiCoachService,chessPromptBuilder}.ts`, `server/tests/{gameReviewer,aiCoachPersona}.test.ts`. Vérifié par `npx vitest run server/tests/gameReviewer.test.ts server/tests/aiCoachPersona.test.ts server/tests/aiRoutes.test.ts` (`11/11`).
- **T3** : `web/src/domain/learn/coachAnalysis.ts`, `web/src/state/{useAiCoach,useCoachMode,useLearnHub}.ts`, `web/tests/{coachAnalysis,aiCoachState}.test.ts`. Vérifié par `npx vitest run web/tests/coachAnalysis.test.ts web/tests/aiCoachState.test.ts web/tests/srsDomain.test.ts` (`11/11`).
- **T4 & Validation globale** : `web/src/components/learn/{CoachPersonaPicker.tsx,CoachPersonaPicker.module.css,CoachModePanel.tsx}`, `web/src/components/ai/{AiLiveCommentaryBar,AiChatDrawer}.tsx`, `web/src/components/game/GameReviewPanel.tsx`, `web/src/App.tsx`, `specs/04-analyse-intuition-et-coach.md`, `HANDOFF.md`.
  - `npm run typecheck` : `0` erreur (`shared`, `server`, `web`).
  - `npm test` : `149/149` serveur (`31` fichiers) et `155/155` web (`43` fichiers) verts.
  - `npm run build` : build production `web/dist` vert (`1.96 s`).

## 6. Prochaine Tranche
Aucune — plan terminé.
