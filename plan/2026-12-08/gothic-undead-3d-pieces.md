# Modèle de pièces 3D « Royaume & Morts-Vivants (sculpté) »

- **Créé le** : 2026-12-08
- **Statut** : TERMINÉ

## 1. Demande & Objectif Vérifiable
Ajouter un nouveau modèle 3D asymétrique de 12 pièces inspiré des deux photos fournies par l'utilisateur :
- **Camp Blanc (Royaume d'Ivoire & Or)** : sculptures royales médiévales en ivoire/marbre clair montées sur un socle annulaire doré métallique (Pion sculpté baroque à tête sphérique, Tour crénelée, Cavalier cheval cuirassé à crinière sculptée, Fou évêque barbu en mitre, Dame reine à couronne fleurdelisée, Roi barbu à haute couronne royale).
- **Camp Noir (Légion Mort-Vivante & Bronze Sombre)** : sculptures squelettiques vert mousse / olive mat montées sur un socle annulaire bronze sombre / obsidienne, avec orbites et creux sombres (Pion à côtes/griffures osseuses, Tour en ruine sculptée, Cavalier destrier squelettique couronné/cornu, Fou évêque squelette en mitre gothique, Dame reine squelette à couronne déchiquetée, Roi Liche squelette à haute couronne d'épines).

**Critères de succès mesurables** :
- Modèle enregistré sous `procedural-gothic-undead` (**Royaume & Morts-Vivants (sculpté)**) avec style dédié `ivory-gold-undead-moss` (**Ivoire Royal & Vert Nécropole**).
- 12 géométries distinctes (6 Blancs + 6 Noirs), ancrées à `y = 0`, emprise `x, z <= 0.98`, hiérarchie stricte `P < R < Q < K` par camp, 0 sommet NaN/Inf, libération complète des géométries et matériaux dérivés dans `dispose()`.
- `npm run typecheck`, `npm test` et `npm run build` verts.

## 2. Décisions Validées (One-Way Doors)
Aucune (Two-Way Door purement additif dans `web/src/themes/`).

## 3. Découpage & Suivi des Tranches
- [x] **T1 — Primitives sculpturales 3D** (`web/src/themes/gothicUndeadSculptPrimitives.ts`)
  `[Two-Way] · [Static] · [~355 lines / 1 file] · [Seams checked: N/A]`
- [x] **T2 — Fournisseur asymétrique 12 pièces** (`web/src/themes/gothicUndeadGeometry3d.ts`)
  `[Two-Way] · [Static] · [~285 lines / 1 file] · [Seams checked: N/A]`
- [x] **T3 — Enregistrement style, registre, fabrique & tests** (`pieceStyles.ts`, `pieceModelRegistry.ts`, `pieceModelFactory.ts`, `gothicUndeadGeometry3d.test.ts`, `themes.test.ts`)
  `[Two-Way] · [Static] · [~120 lines / 5 files] · [Seams checked: Yes]`

## 4. Journal de Preuves
- `npx vitest run web/tests/gothicUndeadGeometry3d.test.ts web/tests/themes.test.ts` : **2/2 fichiers, 6/6 tests verts**.
- `npm --workspace=@rcg/web run typecheck && npm --workspace=@rcg/web test && npm --workspace=@rcg/web run build` : **typecheck 0 erreur, 31/31 fichiers (116/116 tests verts), build Vite réussi (`built in 1.65s`)**.
- Note baseline : `@rcg/server` présente 12 erreurs TS préexistantes dans le chantier non commité `server/src/engines/lc0Installer.ts` & `server/tests/engineInstaller.test.ts` (hors périmètre).

## 5. Prochaine Tranche
Aucune — plan terminé.
