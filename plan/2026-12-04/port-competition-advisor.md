# Plan — Portage Mode Compétition & Mode Conseil vers MyChess

Créé le : 2026-12-04 · Statut : TERMINÉ

## Demande & Objectif Vérifiable
Porter les fonctionnalités développées dans `scratch/rodent-chess-gui` (Mode Compétition Elo + Mode Conseil) vers le dépôt principal `/home/chabert/Projets/mychess` sans régresser les fonctionnalités propres à `mychess` (support Stockfish, personnalités par dialecte, `FilePickerModal`, mode Aléatoire), valider `typecheck`, `test` et `build`, puis supprimer l'ancienne copie dans `scratch/`.

## Décisions Validées (One-Way Doors)
- Persistance du profil Elo dans `data/profile.json` côté serveur.
- Détection auto Stockfish (`POST /api/engines/detect-stockfish`) enregistrée avec le dialecte `'stockfish'` natif de `mychess`.
- Suppression de `/home/chabert/.gemini/antigravity/scratch/rodent-chess-gui` demandée explicitement par l'utilisateur.

## Découpage & Suivi des Tranches
- [x] **T1** — Domaine partagé (`competition.ts`, `uci.ts`, `protocol.ts`) et backend (`ProfileStore`, `matchmaker`, `EngineOrchestrator`, `apiRouter`, `index.ts`, `competition.test.ts`)
  [Two-Way] · [Runtime] · [~320 lines / 10 files] · [Seams checked: Yes]
- [x] **T2** — Frontend (`apiClient`, `useChessApp`, `CompetitionPanel`, `AdvisorPanel`, `App.tsx`, `Icon.tsx`, `layout.css`)
  [Two-Way] · [Runtime] · [~420 lines / 7 files] · [Seams checked: Yes]
- [x] **T3** — Vérification (`typecheck`, `test`, `build`), suppression de `scratch/rodent-chess-gui` et mise à jour `HANDOFF.md`
  [Two-Way] · [Static] · [~20 lines / 2 files] · [Seams checked: N/A]

## Journal de Preuves
- `npm --prefix /home/chabert/Projets/mychess run typecheck` : vert (`shared`, `server`, `web`).
- `npm --prefix /home/chabert/Projets/mychess test` : 27 tests serveur (4 fichiers, dont `competition.test.ts`) + 21 tests web (2 fichiers) verts.
- `npm --prefix /home/chabert/Projets/mychess run build` : build production OK (`dist/assets/index-BLLcKxde.js` 811.05 kB).
- Suppression vérifiée : `/home/chabert/.gemini/antigravity/scratch/rodent-chess-gui` supprimé.

## Prochaine Tranche
Aucune (plan terminé).
