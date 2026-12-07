# Modélisation 3D — Jeu d'échecs Grec Classique

Créé le : 2026-12-07 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
Modéliser en 3D un jeu complet de 6 pièces grecques classiques inspiré de l'image de référence fournie par l'utilisateur, directement utilisable dans la vue 3D de MyChess (`ProceduralGreekProvider`) avec un style de matière pierre/marbre dédié (`greek-basalt`) :
- **Tour (`r`)** : Colonne dorique/ionique cannelée sur socle mouluré à 3 niveaux, chapiteau et abaque carré.
- **Cavalier (`n`)** : Pégase cabré aux ailes déployées composées de plumes sculptées.
- **Fou (`b`)** : Stratège/Hoplite spartiate en armure, casque corinthien à cimier, lance verticale.
- **Dame (`q`)** : Déesse grecque (Athéna/Héra) en péplos drapé plissé, diadème et sceptre.
- **Roi (`k`)** : Zeus/Poséidon barbu couronné (couronne radiée), torse sculpté et trident.
- **Pion (`p`)** : Hoplite en charge dynamique avec casque, cuirasse, bouclier rond (*aspis*) et épée courte (*xiphos*).

Critères de succès :
1. Les 6 pièces partagent un socle classique mouluré à 3 niveaux centré à `y = 0`, orienté vers `-z` (les Noirs étant automatiquement retournés de `π` par `ChessScene3D`), avec empreinte bornée (`≤ 0,88` unité de case) et hiérarchie de hauteurs lisible.
2. Zéro `NaN`, zéro géométrie vide, partage des `BufferGeometry` en cache et libération complète via `dispose()`.
3. `npm run typecheck`, `npm test` (dont tests dédiés `greekGeometry3d.test.ts` + `themes.test.ts`) et `npm run build` passent au vert.
4. Rendu 3D vérifié visuellement dans le navigateur sur l'instance locale.

## 2. Décisions Validées (One-Way Doors)
Aucune One-Way Door : ajout purement additif d'un nouveau modèle 3D (`procedural-greek`) et d'un nouveau style de pièces (`greek-basalt`).

## 3. Découpage & Suivi des Tranches
- [x] **T1 — Primitives sculpturales grecques (`web/src/themes/greekSculptPrimitives.ts`)**
  `[Two-Way] · [Static] · [~305 lines / 1 file] · [Seams checked: Yes]`
  Socle mouluré 3 niveaux, loft organique elliptique le long d'une courbe 3D, colonne cannelée à entasis, jupe/péplos plissé, bouclier bombé *aspis*, aile de Pégase à 9 plumes sculptées, cimier corinthien.
- [x] **T2 — Fournisseur 3D des 6 pièces grecques (`web/src/themes/greekGeometry3d.ts`)**
  `[Two-Way] · [Static] · [~297 lines / 1 file] · [Seams checked: Yes]`
  Assemblage des 6 pièces (`p, r, n, b, q, k`) avec cache de géométries partagé et libération `dispose()`.
- [x] **T3 — Intégration registre, fabrique, style `Marbre & Basalte` & tests**
  `[Two-Way] · [Runtime] · [~110 lines / 5 files] · [Seams checked: Yes]`
  Ajout de `greek-basalt` dans `pieceStyles.ts`, enregistrement `procedural-greek` dans `pieceModelRegistry.ts` & `pieceModelFactory.ts`, tests dans `themes.test.ts` et `greekGeometry3d.test.ts`, vérification visuelle 3D dans le navigateur.

## 4. Journal de Preuves
- `npm run typecheck` : vert (0 erreur sur `shared`, `server`, `web`).
- `npm test` : **168/168** tests verts (`79` serveur + `89` web, incluant `greekGeometry3d.test.ts` et `themes.test.ts`).
- `npm run build` : vert (`vite build` en 1,79 s).
- Vérification visuelle navigateur (`http://127.0.0.1:5173`, vue 3D Iso, modèle « Grec classique (sculpté) » + style « Marbre & Basalte Grec ») : 6 silhouettes grecques nettes sur socles moulurés à 3 niveaux, 0 erreur console WebGL/JS.

## 5. Prochaine Tranche
Aucune — plan terminé.
