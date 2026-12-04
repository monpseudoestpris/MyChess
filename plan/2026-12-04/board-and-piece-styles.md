# Plan — Styles d'Échiquiers & de Pièces (2D & 3D)

Créé le : 2026-12-04 · Statut : TERMINÉ

## Demande & Objectif Vérifiable
Enrichir MyChess avec de nouveaux styles d'échiquiers et un système extensible de styles de pièces fonctionnant en 2D et en 3D :
1. Passer de 3 à 9 thèmes d'échiquiers distincts (bois, marbre, ardoise, tournoi FIDE, océan, obsidienne, cerisier, etc.).
2. Introduire `PieceStyleDefinition` (`shared/src/themes.ts`) et 7 styles de pièces (`pieceStyles.ts`) : Classique Ivoire, Moderne Plat, Buis & Palissandre, Or & Obsidienne, Argent & Cobalt, Marbre & Jade, Gravure & Encre.
3. Ajouter un sélecteur « Pièces » dans la barre d'outils du plateau (`ChessBoardContainer`) avec persistance sûre (`localStorage` protégé par `try/catch`).

## Décisions Validées (One-Way Doors)
- `pieceStyleId` ajouté sur `BoardViewProps` (optionnel avec défaut `'classic-ivory'` pour préserver la compatibilité).

## Découpage & Suivi des Tranches
- [x] **T1** — `PieceStyleDefinition` (`shared/src/themes.ts`), 6 nouveaux échiquiers (`boardThemes.ts`) et registre `pieceStyles.ts`
  [Two-Way] · [Static] · [~220 lines / 3 files] · [Seams checked: Yes]
- [x] **T2** — Rendu 2D (`pieceSprites2d.tsx`, `ChessBoard2D.tsx`, `PromotionModal.tsx`), rendu 3D (`ChessScene3D.ts`, `ChessBoard3D.tsx`) et sélecteur (`ChessBoardContainer.tsx`, `App.tsx`)
  [Two-Way] · [Runtime] · [~160 lines / 7 files] · [Seams checked: Yes]
- [x] **T3** — Tests unitaires des registres (`themes.test.ts`), `typecheck`, `test`, `build` et mise à jour `HANDOFF.md`
  [Two-Way] · [Static] · [~40 lines / 3 files] · [Seams checked: N/A]

## Journal de Preuves
- `npm --prefix /home/chabert/Projets/mychess run typecheck` : vert (`shared`, `server`, `web`).
- `npm --prefix /home/chabert/Projets/mychess test` : 27 tests serveur + 23 tests web (dont `web/tests/themes.test.ts`) verts.
- `npm --prefix /home/chabert/Projets/mychess run build` : build production OK (`dist/assets/index-CygHaVQX.js` 821.80 kB).

## Prochaine Tranche
Aucune (plan terminé).
