# SquareOne

Application web **locale** (Node + React + Three.js) dans l'univers **Grand Cercle Contemporain** : jouer contre des moteurs UCI, s'entraîner (Bases `.si5`/`.si4`/`.pgn`, Ouvertures, Finales, Problèmes), suivre son **classement Elo fictif** sur une **courbe interactive** avec historique complet rejouable, et affronter **88 personnalités officielles uniques** (**26 Grands Maîtres historiques** embarqués dans Rodent IV/V dont Tal, Fischer, Kasparov, Alekhine, Morphy, Karpov, Anand + **62 Figures du Cercle** incluant **Beth Harmon 12 ans** à 1480 Elo et **Beth Harmon Niveau Max** sans bridage à 3000 MAX) dotées de portraits réalistes, biographies et Elos fixes. Affichage 2D ou 3D animé, flèches d'analyse en relief, plateaux et modèles de pièces extensibles.

## Installation sur une autre machine (Linux)

```bash
./install.sh                  # menu interactif (profil Minimal, CPU ou AMD ROCm + option Syzygy 3-4)
./install.sh --cpu --syzygy   # installation complète CPU (Stockfish, Rodent IV/V, Lc0 + Maia/T1 + Syzygy)
./install.sh --rocm --syzygy  # idem avec support GPU AMD ROCm/OpenCL (+ poids T3)
./install.sh --minimal -y     # rapide : socle + Node/build + Stockfish uniquement
```

Le script détecte automatiquement `apt`, `dnf` ou `pacman`, installe les prérequis système et Node.js (`>= 18`), compile l'interface (`web/dist`), puis télécharge, vérifie en UCI et enregistre automatiquement les moteurs dans `data/engines.json`.

## Démarrage

```bash
./launch.sh              # local uniquement (127.0.0.1), mode dev (Ctrl+C pour arrêter)
./launch.sh --open       # idem + ouvre le navigateur
./launch.sh --lan        # accessible sur le réseau local (port unique 3101, sert web/dist)
./launch.sh --lan --pin  # idem protégé par un code PIN généré automatiquement (ou --pin 123456)
```

En mode `--lan`, le terminal affiche directement l'adresse `http://<ip-locale>:3101` à ouvrir dans le navigateur des autres machines du réseau (PC, tablette, téléphone). Si un pare-feu est actif (`ufw`), autorisez le port : `sudo ufw allow 3101/tcp`.

Ou séparément :

```bash
npm install
npm run dev:server   # backend sur 127.0.0.1:3101 (uniquement local)
npm run dev:web      # frontend sur http://127.0.0.1:5173
```

Options serveur : `tsx src/index.ts [--port 3101] [--data <dossier>] [--lan] [--pin [code]] [--allow-host <hote>] [--serve-web [dir]]`.

## Brancher vos moteurs

1. Ouvrir **Moteurs**, saisir le chemin **absolu** du binaire (Stockfish, Rodent IV, Rodent V, autre UCI), choisir le type (auto-détecté au test).
2. Stockfish : après **Tester**, régler les options par défaut (`Threads`, `Hash`, `UCI_ShowWDL`, `SyzygyPath`…) puis **Enregistrer les options** ; en partie, choisir la force (maximale, `UCI_Elo` ou `Skill Level`).
3. Rodent V : cocher `alloptions` pour exposer tous les paramètres. Cliquer **Tester** pour voir l'identité et les options.
4. Le dossier `personalities/` est détecté à côté du binaire (sinon le renseigner, inutile pour Stockfish).

Un moteur de démonstration (coups aléatoires) est fourni : `tools/random-engine.sh`.

## Personnalités (Galerie Officielle & Atelier Sur-Mesure)

- **Galerie Officielle (88)** : **26 Grands Maîtres historiques** issus des personnalités Rodent IV/V (`alekhine.txt`, `tal.txt`, `fischer.txt`, `kasparov.txt`, `morphy.txt`, `karpov.txt`, `anand.txt`, `hector.txt`, `tal_nnue.txt`…) dotés de portraits réalistes (`web/public/portraits/gm/`), et **62 Figures du Cercle** (**31 Rodent IV** dont **Beth Harmon 12 ans** à 1480 Elo + **31 Rodent V** dont **Beth Harmon Niveau Max** sans bridage `UCI_LimitStrength = false` à 3000 MAX), réparties en **5 ligues** (*Initiés & Café* 800–1199, *Cercle & Club* 1200–1599, *Compétiteurs de Tournoi* 1600–1999, *Candidats & Maîtres* 2000–2399, *Grands Maîtres & Élite* 2400–3000 MAX).
- Chaque fiche inclut portrait `.webp`, surnom, origine, **Elo fixe verrouillé** (`UCI_LimitStrength` + `UCI_Elo`, ou puissance maximale non bridée pour `unboundedStrength`), tempérament, citation, biographie, point faible exploitable, ouvertures favorites, 4 jauges de style et palmarès `V/N/D` (sceau **Vaincu**).
- **Modes Partie, Animations & Courbe Elo** : sélecteur visuel **Adversaire** (filtrable par collection *Grands Maîtres* / *Le Cercle*), mode **Adversaire Mystère**, **Duel libre**, animations fluides du déplacement des pièces en 2D et 3D (y compris roques et relecture PGN/`.si4`/`.si5`), flèches biseautées/volumétriques en relief, et onglet **Elo & Parties** conservant jusqu'à 200 parties rejouables avec courbe Elo SVG interactive.
- **Atelier Sur-Mesure** : les 88 fichiers officiels sont protégés en lecture seule ; tout profil peut être dupliqué en 1 clic vers l'Atelier pour éditer librement ses curseurs groupés ou son fichier `.txt`. Pour Rodent V, les profils imposent explicitement `hceWeight` et `nnueWeight` afin que les réglages de style s'expriment pleinement.

## Ajouter un plateau

Enregistrer un `BoardThemeDefinition` (voir `shared/src/themes.ts`) via `registerBoardTheme()` dans `web/src/themes/boardThemes.ts` : il est disponible en 2D et en 3D (via le menu **Apparence**). De nouvelles pièces 3D (ex. `.glb`) s'ajoutent en implémentant `PieceSetProvider` (`web/src/themes/stauntonGeometry3d.ts`).

## Sécurité

Serveur lié à `127.0.0.1`, contrôle `Host`/`Origin`, binaires lancés sans shell, commandes UCI assainies, fichiers de personnalité confinés (`.txt`/`.ini`, 256 Ko max, pas de traversal ni de symlink sortant, personnalités officielles protégées en lecture seule).

## Vérification

```bash
npm run typecheck && npm test && npm run build
```

## Raccourcis

`F` retourner le plateau · `←`/`→` naviguer dans les coups · `Début`/`Fin` dans la liste des coups.
