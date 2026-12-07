# Confirmation sur coup moyen (« Es-tu sûr de ton coup ? »)

Créé le : 2026-12-06 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
Ajouter une option désactivée par défaut qui lance Stockfish (ou le moteur conseil configuré) en arrière-plan pour évaluer chaque coup humain avant de le valider :
- Si l'option n'est **pas cochée**, aucun moteur d'arrière-plan n'est démarré (et s'il tournait uniquement pour cette option, il est arrêté proprement via `engine.stop`).
- Si l'option est **cochée** (hors mode Compétition), tout coup humain jugé moyen/imprécis/gaffe (perte ≥ 80 cp, perte d'un mat forcé, ou entrée dans un mat adverse) ouvre une confirmation « Es-tu sûr de ton coup ? » permettant soit d'**Annuler et rejouer**, soit de **Jouer quand même**.
- Les bons coups (meilleur coup ou perte < 80 cp) sont joués automatiquement sans bloquer le joueur.

## 2. Décisions Validées (One-Way Doors)
Aucune (Two-Way Doors uniquement : réutilisation du rôle moteur `advisor` existant dans `shared/src/uci.ts` et `engineOrchestrator.ts`, persistance `localStorage` côté client).

## 3. Découpage & Suivi des Tranches
- [x] **T1 — Logique pure d'évaluation d'un coup & tests unitaires**
  `[Two-Way] · [Static] · [~110 lines / 2 files] · [Seams checked: N/A]`
  Créer `web/src/domain/moveCheck.ts` (calcul de la perte en centipions du point de vue du joueur, gestion des mats, classification `inaccuracy` / `mistake` / `blunder`, persistance de la préférence) et `web/tests/moveCheck.test.ts`.
- [x] **T2 — Orchestration moteur opt-in, overlay de confirmation et réglages UI**
  `[Two-Way] · [Runtime] · [~220 lines / 5 files] · [Seams checked: Yes]`
  Brancher la vérification opt-in dans `useChessApp.ts` (zéro moteur quand décoché, arrêt propre à la désactivation, pré-éval + éval du coup candidat, timeout de sécurité), créer `MoveConfirmOverlay.tsx` + `.module.css`, exposer la case à cocher dans `AdvisorPanel.tsx` et `SettingsModal.tsx`, et raccorder dans `App.tsx`.

## 4. Journal de Preuves
- **T1** : `web/src/domain/moveCheck.ts`, `web/tests/moveCheck.test.ts` — `npm run typecheck --workspace web` + `vitest run tests/moveCheck.test.ts` (5/5).
- **T2** : `web/src/state/useChessApp.ts`, `web/src/components/game/MoveConfirmOverlay.tsx`, `web/src/components/game/MoveConfirmOverlay.module.css`, `web/src/components/game/AdvisorPanel.tsx`, `web/src/components/settings/SettingsModal.tsx`, `web/src/App.tsx` — `npm run typecheck`, `npm test` (51 serveur + 60 web), `npm run build` verts.

## 5. Prochaine Tranche
Aucune (plan terminé).
