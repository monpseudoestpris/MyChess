# Plan — Pack B : Boucle Mémorielle SRS & Cartographie des Faiblesses (MyChess)

Créé le : 2026-12-09 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
Deuxième volet de la feuille de route d'apprentissage MyChess (après le **Pack A** et les **8 Personnalités Extrêmes**, avant les **Pack C — Bases Vivantes & Tabiyas** et **Pack D — Calcul Pur & Syzygy**).
Transformer automatiquement ou en 1 clic les erreurs commises par le joueur en exercices de répétition espacée et dresser un profil factuel de ses faiblesses :
1. **Extraction « Gaffe / Erreur → Flashcard SRS »** depuis `Partie → Bilan` (`GameReviewReport`) et `Apprendre → Coach` (`CoachMoveFeedback`), avec déduplication canonique (`FEN + coup joué`) et qualification automatique :
   - *Phase* : `Ouverture` / `Milieu de jeu` / `Finale` ;
   - *Nature de la faute* : **Vigilance en position calme**, **Limite de calcul en chaos tactique**, ou **Défense unique manquée** (*Only-Move Defense*).
2. **Planification SRS locale (`data/srs.json`) & Double entraînement sur l'échiquier 2D/3D (`Apprendre → Révisions`)** :
   - Algorithme adaptatif de répétition espacée (`J+1 → J+3 → J+7 → J+18 → J+45…`, retour à `J+1` sur échec) ;
   - **Double mode par carte** : **1. Corriger mon erreur** (avec mon camp, tolérance sur les coups quasi-équivalents `ΔWin% ≤ 3,5 %`) **→ 2. Punir ma propre gaffe** (échiquier inversé côté adverse juste après ma gaffe pour jouer soi-même la réfutation).
3. **Cartographie factuelle des faiblesses** :
   - Comparatif par phase (*Ouverture / Milieu / Finale* : ACPL, perte `Win%`, taux d'erreurs) ;
   - Taux de conversion des avantages gagnants (`≥ +2,0` / `Win% ≥ 67,5 %`) et taux de sauvetage en position compromise (`≤ −2,0`) ;
   - Répartition des fautes (*Vigilance* vs *Calcul* vs *Défense unique*) et **ouvertures / familles ECO sous-performantes** croisées entre les bilans Stockfish et l'historique `PlayerProfile`.

## 2. Décisions Validées (One-Way Doors)
- Persistance JSON locale additive dans `data/srs.json` (`SrsStore`, plafonné à `1 000` cartes et `300` synthèses de parties analysées) exposée sous `/api/srs/*` avec les mêmes gardes `localOnly` et validation stricte aux frontières que `PuzzleStore` et `ProfileStore`.
- Nouvelles cartes immédiatement révisables à l'import (consolidation à chaud), puis planifiées à `J+1`, `J+3`, `J+7`, `round(interval × easeFactor)`.

## 3. Découpage & Suivi des Tranches
- [x] **T1 — Domaine pur SRS, extraction & cartographie (`shared/src/srs.ts`, `web/src/domain/learn/srsExtractor.ts`) + tests unitaires**
  `[Two-Way] · [Static] · [~380 lignes / 4 fichiers] · [Seams checked: Yes]`
- [x] **T2 — Stockage `SrsStore`, routes `/api/srs/*`, client `apiClient.ts` & tests d'intégration serveur**
  `[Two-Way] · [Runtime] · [~290 lignes / 5 fichiers] · [Seams checked: Yes]`
- [x] **T3 — Hook `useSrsTrainer.ts`, atelier `SrsReviewPanel.tsx` (`Apprendre → Révisions`) & ponts `Bilan` / `Coach`**
  `[Two-Way] · [Runtime] · [~460 lignes / 8 fichiers] · [Seams checked: Yes]`

## 4. Journal de Preuves
- **Fichiers créés / modifiés** :
  - `shared/src/srs.ts`, `shared/src/index.ts`, `web/src/domain/learn/srsExtractor.ts`, `web/tests/srsDomain.test.ts`
  - `server/src/storage/srsStore.ts`, `server/src/routes/srsRoutes.ts`, `server/src/routes/apiRouter.ts`, `web/src/services/apiClient.ts`, `server/tests/srsApi.test.ts`
  - `web/src/state/useSrsTrainer.ts`, `web/src/components/learn/SrsReviewPanel.tsx`, `web/src/components/learn/LearnSubNav.tsx`, `web/src/state/useLearnHub.ts`, `web/src/components/game/GameReviewPanel.tsx`, `web/src/components/learn/CoachModePanel.tsx`, `web/src/App.tsx`
- **Commandes & résultats réels** :
  - `npm run typecheck` : **0 erreur TypeScript** (`@rcg/shared`, `@rcg/server`, `@rcg/web`).
  - `npx vitest run --reporter=basic server/tests/srsApi.test.ts server/tests/api.test.ts` : **16/16 tests serveur verts** (dont 3 nouveaux tests d'intégration `srsApi.test.ts`).
  - `npm test --workspace=@rcg/web -- --reporter=basic` : **39 fichiers / 143 tests web verts (143/143)** (dont 5 nouveaux tests `srsDomain.test.ts`).
  - `npm run build` : **build Vite production vert**.

## 5. Prochaine Tranche
Aucune sur le Pack B (`TERMINÉ`). Prochain volet prêt à planifier : **Pack C — Bases Vivantes : Solitaire Chess Intelligent (tolérance Stockfish), Sparring par Tabiyas & Théorie Humaine `.si5`**.
