# Glisser-déposer réaliste des pièces (2D & 3D)

- **Créé le** : 2026-12-07
- **Statut** : TERMINÉ

## 1. Demande & Objectif Vérifiable
Permettre au joueur de saisir sa pièce, la déplacer librement à l'écran comme en vrai (en 2D comme en 3D) et la poser sur la case souhaitée, sans régression sur le clic-puis-clic, la promotion ou les autres modes de jeu.

## 2. Décisions Validées (One-Way Doors)
Aucune (changements réversibles côté plateau, contrat `BoardViewProps` strictement inchangé).

## 3. Découpage & Suivi des Tranches
- [x] **T1 — Module pur `boardDrag.ts` + tests unitaires**
  `[Two-Way] · [Runtime] · [~120 lignes / 2 fichiers] · [Seams checked: Yes]`
- [x] **T2 — Glisser-déposer réaliste 2D (`ChessBoard2D.tsx`, `pieceSprites2d.tsx`, `layout.css`)**
  `[Two-Way] · [Runtime] · [~160 lignes / 3 fichiers] · [Seams checked: Yes]`
- [x] **T3 — Glisser-déposer réaliste 3D (`ChessScene3D.ts`)**
  `[Two-Way] · [Runtime] · [~130 lignes / 1 fichier] · [Seams checked: Yes]`
- [x] **T4 — Vérification complète (`typecheck`, `test`, `build`) & `HANDOFF.md`**
  `[Two-Way] · [Static] · [~20 lignes / 2 fichiers] · [Seams checked: Yes]`

## 4. Journal de Preuves
- **T1–T3** :
  - Nouveaux fichiers : `web/src/components/board/boardDrag.ts`, `web/tests/boardDrag.test.ts`.
  - Modifiés : `web/src/components/board2d/ChessBoard2D.tsx`, `web/src/themes/pieceSprites2d.tsx`, `web/src/styles/layout.css`, `web/src/components/board3d/ChessScene3D.ts`.
  - `npx vitest run tests/boardDrag.test.ts --root web` → 4/4 tests verts (dont régression micro-déplacements fluides).
- **T4** :
  - `npm run typecheck` → 0 erreur (`shared`, `server`, `web`).
  - `npm test` → 100 % vert (server + 80/80 web, 16 fichiers).
  - `npm run build` → `vite build` vert (175 modules transformés en 1,53 s).

## 5. Prochaine Tranche
Aucune — plan terminé.
