# Licences tierces (Modèles 3D et données d'échecs)

Ce projet intègre des modèles 3D, géométries, shaders et jeux de données issus des dépôts open-source suivants :

## 1. `ibra-kdbra/Chessboard-three.js` (Licence MIT)
- **Source** : https://github.com/ibra-kdbra/Chessboard-three.js
- **Contenu intégré** : Jeux de pièces 3D `classic`, `iconic` et `minions` (`web/public/models/ibra/`).
- **Licence** : MIT.

## 2. `CIS-Ajay/chess_threeJs` (Modèles Sketchfab CC BY 4.0)
- **Source** : https://github.com/CIS-Ajay/chess_threeJs
- **Contenu intégré** : Modèles GLTF/GLB (`web/public/models/cis-ajay/`) :
  - *Chess King* par Feld1 (Sketchfab)
  - *chess queen* par mastergames2435 (Sketchfab)
  - *Black Rook* par Mohammed.Adnan (Sketchfab)
  - *Classic Chess Bishop 3D Model* par LukeModels75 (Sketchfab)
  - *Knight* & *Pawn* (`.glb`) issus du dépôt `CIS-Ajay/chess_threeJs`.

## 3. `AmethystineAlpaca/morph-chess` (Licence MIT)
- **Source** : https://github.com/AmethystineAlpaca/morph-chess
- **Contenu intégré** :
  - Jeux de pièces procédurales gemmes `Ruby` et `Night Oath` (`web/src/vendor/morph-chess/pieces/`).
  - Plateaux 3D sculpturaux `Dusk Mirror` et `Midnight Silver` (`web/src/vendor/morph-chess/boards/`).
- **Licence** : MIT © 2026 AmethystineAlpaca.

## 4. `lichess-org/chess-openings` (Licence CC0 1.0 Universal — Domaine public)
- **Source** : https://github.com/lichess-org/chess-openings
- **Contenu intégré** : Base d'ouvertures ECO (`vendor/chess-openings/{a,b,c,d,e}.tsv`), compilée en index statique `web/public/openings/eco.json` via `npm run openings:build`.
- **Licence** : CC0 1.0 Universal (Public Domain Dedication).
