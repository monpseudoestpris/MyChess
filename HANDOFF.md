# HANDOFF

## 1. Aperçu du Projet
GUI d'échecs locale (Node/React/Three.js) pour moteurs UCI (Stockfish, Rodent IV/V, générique) : éditeur de personnalités par dialecte, options UCI, 2D/3D (11 échiquiers, 11 jeux de couleurs PBR et 7 modèles 3D de pièces), mode Aléatoire, mode Compétition Elo et mode Conseil. Voir README.md.

## 2. Santé de Référence
`npm run typecheck`, `npm test` (27 serveur + 24 web) et `npm run build` verts.

## 3. Plan Actif
Aucun (derniers terminés : `plan/2026-12-04/threejs-repos-integration.md`, `plan/2026-12-04/board-and-piece-styles.md`, `plan/2026-12-04/port-competition-advisor.md`).

## 4. Travaux Ponctuels Récents
- Intégration 3D de 3 dépôts GitHub (`ibra-kdbra/Chessboard-three.js`, `CIS-Ajay/chess_threeJs`, `AmethystineAlpaca/morph-chess`) : 6 nouveaux modèles 3D de pièces avec jeux de couleurs distincts (11 palettes PBR + teintes gemmes dynamiques), textures PBR 512×512 (`map`/`bumpMap`/`roughnessMap`), ombres portées contrastées + ombres de contact + `ShadowMaterial` sur `Dusk Mirror`, plateaux `Dusk Mirror` & `Midnight Silver` et `THIRD_PARTY_LICENSES.md`.
- Ajout de 6 thèmes d'échiquiers et d'un registre de 7 styles de pièces (`PieceStyleDefinition`) en 2D & 3D, avec persistance `localStorage` sûre.
- Portage complet du mode **Compétition** (`data/profile.json`, Elo FIDE, matchmaking) et du mode **Conseil** (`AdvisorPanel`, détection auto Stockfish).

## 5. Risques & Blocages Connus
- Aucun binaire Stockfish ni Rodent IV/V présent sur la machine de dev : validation faite via tests automatisés (faux moteur UCI).
- Les shaders gemmes (`Morph Ruby`, `Morph Night Oath`) et les plateaux `Dusk Mirror` / `Midnight Silver` nécessitent WebGL2 avec `HalfFloatType` dans le navigateur (validation visuelle à effectuer dans le navigateur local).
- Annuler un coup ne restaure pas la pendule (hors mode Compétition où l'annulation est désactivée).

## 6. Prochaine Action Immédiate
Lancer `./launch.sh --open`, passer en vue **3D** et tester visuellement les 6 nouveaux modèles 3D de pièces ainsi que les plateaux `Dusk Mirror` et `Midnight Silver`.
