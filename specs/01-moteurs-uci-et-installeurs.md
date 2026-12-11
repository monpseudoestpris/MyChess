# 01 — Moteurs UCI, Protocole WebSocket & Installeurs

> Périmètre : `server/src/uci/`, `server/src/match/`, `server/src/engines/`, `server/src/ws/`, `server/src/routes/{apiRouter,engineInstallRoutes,syzygyRoutes}.ts`, `shared/src/{uci,protocol,engineInstaller,books}.ts`.

## 1. Gestion des Moteurs UCI (`/api/engines`)

### Contrats HTTP
- `GET /api/engines` → `200 EngineConfig[]`.
- `POST /api/engines` `{ name, binaryPath, args?, dialect?, personalitiesDir?, weightsDirs?, allOptions?, options? }` → `201 EngineConfig` (vérifie `assertExecutable(binaryPath)`).
- `PATCH /api/engines/:id` `{ name?, dialect?, allOptions?, personalitiesDir?, weightsDirs?, options? }` → `200 EngineConfig` (`weightsDirs` : max 10 chemins absolus de dossiers existants sans `[\r\n\0]`).
- `DELETE /api/engines/:id` → `204`.
- `POST /api/engines/:id/inspect` → lance le binaire, effectue le handshake `uci` (timeout `8 s`), retourne `200 { identity, options, dialect }`.
- `POST /api/engines/detect-stockfish` → recherche Stockfish localement et l'enregistre si trouvé → `200 { found, engine? }`.
- `GET /api/engines/lc0/probe` → sonde lecture seule Lc0 / ROCm / Maia → `200 Lc0ProbeResult`.
- `POST /api/engines/detect-lc0` → même sonde avec `autoRegister: true` dans `EngineStore`.
- `GET /api/books` / `PUT /api/books` (`{ dir: string | null }`) → dossier global des livres Polyglot `.bin`.

### Dialectes & Règles UCI
- **5 dialectes** (`engineStore.ts`) : `stockfish`, `rodent4`, `rodent5`, `lc0`, `generic-uci`, auto-détectés depuis `id name` et `binaryPath`.
- **`rodent5` + `allOptions: true`** : passe automatiquement l'argument CLI `alloptions` au spawn.
- **Force & bridage (`EngineOrchestrator`)** :
  - `effectiveElo = officialMeta ? officialMeta.elo : targetElo`.
  - Si `unboundedStrength === true` : envoie `UCI_LimitStrength = false`. Sinon, si `effectiveElo` défini : `UCI_LimitStrength = true` et `UCI_Elo` clampé dans `[min ?? 400, max ?? 3000]`.
  - Pour `rodent4`/`rodent5`, `UCI_LimitStrength` et `UCI_Elo` (clamp `800..3000`) sont envoyés même s'ils ne figurent pas dans la liste `uci` déclarée.
  - Pour `lc0` : `UCI_LimitStrength`, `UCI_Elo` et `Skill Level` sont strictement filtrés ; `WeightsFile` (`*.pb` / `*.pb.gz`) est résolu dans les dossiers Lc0/Maia et `engine.weightsDirs` ; si `Backend=opencl` avec un réseau Transformer (`t1`/`t2`/`t3`/`bt*`/`distill`/`transformer`), bascule automatique sur `blas` ou `eigen`.
  - Pour une personnalité Lc0 avec `lc0Nodes` défini (ex. `1` pour Maia 1100–1900 et Tiny Gyal, `8` pour Mean Girl), `engine.go` force `go nodes <lc0Nodes>` ; sinon la recherche suit les paramètres `go` standards.
- **Livres Polyglot (`bookPathResolver.ts`)** : résout `GuideBook*`/`MainBook*`/`BookFile` avec tolérance casse Linux, `_`/`-` et repli vers la racine `books/` (préfixe `books/` ajouté si absent pour `rodent4`). Un `bookPath` explicite sur `engine.start` surcharge le livre du moteur.

## 2. Protocole WebSocket (`/ws`)

- **Client → Serveur (8 messages)** :
  - Match / moteur (`role ∈ {'white','black','analyzer','advisor'}`) : `engine.start`, `engine.stop`, `engine.go`, `engine.halt`.
  - Analyse continue : `analysis.start` (`{ fen, moves, multipv }`), `analysis.stop`.
  - Bilan Stockfish : `review.start`, `review.stop`.
- **Serveur → Client (10 messages)** :
  - `engine.ready`, `engine.info` (inclut `wdl` si présent), `engine.bestmove`, `engine.log` (`in`/`out`), `engine.error`, `engine.exit`.
  - `review.started`, `review.ply`, `review.done`, `review.error`.
- **Ordonnancement (`wsServer.ts`)** :
  - Les messages match/analyse sont sérialisés dans une file séquentielle (`chain`) par connexion.
  - `review.start` et `review.stop` s'exécutent hors file pour permettre l'annulation immédiate d'un bilan en cours.
  - La fermeture du socket (`close`) arrête proprement tous les processus moteurs et bilans liés à la connexion.
- **Séquence `engine.start`** : arrêt du rôle précédent → spawn + `uci` + `isready` → options défaut moteur → fichier/texte personnalité → garde-fou Lc0 OpenCL→BLAS → `bookPath` → options du message → force/Elo → `isready` → `ucinewgame` → émission `engine.ready`.

## 3. Sonde Lc0 / ROCm / Maia & Installeurs

### Sonde Lc0 (`lc0Probe.ts`)
- Localise le binaire Lc0 (`EngineStore` → `data/engines/lc0/lc0` → `/usr/local/bin/lc0`, `/usr/bin/lc0`, `/opt/homebrew/bin/lc0` → `PATH`).
- Inspecte en UCI l'option `Backend`, détecte le toolkit ROCm (`/opt/rocm`, `/opt/rocm/core-10.2`, `hipcc`, `rocminfo`, `amd-smi`, `amdocl64.icd`), recommande le meilleur backend (`rocm`/`hip`/`opencl` puis `blas`/`eigen`).
- Scanne les 9 poids `maia-1100.pb.gz`..`maia-1900.pb.gz` et les autres poids `.pb` / `.pb.gz` dans les dossiers standards et `engine.weightsDirs` (préférence par défaut `t1-256x10`), et retourne `configuredWeightsDirs`.

### Installeur Moteurs (`/api/engines/install/*`)
- **Routes** : `GET /status`, `GET /events` (SSE : `snapshot` initial, événements `job`, heartbeat `: ping` toutes les `25 s`), `POST /` (`202` ; `{ engineId, installDir?, lc0Weights?, lc0ReuseExistingBinary?, lc0UseRocm? }`), `POST /:engineId/cancel`.
- **4 moteurs supportés** :
  - `stockfish` : binaire précompilé release GitHub.
  - `rodent4` : archive `FinalRodent.7z` (livres & personnalités) + sources GitHub compilées via `make -jN`.
  - `rodent5` : release GitHub ou compilation Go + copie `.nnue` + `allOptions: true`.
  - `lc0` : réutilisation binaire ou compilation `v0.32.1` (`meson`/`ninja` en OpenBLAS CPU ou OpenCL/ROCm + ONNX-ROCm si détecté) + téléchargement des packs de poids (`maia`, `t1`, `t3`).
- Vérifie le binaire installé par handshake UCI, l'enregistre de façon non destructive dans `EngineStore`, et renseigne `BookStore` s'il est encore vide. Un seul job actif à la fois par `engineId`.

### Installeur Tablebases Syzygy (`/api/engines/syzygy/*`)
- **Routes** : `GET /status`, `POST /install` (`202` ; `{ packs?: ('3-4'|'5')[], targetDir? }`), `POST /cancel`, `POST /configure` (`{ targetDir }`).
- **Packs** : `3-4` (35 tables / 70 fichiers `.rtbw`+`.rtbz`, ~6,8 Mo) et `5` (110 tables / 220 fichiers, ~939 Mo), téléchargés depuis `tablebase.lichess.ovh` avec concurrence `3`, reprise incrémentale et rejet des réponses HTML ou `< 16` octets.
- Câble automatiquement `SyzygyPath` (sans écraser d'autres options) sur les moteurs `stockfish` ou disposant déjà d'une option `SyzygyPath`.

### Script d'installation portable Linux (`install.sh` & CLI `install-engines`)
- `./install.sh [--minimal|--cpu|--rocm] [--syzygy] [--no-system-deps] [--no-engines] [-y]` : détecte `apt`/`dnf`/`pacman`, installe les prérequis système et Node.js `>= 18`, lance `npm install` + `npm run build`, installe ROCm si demandé sur GPU AMD, puis délègue l'installation des moteurs à `npm run install-engines --workspace=server`.
- `server/src/cli/installEngines.ts` réutilise directement `EngineInstallerService` et `SyzygyInstallerService` (profils `minimal`, `cpu`, `rocm` ou `--engines <liste>` + `--syzygy`) pour télécharger, compiler, vérifier en UCI et enregistrer automatiquement les moteurs dans `data/engines.json` et `data/books.json`.

## 4. Cas Limites & Critères d'Acceptation

- Un moteur qui ne répond pas à `uci` dans les `10 s` (`8 s` en inspect) ou à `isready` dans les `10 s` (`30 s` Lc0) est tué (`SIGTERM` puis `SIGKILL`) et renvoie une erreur explicite.
- L'arrêt du client WS ne laisse aucun processus moteur orphelin.
- Une installation annulée via `/cancel` interrompt le téléchargement/compilation en cours et nettoie les fichiers `.part`/`.staging-*`.
- La configuration `POST /api/engines/syzygy/configure` rejette tout dossier inexistant ou interdit par `validateInstallDir`.
