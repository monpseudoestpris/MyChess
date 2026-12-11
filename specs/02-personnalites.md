# 02 — Personnalités (Galerie Officielle, Atelier & Répertoire)

> Périmètre : `server/src/personalities/`, `shared/src/{personality,personalityCodec}.ts`, `server/src/routes/apiRouter.ts` (`/personalities/*`, `/catalog/:dialect`).

## 1. Galerie Officielle (186 Personnalités)

Le registre `server/src/personalities/officialRegistry.ts` expose **186 personnalités officielles uniques** (93 `rodent4`, 76 `rodent5`, 17 `lc0`), réparties en **7 collections** :

| Collection | `rodent4` | `rodent5` | `lc0` | Total | Plage Elo | `unboundedStrength` |
|---|---:|---:|---:|---:|---|---:|
| `beginner` (*Débutants*) | 10 | 10 | — | **20** | 250 – 790 | 0 |
| `cercle` (*Figures du Cercle*) | 31 | 32 | — | **63** | 820 – 3000 | 2 (`Beth Harmon Max`, `Le Bétonneur`) |
| `grandmaster` (*Grands Maîtres*) | 22 | 4 | — | **26** | 2460 – 2851 | 4 (`Topalov`, `Anand`, `Kasparov`, `Tal NNUE`) |
| `celebrity` (*Célébrités*) | 16 | 16 | — | **32** | 1160 – 2180 | 0 |
| `fantasy` (*Fantasy & Sci-Fi*) | 6 | 6 | — | **12** | 1580 – 2520 | 0 |
| `extreme` (*Archétypes Extrêmes*) | 8 | 8 | — | **16** | 1260 – 2180 | 0 |
| `maia` (*Réseaux Lc0 : Maia, Leela & Gyal*) | — | — | 17 | **17** | 1000 – 3200 | 2 (`Leela T1`, `Leela T3`) |

- Chaque fiche (`OfficialPersonalityMeta`) contient : `id`, `name`, `nickname`, `dialect`, `fileName`, `collection`, `elo` (fixe et verrouillé), `unboundedStrength?`, `portrait` (`.webp` `480×600` sous `web/public/portraits/`), `origin`, `temperamentTag`, `quote`, `bio`, `weakness`, `favoriteOpenings`, 4 jauges de style, `options`, et éventuellement `strictFavoriteOpenings` / `repertoireMaxPlies` / `weightFileName` / `lc0Nodes` / `searchLimit`.
- **6 ligues** définies dans `PERSONALITY_LEAGUES` (`shared/src/personality.ts`) : *Débutants & Premiers Pas* (`250–799`), *Initiés & Café* (`800–1199`), *Cercle & Club* (`1200–1599`), *Compétiteurs de Tournoi* (`1600–1999`), *Candidats & Maîtres* (`2000–2399`), *Grands Maîtres & Élite* (`2400+`).
- **Calibrage débutant (`< 800 Elo`)** : comme Rodent IV et Rodent V appliquent un plancher natif `UCI_Elo = 800`, `renderOfficialPersonalityFile` écrit `UCI_Elo = Math.max(800, spec.elo)` et `EngineOrchestrator` applique `searchLimit` (`go depth D nodes N`) combiné à `SearchSkill = 0|1` (Rodent IV) ou `nnueWeight = 0` (Rodent V).

## 2. Contrats HTTP & Atelier Sur-Mesure

- `GET /api/personalities/official?dialect=` → `200 OfficialPersonalityMeta[]` (retourne toutes les personnalités officielles + uniquement les personnalités `lc0`/`maia` disponibles sur la machine).
- `GET /api/catalog/:dialect` → `200` métadonnées typées (`spin`/`check`/`string`) de `RODENT_CATALOG` pour `rodent4`, `rodent5` et `stockfish`.
- `GET /api/engines/:id/personalities` → `200` liste fusionnée des personnalités officielles du dialecte et des personnalités personnalisées de l'Atelier (`app`) et du moteur (`engine`).
- `GET /api/engines/:id/personalities/:file` → `200 { content }`. Si un fichier officiel est absent sur disque (ex. `--data` vierge), `PersonalityRepository.read` génère son contenu `.txt` à la volée via `renderOfficialPersonalityFile`. Pour les Grands Maîtres, le vrai `.txt` présent dans le dossier `personalities/` du moteur est lu en priorité avec repli automatique.
- `PUT /api/engines/:id/personalities/:file` `{ content, target?('app'|'engine'), registerBasicIni?, displayName? }` → `204`.
- `DELETE /api/engines/:id/personalities/:file?target=app|engine` → `204`.

### Règles de Protection & Codec
- **Protection lecture seule** : `PUT` et `DELETE` refusent (`400`) tout nom de fichier appartenant à `OFFICIAL_FILENAMES` (`isOfficialFileName`). Pour modifier un profil officiel, l'utilisateur le duplique vers l'Atelier sous un nouveau nom.
- **Isolation Atelier** : stocké par dialecte dans `data/personalities/<dialect>/` (migration automatique des anciens `.txt` racine par `migrateLegacyAppPersonalities`).
- **Codec (`shared/src/personalityCodec.ts`)** :
  - Parse `setoption name <k> value <v>` (`style: 'setoption'`) et `<k> value <v>` (`style: 'bare'`).
  - Préserve les commentaires (`#`, `;`, `//`) et lignes brutes en round-trip exact. Rejette `\r`, `\n`, `\0` dans les valeurs.
  - Gère `basic.ini` (Rodent IV) au format `Nom=fichier.txt` avec déduplication sur le nom.
- **Rodent V** : les profils officiels imposent explicitement `hceWeight` et `nnueWeight` afin que les réglages de style s'expriment.

## 3. Activation Conditionnelle Réseaux Lc0 (Maia, Leela & Gyal)

Une personnalité de la collection `maia` (`maiaPersonalities.ts` et `gyalPersonalities.ts`) n'est exposée par `/api/personalities/official` et `PersonalityRepository.list()` que si **les deux** conditions suivantes sont remplies :
1. Au moins un moteur `lc0` configuré dans `EngineStore` possède un binaire existant et exécutable (`X_OK`).
2. Le fichier `weightFileName` (validé `^[a-z0-9._-]+\.pb(?:\.gz)?$`, tolérant `.pb` ↔ `.pb.gz`, taille `> 0`) existe dans l'un des dossiers scannés par `getMaiaSearchDirs` : `engine.weightsDirs` (dossiers configurés depuis l'interface), `<dataDir>/engines/lc0/weights`, `<dirname(binaryPath)>/weights`, `<dirname(options.WeightsFile)>` (si absolu et `!== '<autodiscover>'`), `~/.local/share/lc0`.

À l'exécution (`EngineOrchestrator`), les 9 profils Maia (1100–1900) et **Tiny Gyal** (1000) jouent avec `go nodes 1`, **Mean Girl** (1450) avec `go nodes 8`, et **Leela 9149** (1750), **Bad Gyal (Rebelle)** (1850), **Bad Gyal (Furie)** (2050), **Good Gyal** (2250), **Leela T1** (2900) et **Leela T3** (3200) jouent en recherche libre.

## 4. Répertoire d'Ouvertures Favorites Serveur (`openingRepertoire.ts`)

- **Activation** : uniquement pour les rôles `white`/`black` jouant une personnalité officielle non-Lc0, sans surcharge `bookPath` manuelle et sans livre `.bin` dédié (`rodent.bin` et `empty.bin` sont considérés comme génériques).
- **Sélection du plan par partie (`selectMatchRepertoirePlan`)** :
  - Si `strictFavoriteOpenings === true` (5 profils de la collection `extreme` : *Gaston Brouillon*, *Duchesse Belladone*, *Sa Majesté Théodore*, *Capitaine Crabe* à 6 plis, et *Célestin Par-Cœur* à 12 plis) : **100 %** ouvertures favorites, profondeur `repertoireMaxPlies ?? max(6, maxRepertoirePliesForElo(elo))`.
  - Sinon : **65 %** ouverture favorite du profil, **20 %** ouverture secondaire tirée du `temperamentTag` pour la couleur jouée, **15 %** jeu libre.
  - Profondeur tirée uniformément dans `[min(4, ceiling), ceiling]` avec `ceiling` par Elo : `<600 → 2`, `<1100 → 4`, `<1500 → 6`, `<1900 → 8`, `<2300 → 10`, `>=2300 → 12` demi-coups.
- **Jeu (`pickRepertoireMove`)** : actif uniquement depuis `startpos` / FEN initiale standard, filtré strictement par couleur (`w`/`b`), tant que `ply < maxPlies`. Si un coup candidat est trouvé, `EngineOrchestrator` émet immédiatement `engine.bestmove` sans invoquer le moteur.

## 5. Cas Limites & Critères d'Acceptation

- Toute requête `PUT` ou `DELETE` sur un fichier officiel retourne `400` et laisse le fichier intact.
- Sans binaire `lc0` exécutable ou sans fichier `maia-1500.pb.gz` présent, la fiche `maia-1500` est absente de `/api/personalities/official`.
- Un profil avec `strictFavoriteOpenings: true` suit systématiquement l'une de ses ouvertures favorites correspondant à sa couleur depuis la position initiale.
- L'édition puis sauvegarde d'un fichier `.txt` dans l'Atelier préserve intégralement les commentaires existants.
