# Plan — Seuils de gaffe & Modale explicative de fin de partie

- **Créé le** : 2026-12-07
- **Statut** : TERMINÉ

## 1. Demande & Objectif Vérifiable
1. **Réduire la fréquence de « Es-tu sûr de ton coup ? »** : ne déclencher l'alerte que sur un coup épouvantable (grosse gaffe `>= 350 cp`, mat adverse permis ou mat forcé laissé échapper vers une position non gagnante), sans alerter sur les coups moyens (`inaccuracy`) ou erreurs modérées (`mistake`).
2. **Auditer et corriger les conditions de victoire / fin de partie** :
   - Cause confirmée de la défaite contre Napoléon dans `data/profile.json` (coup 32 `Rh8 Kg7`, 17 coups légaux, pas de mat) : temps écoulé sur la pendule par défaut `5+3` affiché uniquement via un petit toast `"chute du drapeau"`.
   - Bugs réels identifiés à corriger :
     1. La pendule continue de tourner pendant la vérification Stockfish et pendant l'affichage de « Es-tu sûr de ton coup ? », et `endGame` ne ferme pas l'overlay de confirmation.
     2. La configuration d'horloge (`usesClock` / `clockCfg`) n'est pas figée au démarrage de la partie (risque de chute instantanée si la cadence est modifiée en cours de partie).
     3. `undoMove` ne réaligne pas le côté actif de la pendule si un seul demi-coup est annulé.
     4. Le bouton « Abandonner » dans `App.tsx` passe `turn` au lieu du camp humain en partie Humain vs Moteur.
     5. Un camp réduit au roi seul ne doit pas gagner au temps (règle FIDE : nulle par matériel insuffisant).
     6. L'affichage du résultat de partie doit être strictement limité à la vue `game` (manquait `!inMates`).
3. **Afficher une modale explicative en cas de fin de partie** (victoire, défaite ou nulle) nommant le vainqueur, expliquant clairement la raison en français courant (échec et mat, temps écoulé à la pendule, abandon, pat, triple répétition, règle des 50 coups, matériel insuffisant) et proposant les actions (Voir l'échiquier, Sauver PGN, Analyser, Rejouer).

## 2. Décisions Validées (One-Way Doors)
Aucune (modifications purement internes / UI locale réversible).

## 3. Découpage & Suivi des Tranches
- [x] **T1 — Seuils « coup épouvantable » (`moveCheck.ts`, labels UI, tests)**
  `[Two-Way] · [Static] · [~60 lines / 4 files] · [Seams checked: Yes]`
- [x] **T2 — Durcissement des conditions de victoire & horloge (`chessGame.ts`, `useChessApp.ts`, `gameResultSummary.ts`, tests)**
  `[Two-Way] · [Runtime] · [~140 lines / 4 files] · [Seams checked: Yes]`
- [x] **T3 — Modale de fin de partie (`GameResultModal.tsx`, `GameResultModal.module.css`, intégration `App.tsx`, `MoveHistoryPanel.tsx`)**
  `[Two-Way] · [Runtime] · [~220 lines / 4 files] · [Seams checked: Yes]`
- [x] **T4 — Vérification complète (`typecheck`, `test`, `build`, mise à jour `HANDOFF.md`)**
  `[Two-Way] · [Static] · [~20 lines / 2 files] · [Seams checked: N/A]`

## 4. Journal de Preuves
- `npm run typecheck` : 0 erreur (`shared`, `server`, `web`).
- `npm test` : 79 serveur + 87 web = 166/166 verts (incluant `moveCheck.test.ts` mis à jour et 5 nouveaux tests dans `gameResultSummary.test.ts`).
- `npm run build` : bundle production `web` compilé sans erreur (`dist/assets/index-*.js`, `vite build` 1.53s).

## 5. Prochaine Tranche
Aucune (plan terminé).
