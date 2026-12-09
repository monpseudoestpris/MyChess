# Plan — Pack A : Aide & Intuition Sans Spoiler (MyChess)

Créé le : 2026-12-09 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
Premier volet de la feuille de route d'apprentissage MyChess (suivi des **Pack B — SRS & Faiblesses**, **Pack C — Bases Vivantes & Tabiyas**, **Pack D — Calcul Pur & Syzygy 3–5 pièces**).
Mettre en place en **Partie libre** et en **Mode Coach** (avec verrouillage strict en **Compétition FIDE**) quatre outils d'entraînement en direct sans spoiler l'évaluation :
1. **Indices en cascade (3 paliers)** :
   - *Palier 1 — Radar de menace* (inversion légale du trait dans le FEN + sonde rapide → flèche rouge de la menace adverse) ;
   - *Palier 2 — Pièce à mobiliser* (surlignage 2D & 3D de la seule case de départ en Or Champagne) ;
   - *Palier 3 — Coup & suite* (flèche verte, coup SAN et lecteur pas-à-pas `PvLinePlayer`).
2. **Voyant « Position critique » & Jauge de Tranchant (`WDL`)** : signale les moments où un seul coup préserve le résultat (`Win%(PV1) - Win%(PV2) ≥ 18 %`) et qualifie la tension réelle de la position (*Calme*, *Tendue*, *Tranchante*) via `UCI_ShowWDL` + `MultiPV` sans révéler qui gagne.
3. **Mode « Chasse aux erreurs naturelles »** : témoin optionnel **« Opportunité tactique »** lorsque l'adversaire (Maia, Rodent ou Coach) commet une vraie imprécision/erreur faisant progresser le `Win%` du joueur d'au moins `15 %`.
4. **Calque géométrique « Scan visuel » (`Alt` maintenu ou bouton barre d'outils)** : calcul pur `chess.js` sans moteur surlignant en 2D et 3D les pièces non défendues (*loose pieces*), en prise directe et sous-défendues.

## 2. Décisions Validées (One-Way Doors)
- Aucune One-Way Door irréversible : champs `wdl?: [number, number, number]` strictement additifs sur `PlyLineEval` et `PlyEval` (`@rcg/shared`), sonde exécutée sur un `WsClient` dédié (`review.start` court `MultiPV=2` + `UCI_ShowWDL=true`) pour ne jamais perturber ni `EngineOrchestrator` ni `useGameReview`.
- Verrouillage complet de toutes les aides du Pack A lorsque `activeCompetition` est actif.
- Option **« Masquer la barre d'évaluation »** persistée en `localStorage` (avec repli sûr) pour jouer en immersion totale sans spoiler.

## 3. Découpage & Suivi des Tranches
- [x] **T1 — Propagation `WDL` serveur (`gameReviewer.ts`) & domaine pur `intuitionAssist.ts` + tests unitaires**
  `[Two-Way] · [Static] · [~350 lignes / 6 fichiers] · [Seams checked: Yes]`
- [x] **T2 — Parité `squareHighlights` 3D (`ChessScene3D.ts`) & hook isolé `useIntuitionAssist.ts`**
  `[Two-Way] · [Runtime] · [~290 lignes / 3 fichiers] · [Seams checked: Yes]`
- [x] **T3 — UI Grand Cercle (`IntuitionStrip.tsx`, `AdvisorPanel.tsx`, `CoachModePanel.tsx`, `ChessBoardContainer.tsx`, `App.tsx`)**
  `[Two-Way] · [Runtime] · [~360 lignes / 7 fichiers] · [Seams checked: Yes]`

## 4. Journal de Preuves
- **Fichiers créés / modifiés** :
  - `shared/src/review.ts`, `server/src/analysis/gameReviewer.ts`, `server/tests/fakeUciEngine.mjs`, `server/tests/gameReviewer.test.ts`
  - `web/src/domain/intuitionAssist.ts`, `web/tests/intuitionAssist.test.ts`
  - `web/src/components/board3d/ChessScene3D.ts`, `web/src/components/board3d/ChessBoard3D.tsx`, `web/src/state/useIntuitionAssist.ts`
  - `web/src/components/game/IntuitionStrip.tsx`, `web/src/components/game/IntuitionStrip.module.css`, `web/src/components/game/AdvisorPanel.tsx`, `web/src/components/learn/CoachModePanel.tsx`, `web/src/components/board/ChessBoardContainer.tsx`, `web/src/App.tsx`
- **Commandes & résultats réels** :
  - `npm run typecheck` : **0 erreur TypeScript** (`@rcg/shared`, `@rcg/server`, `@rcg/web`).
  - `npx vitest run --reporter=basic server/tests/gameReviewer.test.ts server/tests/uciProcess.test.ts web/tests/intuitionAssist.test.ts` : **21/21 tests verts** (dont 9 nouveaux tests `intuitionAssist.test.ts`).
  - `npm test --workspace=@rcg/web -- --reporter=basic` : **38 fichiers / 138 tests verts (138/138)**.
  - `npm test --workspace=@rcg/server -- --reporter=basic` : **108/110 verts** (les 2 écarts préexistants dans `lc0Probe.test.ts` et `maiaPersonalities.test.ts` proviennent de l'installation réelle récente des 9 poids Maia + T1/T3 dans `~/.local/share/lc0/` sur la machine hôte, hors périmètre du diff).
  - `npm run build` : **build Vite production vert en 1,80 s**.

## 5. Prochaine Tranche
Aucune sur le Pack A (`TERMINÉ`). Prochain volet prêt à planifier : **Pack B — Boucle Mémorielle : Mes Gaffes → Flashcards SRS & Cartographie des Faiblesses**.
