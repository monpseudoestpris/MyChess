# Modélisation 3D — Jeu d'échecs Blood Bowl (Orques & Ogres)

Créé le : 2026-12-07 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
Modéliser en 3D un jeu complet de 6 pièces de type **Blood Bowl — famille Orques & Ogres** (`ProceduralBloodBowlProvider`, `procedural-bloodbowl`) avec un style dédié (`bloodbowl-waaagh`, Os/Bronze vs Vert Orque Sombre) :
- **Pion (`p`)** : Gobelin / Lineman Orque trapu en charge avec épaulières à pointes, casque à cornes et ballon Blood Bowl à pointes sous le bras.
- **Tour (`r`)** : Blocker Orque Noir massif à épaulières blindées XXL, casque grille/cornes, plaque ventrale et gantelets de blocage.
- **Cavalier (`n`)** : Blitzer Orque chevauchant un Sanglier de Guerre blindé à défenses recourbées.
- **Fou (`b`)** : Chaman / Passeur Orque à coiffe-crâne cornue haute, bâton-totem Waaagh et ballon.
- **Dame (`q`)** : Star Player Ogre / Troll massif à plaque ventrale (*gutplate*), épaulières géantes cornues et poing levé.
- **Roi (`k`)** : Big Boss Orque / Tyran Ogre couronné à double épaulières, trophée Blood Bowl et étendard dorsal à cornes.

Critères de succès :
1. Socle figurine biseauté et clouté commun centré à `y = 0`, orientation vers `-z`, empreinte bornée (`≤ 0,98`), hiérarchie lisible (`p < r < q < k`).
2. Zéro `NaN`, cache partagé de `BufferGeometry` et libération complète via `dispose()`.
3. `npm run typecheck`, `npm test` et `npm run build` verts + vérification visuelle en 3D dans le navigateur.

## 2. Décisions Validées (One-Way Doors)
Aucune One-Way Door : ajout purement additif d'un 9e modèle 3D (`procedural-bloodbowl`) et d'un nouveau style (`bloodbowl-waaagh`).

## 3. Découpage & Suivi des Tranches
- [x] **T1 — Primitives Blood Bowl (`web/src/themes/bloodBowlSculptPrimitives.ts`)**
  `[Two-Way] · [Static] · [~245 lines / 1 file] · [Seams checked: Yes]`
  Socle figurine biseauté à rivets, épaulière à pointes, ballon Blood Bowl à pointes, corne/défense courbée, plaque ventrale (*gutplate*), trophée Blood Bowl, étendard dorsal de Boss.
- [x] **T2 — Fournisseur 3D Blood Bowl (`web/src/themes/bloodBowlGeometry3d.ts`)**
  `[Two-Way] · [Static] · [~320 lines / 1 file] · [Seams checked: Yes]`
  Assemblage des 6 pièces (`p, r, n, b, q, k`) avec cache de géométries partagé et `dispose()`.
- [x] **T3 — Registre, fabrique, style `bloodbowl-waaagh`, tests & aperçu 3D**
  `[Two-Way] · [Runtime] · [~110 lines / 5 files] · [Seams checked: Yes]`
  Intégration dans `pieceStyles.ts`, `pieceModelRegistry.ts`, `pieceModelFactory.ts`, tests dans `bloodBowlGeometry3d.test.ts` & `themes.test.ts`, vérification visuelle navigateur.

## 4. Journal de Preuves
- `npm run typecheck` : vert (0 erreur sur `shared`, `server`, `web`).
- `npm test` : **170/170** tests verts (`79` serveur + `91` web, incluant `bloodBowlGeometry3d.test.ts` et `themes.test.ts`).
- `npm run build` : vert (`vite build` en 1,62 s).
- Vérification visuelle navigateur (`http://127.0.0.1:5173`, vue 3D Iso, modèle « Blood Bowl (Orques & Ogres) » + style « Os d'Ogre & Vert Orque ») : les 6 silhouettes Blood Bowl s'affichent nettement sans aucune erreur console WebGL/JS.

## 5. Prochaine Tranche
Aucune — plan terminé.
