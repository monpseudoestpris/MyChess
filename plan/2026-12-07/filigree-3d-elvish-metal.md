# Modélisation 3D — Jeu d'échecs Filigrane Elfique / Gothique Forgé

Créé le : 2026-12-07 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
Modéliser en 3D le jeu de 6 pièces métalliques ajourées / filigrane gothique-elfique de l'image de référence (`ProceduralFiligreeProvider`, `procedural-filigree`) avec le style de matière **Argent & Bronze Forgé** (`elvish-metal`) :
- **Pion (`p`)** : Base nervurée à ogives, taille cintrée et capuche/heaume elfique effilé vers l'arrière.
- **Cavalier (`n`)** : Buste de destrier élancé aux lames de crinière courbes en couches parallèles et chanfrein ciselé.
- **Fou (`b`)** : Silhouette ogivale élancée à nervures gothiques, deux pointes latérales aux épaules et fleuron losangé acéré au sommet.
- **Tour (`r`)** : Fût sablier gainé d'un treillis losangé croisé et couronne crénelée gothique évasée à pointes.
- **Dame (`q`)** : Haute silhouette sablier ajourée en treillis hélicoïdal surmontée d'un calice gothique facetté à pointes.
- **Roi (`k`)** : Base massive ceinturée de bandes métalliques spiralées, taille très fine nervurée et haute couronne tulipe impériale à lancettes acérées.

Critères de succès :
1. Contraste visuel fidèle à l'image grâce à un noyau interne sombre oxydé enveloppé par des nervures/treillis métalliques saillants.
2. Zéro `NaN`, socle ancré à `y = 0`, empreinte ≤ 1 case, hiérarchie `p < r < q < k`, cache partagé de `BufferGeometry` et libération complète via `dispose()`.
3. `npm run typecheck`, `npm test` et `npm run build` verts + vérification visuelle 3D dans le navigateur.

## 2. Décisions Validées (One-Way Doors)
Aucune One-Way Door : ajout purement additif d'un 10e modèle 3D (`procedural-filigree`) et d'un nouveau style (`elvish-metal`).

## 3. Découpage & Suivi des Tranches
- [x] **T1 — Primitives filigrane & gothique (`web/src/themes/filigreeSculptPrimitives.ts`)**
  `[Two-Way] · [Static] · [~280 lines / 1 file] · [Seams checked: Yes]`
  Générateur de treillis hélicoïdal croisé le long d'un profil `r(y)`, nervures verticales, couronne gothique à lancettes/ogives, bandes spiralées de base, capuche elfique du pion, cavalier filigrane à crinière lamellaire.
- [x] **T2 — Fournisseur 3D Filigrane (`web/src/themes/filigreeGeometry3d.ts`)**
  `[Two-Way] · [Static] · [~195 lines / 1 file] · [Seams checked: Yes]`
  Assemblage des 6 pièces (`p, r, n, b, q, k`) avec noyau oxydé sombre dérivé automatiquement du matériau actif, cache partagé et `dispose()`.
- [x] **T3 — Registre, fabrique, style `elvish-metal`, tests & aperçu 3D**
  `[Two-Way] · [Runtime] · [~110 lines / 5 files] · [Seams checked: Yes]`
  Intégration dans `pieceStyles.ts`, `pieceModelRegistry.ts`, `pieceModelFactory.ts`, tests dans `filigreeGeometry3d.test.ts` & `themes.test.ts`, vérification visuelle navigateur.

## 4. Journal de Preuves
- `npm run typecheck` : vert (0 erreur sur `shared`, `server`, `web`).
- `npm test` : **172/172** tests verts (`79` serveur + `93` web, dont `filigreeGeometry3d.test.ts` et `themes.test.ts`).
- `npm run build` : vert (`vite build` en 1,64 s).
- Vérification navigateur (`http://127.0.0.1:5173`, vue 3D Iso, modèle « Filigrane Elfique (Forgé) » + style « Argent & Bronze Forgé ») : rendu 3D actif sans aucune erreur console WebGL/JS.

## 5. Prochaine Tranche
Aucune — plan terminé.
