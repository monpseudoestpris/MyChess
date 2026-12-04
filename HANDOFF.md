# HANDOFF

## 1. Aperçu du Projet
GUI d'échecs locale (Node/React/Three.js) pour moteurs UCI (Stockfish, Rodent IV/V, générique) : éditeur de personnalités par dialecte, options UCI, 2D/3D (9 échiquiers & 7 styles de pièces), mode Aléatoire, mode Compétition Elo et mode Conseil. Voir README.md.

## 2. Santé de Référence
`npm run typecheck`, `npm test` (27 serveur + 23 web) et `npm run build` verts.

## 3. Plan Actif
Aucun (derniers terminés : `plan/2026-12-04/board-and-piece-styles.md`, `plan/2026-12-04/port-competition-advisor.md`).

## 4. Travaux Ponctuels Récents
- Ajout de 6 nouveaux thèmes d'échiquiers (9 au total) et d'un registre de 7 styles de pièces (`PieceStyleDefinition`) en 2D & 3D, avec sélecteur « Pièces » et persistance `localStorage` sûre.
- Portage complet du mode **Compétition** (`data/profile.json`, Elo FIDE, matchmaking) et du mode **Conseil** (`AdvisorPanel`, détection auto Stockfish) dans `/home/chabert/Projets/mychess`, et suppression de `scratch/rodent-chess-gui`.
- Support Stockfish (`stockfish`, options persistées, force `UCI_Elo`/`Skill Level`, WDL), personnalités isolées par dialecte et `FilePickerModal` préservés.

## 5. Risques & Blocages Connus
- Aucun binaire Stockfish ni Rodent IV/V présent sur la machine de dev : validation faite via tests automatisés (faux moteur UCI).
- Si le serveur backend tourne déjà sur le port 3101, redémarrer `mychess` (`./launch.sh` ou `npm run dev`) pour charger les nouvelles routes `/api/profile`, `/api/competition/*` et `/api/engines/detect-stockfish`.
- Annuler un coup ne restaure pas la pendule (hors mode Compétition où l'annulation est désactivée).

## 6. Prochaine Action Immédiate
Tester les nouveaux styles de plateaux et de pièces (2D & 3D) ainsi que le mode Compétition dans le navigateur.
