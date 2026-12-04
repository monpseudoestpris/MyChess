# Plan — GUI d'échecs Rodent 4/5 (2D/3D)

Créé le : 2026-12-04 · Statut : EN COURS

## Demande & Objectif Vérifiable
GUI web locale (Node + React + Three.js) pour brancher Rodent IV/V (UCI), éditer leurs personnalités, jouer en 2D/3D avec plateaux extensibles.
Critères : `npm run typecheck`, `npm test`, `npm run build` verts ; partie jouable contre un moteur UCI.

## Décisions Validées (One-Way Doors)
- Projet dans `scratch/rodent-chess-gui`, monorepo npm workspaces (shared/server/web), Node 18.
- Three.js direct (pas de r3f), registre de thèmes extensible.
- Serveur 127.0.0.1 uniquement, `spawn` sans shell, chemins confinés.
- Plan complet approuvé : voir artefact implementation_plan.md.

## Découpage & Suivi
- [x] T0 socle monorepo & contrats
- [x] T1a pilote UCI + pathGuard
- [x] T1b codec personnalités
- [x] T1c serveur HTTP/WS
- [x] T2a domaine partie + clients
- [x] T2b thèmes + plateau 2D
- [x] T2c plateau 3D
- [x] T3a panneaux jeu/moteurs
- [x] T3b studio personnalités
- [x] T4 README + launch.sh
- [x] T5a pieces 3D Staunton detaillees + environnement PBR
- [x] T5b pieces 2D vectorielles derivees des profils 3D
- [x] T5c refonte visuelle UI (tokens, icones SVG, mouvement)

## Journal de Preuves
(à remplir)

## Prochaine Tranche
T0 puis T1a.

### Preuves
- npm test : 17 serveur + 10 web OK ; npm run typecheck OK ; npm run build OK.
- QA navigateur (sous-agent) : ajout moteur, partie vs moteur, 3D, 3 plateaux, analyse+fleches, studio, PGN/FEN OK.
