# MyChess

Application web **locale** (Node + React + Three.js) : jouer contre des moteurs UCI, les faire s'affronter,
analyser, et **éditer visuellement les personnalités** de Rodent IV et V. Affichage 2D ou 3D, plateaux extensibles.

## Démarrage

```bash
./launch.sh          # nettoie les anciens runs du projet, installe les dépendances si besoin, lance backend + frontend (Ctrl+C pour arrêter)
./launch.sh --open   # idem + ouvre le navigateur
```

Ou séparément :

```bash
npm install
npm run dev:server   # backend sur 127.0.0.1:3101 (uniquement local)
npm run dev:web      # frontend sur http://127.0.0.1:5173
```

Options serveur : `tsx src/index.ts --port 3101 --data <dossier>` (par défaut `./data`).

## Brancher vos moteurs

1. Ouvrir **⚙ Moteurs**, saisir le chemin **absolu** du binaire (Stockfish, Rodent IV, Rodent V, autre UCI), choisir le type (auto-détecté au test).
2. Stockfish : après **Tester**, régler les options par défaut (`Threads`, `Hash`, `UCI_ShowWDL`, `SyzygyPath`…) puis **Enregistrer les options** ; en partie, choisir la force (maximale, `UCI_Elo` ou `Skill Level`).
3. Rodent V : cocher `alloptions` pour exposer tous les paramètres. Cliquer **Tester** pour voir l'identité et les options.
4. Le dossier `personalities/` est détecté à côté du binaire (sinon le renseigner, inutile pour Stockfish).

Un moteur de démonstration (coups aléatoires) est fourni : `tools/random-engine.sh`.

## Personnalités

Atelier **✎ Personnalités** : liste, curseurs groupés, éditeur de fichier `.txt` avec diff, création/duplication.
Les fichiers sont conservés tels quels (commentaires et lignes inconnues préservés). À la partie, la personnalité est
appliquée en envoyant ses `setoption` au moteur (options non exposées ignorées et tracées dans la console UCI).
Rodent IV : l'enregistrement dans le dossier moteur met aussi `basic.ini` à jour.

## Ajouter un plateau

Enregistrer un `BoardThemeDefinition` (voir `shared/src/themes.ts`) via `registerBoardTheme()` dans
`web/src/themes/boardThemes.ts` : il est disponible en 2D et en 3D. De nouvelles pièces 3D (ex. `.glb`) s'ajoutent en
implémentant `PieceSetProvider` (`web/src/themes/stauntonGeometry3d.ts`).

## Sécurité

Serveur lié à `127.0.0.1`, contrôle `Host`/`Origin`, binaires lancés sans shell, commandes UCI assainies,
fichiers de personnalité confinés (`.txt`/`.ini`, 256 Ko max, pas de traversal ni de symlink sortant).

## Vérification

```bash
npm run typecheck && npm test && npm run build
```

## Raccourcis

`F` retourner le plateau · `←`/`→` naviguer dans les coups · `Début`/`Fin` dans la liste des coups.
