# 07 — Plateau 2D/3D, Thèmes, Interactions & Préférences UI

> Périmètre : `shared/src/themes.ts`, `web/src/themes/`, `web/src/components/board/`, `web/src/App.tsx`.

## 1. Registres Visuels & Extensibilité

- **Thèmes de plateau (`boardThemes.ts`, `shared/src/themes.ts`)** : **15 thèmes** enregistrés via `registerBoardTheme()`, disponibles en 2D et en 3D (défaut `walnut-maple`), dont **6 plateaux 3D sculpturaux dédiés** (`customBoard3d`) :
  `dusk-mirror`, `midnight-silver`, `acropolis-roman` (dalle marbre `y = -0.045`, lit doré `y = -0.025` sous dalles `y = 0` anti Z-fighting), `medieval-fortress`, `middle-earth-mordor` (Barad-dûr + Montagne du Destin + Minas Tirith), `study-desk`.
- **Modèles de pièces 2D (`pieceModels2d.ts`)** : **10 jeux vectoriels SVG** (`staunton-classic` par défaut, 3 jeux luxe `imperial-regence` / `grand-cercle-luxe` / `venetian-baroque`, 6 jeux stylisés dont `pixel-retro` en `crispEdges`).
- **Modèles de pièces 3D (`pieceModelRegistry.ts`)** : **14 modèles 3D** implémentant `PieceSetProvider` :
  - `8` procéduraux sculptés (dont `2` jeux asymétriques à 12 pièces distinctes : `procedural-lotr` et `procedural-gothic-undead`),
  - `3` maillés JSON (`ibra-*`),
  - `1` GLTF (`cis-ajay-gltf`),
  - `2` gemmes shaders (`morph-ruby`, `morph-night-oath`).
  - La sélection d'un modèle 3D applique automatiquement son `defaultPieceStyleId` (`App.tsx`).
- **Styles / matériaux de pièces (`pieceStyles.ts`)** : **18 styles** partagés entre 2D (dégradés 3 stops, contours, ombres) et 3D (PBR `wood`/`marble`/`slate`/`metal`/`plain`, défaut `classic-ivory`).
- **Caméra 3D (`ChessScene3D.ts`)** : 4 presets (`white`, `black`, `iso`, `top`), parité 2D/3D sur `squareHighlights` (teintes + badges) et flèches volumétriques en relief.

## 2. Interactions Plateau, Animations & Flèches

- **Glisser-déposer (`boardDrag.ts`, `ChessBoard2D.tsx`, `ChessScene3D.ts`)** :
  - Seuil de déclenchement `DRAG_THRESHOLD_PX = 4 px` mesuré depuis le point d'origine ; souris restreinte au bouton principal (`button === 0`). En dessous du seuil, le geste est traité comme sélection par clic.
  - En 2D : suivi SVG direct sans re-render React par pixel, pièce agrandie (`scale(1.12)` + ombre `pg-shadow-drag`), fantôme discret sur la case d'origine, retour fluide (`140 ms`) si dépose illégale.
  - En 3D : raycast direct sur les meshes de pièces, soulèvement avec ombre de contact au sol, anneau doré sur la case survolée, dépose directe sans double animation.
  - Nettoyage garanti sur `pointercancel`.
- **Animations FEN-to-FEN (`pieceAnimation.ts`)** : calcule jusqu'à `2` translations par transition (coup simple, roque, promotion/dé-promotion, relecture arrière). Désactivées automatiquement si `> 6` cases changent (chargement de position ou nouvelle partie). Prévisualisation optimiste `pendingMove` pendant « Es-tu sûr de ton coup ? ».
- **Flèches sémantiques (`boardTypes.ts`, `BoardArrowsOverlay.tsx`)** :
  - 4 tons sémantiques prioritaires sur la palette de rangs : `best` (`#22c55e`), `alt` (`#38bdf8`), `missed` (`#f59e0b`), `danger` (`#ef4444`).
  - Interrupteur global **Flèches ON/OFF** en partie (`mychess.gameArrows.v1`, **OFF par défaut**), synchronisé entre la barre d'outils du plateau et `Paramètres` ; lorsqu'il est sur OFF, coupe les flèches ECO, analyse, conseil et bilan.
- **Sons WebAudio (`moveSound.ts`, `ChessBoardContainer.tsx`)** : synthétise `check`, `capture`, `move` ; état muet persisté dans `rcg.sound.muted`.

## 3. Navigation, Raccourcis Clavier & Clés `localStorage`

- **7 vues principales (`App.tsx`)** : `game` (5 sous-onglets : `match`, `moves`, `review`, `advisor`, `history`), `studio` (plein écran sans plateau), `competition`, `learn` (11 sous-onglets), `viewer`, `mates`, `puzzles` + 3 modales (`Moteurs`, `Paramètres`, `PGN / FEN`) et tiroir `UciConsoleDrawer`.
- **Raccourcis clavier** (ignorés dans `input`, `textarea`, `select`) :
  - `F` : retourner le plateau (toutes vues sauf `studio`).
  - `←` / `→` : naviguer dans les coups (`game`, `puzzles`, `learn/openings`, `learn/endgames`, `viewer` mode `browse`, et `pvPreview` actif en `game` / `learn/coach`).
  - `Début` / `Fin` : premier / dernier coup en `viewer` (`browse`) et dans `pvPreview`.
  - `Échap` : fermer `pvPreview`.
  - `Alt` maintenu : Scan visuel tactique (`useIntuitionAssist`).
- **20 clés `localStorage`** :
  - Apparence & plateau : `mychess.boardTheme`, `mychess.pieceStyle`, `mychess.pieceModel2d`, `mychess.pieceModel3d`, `mychess.gameArrows.v1`, `rcg.sound.muted`.
  - Partie & analyse : `mychess.moveCheck.v1`, `mychess.openingPrefs.v1`, `mychess.reviewPrefs.v1`, `mychess.intuitionPrefs.v1`, `mychess.personality.showHelp`.
  - Progression : `mychess.openingProgress.v1`, `mychess.endgameProgress.v1`, `mychess.mateMovesBefore.v1`, `mychess.blindCalcStats.v1`, `mychess.learn.matingDone.v1`, `mychess.learn.judgeStats.v1`, `mychess.learn.articlesDone.v1`, `mychess.learn.centerSolved.v1`, `mychess.learn.tacticsStrategyDone.v1`.

## 4. Critères d'Acceptation Vérifiables

- Un glisser-déposer annulé (case illégale ou `pointercancel`) remet toujours la pièce sur sa case d'origine sans bloquer les interactions suivantes.
- Lorsque l'interrupteur Flèches est sur OFF (`mychess.gameArrows.v1 = false`, état par défaut), aucune flèche ECO, d'analyse, de conseil ou de bilan n'est affichée sur le plateau.
- Tous les thèmes de plateau et styles de pièces enregistrés fonctionnent en 2D comme en 3D sans exception à l'initialisation.
- Les raccourcis clavier sont inactifs tant que le focus se trouve dans un champ de saisie (`input`, `textarea`, `select`).
