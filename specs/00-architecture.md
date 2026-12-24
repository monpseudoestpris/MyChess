# 00 — Architecture, Flux de Données & Sécurité

> Source de vérité brownfield capturée depuis la base de code existante (`package.json`, `server/`, `shared/`, `web/`, `launch.sh`).

## 1. Stack & Organisation Monorepo

- **Workspaces npm** (`package.json`, `"type": "module"`) :
  - `shared/` : types TypeScript et logique pure partagée (UCI, protocole WS, personnalités & codec, Elo FIDE, bases, puzzles, bilan Stockfish, SRS, installeurs, thèmes).
  - `server/` : API REST Express (`^4.19.2`), serveur WebSocket `ws` (`^8.17.0`), orchestration de processus moteurs UCI, lecteur `.si5`/`.si4`/`.pgn`, streaming puzzles `.csv.zst`, installeurs moteurs/Syzygy. Exécuté via `tsx` (`^4.11.0`).
  - `web/` : SPA React `18.3.1` + Vite `5.2.12` + Three.js `0.165.0` + `chess.js` (`^1.0.0-beta.8`).
  - `tools/` : scripts utilitaires (`build-openings.mjs`, `random-engine.sh`, `randomUciEngine.mjs`, `install-lc0-rocm.sh`).
- **Runtime & tests** : Node.js `>= 18`, TypeScript `^5.4.5`, Vitest `^1.6.0` (`environment: "node"`).
- **Lancement local & réseau local (LAN)** (`launch.sh`, `server/src/index.ts`) :
  - Par défaut (local) : backend `http://127.0.0.1:3101` (`tsx src/index.ts [--port 3101] [--data <dossier>]`) + frontend dev Vite `http://127.0.0.1:5173` (proxy `/api` et `/ws`). Arrêt propre `SIGINT`/`SIGTERM`.
  - Mode LAN (`./launch.sh --lan [--port N] [--pin [CODE]] [--allow-host H]`) : serveur Express unique sur `0.0.0.0:$PORT` servant le build statique `web/dist` (fallback SPA) + `/api` + `/ws`, avec affichage des URLs IPv4 locales (`listLanAddresses`). L'option `--lan --dev` permet aussi Vite dev sur `0.0.0.0:5173`.
  - `launch.sh` nettoie uniquement les anciens processus appartenant au dépôt et refuse de tuer un processus tiers occupant les ports cibles.

## 2. Flux de Données & Canaux

```mermaid
flowchart LR
  UI["SPA React (web/)"] -- "HTTP JSON (/api/*)" --> API["Express Router (server/)"]
  UI -- "WebSocket (/ws)" --> WS["wsServer + EngineOrchestrator + GameReviewer"]
  UI -- "SSE (/api/engines/install/events)" --> INST["EngineInstallerService"]
  API --> STORES["Stores JSON (data/*.json)"]
  API --> DB["Scid5 / Scid4 / PGN / Lichess CSV.ZST"]
  WS -- "stdin/stdout UCI (spawn shell:false)" --> UCI["Stockfish / Rodent IV-V / Lc0"]
  INST -- "HTTPS allowlist" --> EXT["GitHub / Lc0 / Lichess / Rodent"]
```

- **Persistance locale (`data/`)** :
  - `engines.json` (`EngineStore`), `profile.json` (`ProfileStore`), `puzzles.json` (`PuzzleStore`), `books.json` (`BookStore`), `databases.json` (`GameDbStore`), `srs.json` (`SrsStore`, écriture atomique `.tmp` → `renameSync`), `opening-studies.json` (`OpeningStudyStore`, écriture atomique `.tmp` → `renameSync`), `ai.json` (`AiConfigStore`, optionnel, écriture atomique + `chmod 0600`).
  - `data/personalities/<dialect>/` (Atelier Sur-Mesure), `data/engines/<engineId>/` (binaires installés + poids `lc0/weights/`), `data/syzygy/` (tablebases `.rtbw`/`.rtbz`).
- **Persistance client (`localStorage`)** : 20 clés de préférences UI et progression pédagogique (`mychess.*`, plus `rcg.sound.muted` pour le son).

## 3. Invariants Techniques & Sécurité

- **Exposition locale par défaut & garde réseau LAN (`server/src/security/networkGuard.ts`)** :
  - En mode `local` (défaut) : serveur lié à `127.0.0.1`, en-tête `x-powered-by` désactivé ; `Host` et `Origin` doivent matcher `127.0.0.1` ou `localhost` (sinon `403` / refus WS).
  - En mode `lan` (`--lan` / `--host 0.0.0.0`) : `Host` doit être loopback, IP privée RFC 1918 (`10/8`, `172.16/12`, `192.168/16`), IPv6 ULA (`fc00::/7`), mDNS (`*.local`) ou dans `--allow-host` (IPs publiques et `169.254/16` rejetées) ; si `Origin` est présent, correspondance stricte `Same-Origin` avec `Host`.
  - Protection PIN facultative (`--pin [CODE]`) : comparaison `timingSafeEqual`, rate-limit 5 échecs / IP → 60 s (`429`), session en cookie `mychess_pin` (`HttpOnly; SameSite=Strict`) vérifiée sur `/api/*` (hors `/api/auth/status` et `/api/auth/unlock`), SSE et `/ws`, avec écran de déverrouillage `PinGate` (`web/src/components/auth/PinGateModal.tsx`).
- **Exécution de processus sans shell** :
  - Tous les moteurs UCI, extracteurs d'archives, compilateurs et `zstd` sont lancés via `spawn(..., { shell: false })` ou `execFileSync`.
  - Binaires moteurs validés par `assertExecutable` (`pathGuard.ts`) : chemin absolu, fichier régulier, bit `X_OK`.
- **Sanitisation UCI** :
  - `sanitizeUciCommand` rejette `[\r\n\0]` et les lignes `> 4096` caractères.
  - `buildPositionCommand` valide FEN et coups par regex strictes ; `buildGoCommand` exige des nombres finis `>= 0`.
  - Noms/valeurs d'options (`setOption`, `parseOptionsRecord`) et `args` à l'ajout (`EngineStore.add`) rejettent `[\r\n\0]` et le mot-clé `\bvalue\b` dans le nom.
- **Confinement fichiers & navigation FS** :
  - `resolveInRoots` (`pathGuard.ts`) : rejette `\0`, traversal (`basename(f) !== f`), extensions hors `{.txt, .ini}`, et symlinks sortants (`realpathSync`). Taille max texte : `256 KiB`.
  - `/api/fs/list` et l'ouverture de bases filtrent les fichiers cachés (`.`) ainsi que les fichiers de clés privées, d'environnement et d'identifiants sensibles (voir filtre dédié dans `apiRouter.ts` et `databaseCommon.ts`).
  - `validateInstallDir` (`archiveExtractor.ts`) interdit les racines système (`/`, `/bin`, `/boot`, `/dev`, `/etc`, `/lib`, `/lib64`, `/proc`, `/root`, `/run`, `/sbin`, `/sys`, `/usr`, `/var`).
  - Extraction d'archives en dossier `.staging-<uuid>` suivie d'un audit anti symlink-escape et plafond `600 MiB`.
- **Téléchargements sortants & anti-SSRF (`engineCatalog.ts`, `safeDownload.ts`)** :
  - Liste blanche stricte d'hôtes HTTPS (`api.github.com`, `github.com`, `raw.githubusercontent.com`, `objects.githubusercontent.com`, `release-assets.githubusercontent.com`, `codeload.github.com`, `storage.lczero.org`, `tablebase.lichess.ovh`) + 1 exception exacte HTTP/HTTPS (`www.pkoziol.cal24.pl/rodent/FinalRodent.7z`).
  - Redirections gérées en `redirect: 'manual'` avec re-validation à chaque saut (`MAX_REDIRECTS = 5`), refus d'identifiants URL et de ports hors `80`/`443`, écriture atomique `.part` → `renameSync`.
  - **Client Vertex AI optionnel (`server/src/ai/`)** : canal HTTPS sortant vers Google Vertex AI (`@google/genai`) activé uniquement si configuré (ADC `gcloud` / compte de service ou clé API) et sollicité ; timeouts explicites (`10 s` test / `15–25 s` requêtes) et anti-flood (`20 req / 60 s`).
- **Bornes de taille & timeouts** :
  - HTTP JSON `300 KiB`, WS `64 KiB`, personnalité inline `32 KiB`, PGN enregistré `16 KiB`, ligne stdout UCI `256 KiB`, téléchargement `500 MiB`, JSON distant `5 MiB`, fichier Syzygy `32 MiB`.
  - Timeouts : handshake UCI `10 s` (`8 s` inspect/probe), `isReady` `10 s` (`30 s` Lc0), `quit` `1,5 s` SIGTERM / `3 s` SIGKILL, headers HTTP `20 s`, transfert `300 s`, compilation `ninja` Lc0 `900 s`.
- **Gestion d'erreurs HTTP (`apiRouter.ts`)** : `PathGuardError` et `Error` métier renvoient `400 { error }` ; `TypeError`/`ReferenceError` renvoient `500 { error }`.

## 4. Critères d'Acceptation Vérifiables

- Toute requête HTTP vers `/api/*` ou upgrade `/ws` avec `Host` ou `Origin` externe (non `localhost`/`127.0.0.1`) est rejetée (`403` / refus WS).
- Toute tentative de lecture/écriture de personnalité hors racine, par traversal (`../`), symlink sortant, extension autre que `.txt`/`.ini` ou taille `> 256 KiB` échoue avec `400`.
- Tout téléchargement dont l'URL initiale ou une redirection pointe hors liste blanche est immédiatement interrompu.
- `npm run typecheck`, `npm test` et `npm run build` constituent la porte de validation du monorepo.
