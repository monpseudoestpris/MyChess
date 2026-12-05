# HANDOFF

## 1. Aperçu du Projet
GUI d'échecs locale (Node/React/Three.js) pour moteurs UCI (Stockfish, Rodent IV/V, générique) : éditeur de personnalités par dialecte, options UCI, 2D/3D (11 échiquiers, 11 jeux de couleurs PBR, 7 modèles 2D et 7 modèles 3D de pièces), base ECO `lichess-org/chess-openings`, **Paramètres** globaux (opening books `.bin` + guidage), module **Ouvertures**, module **Finales** (générateur aléatoire contraint, conseils moteur, fiches méthode et détection de gaffe), modes Aléatoire, Compétition, Conseil et Problèmes. Voir README.md.

## 2. Santé de Référence
`npm run typecheck`, `npm test` (35 serveur + 48 web) et `npm run build` verts.

## 3. Plan Actif
`plan/2026-12-06/game-viewer.md` — Viewer de parties `.si5`, `.si4` et `.pgn` + tirage au hasard et modes « Deviner les coups » / « Un coup au hasard » (T1 à T8 à faire).
Derniers terminés : `plan/2026-12-06/endgame-trainer.md`, `plan/2026-12-05/piece-models-2d.md`.

## 4. Travaux Ponctuels Récents
- Ajout du mode **Finales** (`EndgameTrainerPanel`, `useEndgameTrainer`, `endgameCatalog`, `endgameGenerator`, `endgameSession`) : 14 finales réparties en Mats élémentaires (2T, D, T, 2F, F+C vs R), Finales de pions et Finales techniques classiques + compositeur libre de matériel, génération aléatoire contrainte avec pré-vérification UCI, rôle Attaque/Défense, adversaire UCI à force réglable, 3 modes de conseils (Sans aide / À la demande / Guidé), fiches méthode pliables, alerte de gaffe avec annulation, bouton « Objectif atteint » et progression persistée par catégorie.
- Ajout de 6 nouveaux modèles vectoriels de pièces 2D (7 au total), compatibles avec les 11 palettes de couleurs.
- Unification des opening books `.bin` et du guidage dans la modale globale **Paramètres** (`SettingsModal`).

## 5. Risques & Blocages Connus
- Le chargement d'un fichier `.csv.zst` repose sur l'utilitaire système `zstd` (`/usr/bin/zstd`, présent sur cette machine).
- Aucun binaire Stockfish ni Rodent IV/V présent sur la machine de dev : validation faite via tests automatisés (faux moteur UCI).
- Les shaders gemmes (`Morph Ruby`, `Morph Night Oath`) et les plateaux `Dusk Mirror` / `Midnight Silver` nécessitent WebGL2 avec `HalfFloatType` dans le navigateur.

## 6. Prochaine Action Immédiate
Lancer `./launch.sh --open` et ouvrir l'onglet **Finales** dans la barre latérale pour tester les différents types de finales (avec ou sans conseils moteur).
