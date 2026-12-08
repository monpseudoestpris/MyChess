# Téléchargement & Installation des Moteurs (Stockfish, Rodent IV, Rodent V, Lc0)

Créé le : 2026-12-08 · Statut : TERMINÉ

## Demande & Objectif Vérifiable
Permettre, depuis un emplacement unique dans l'interface (**Moteurs UCI** → onglet **Installer**), de télécharger, installer et enregistrer automatiquement les 4 moteurs UCI officiels :
1. **Stockfish** (`https://stockfishchess.org/download/` → GitHub Releases `official-stockfish/Stockfish`, archive Linux universelle/x86-64/arm64).
2. **Rodent IV** (`http://www.pkoziol.cal24.pl/rodent/FinalRodent.7z` pour `books/` et `personalities/` + compilation native Linux depuis `https://github.com/nescitus/rodent-iv`, car `FinalRodent.7z` ne contient que les binaires Windows `.exe`).
3. **Rodent V** (`https://github.com/nescitus/Rodent-V` → release Linux précompilée si disponible sur GitHub Releases, sinon compilation native Go via `go build`, enregistré avec `allOptions: true`).
4. **Lc0 — Leela Chess Zero (`v0.32.1`) + réseaux neuronaux** :
   - Compilation native CPU (`git clone -b v0.32.1 --recurse-submodules https://github.com/LeelaChessZero/lc0.git`, `CFLAGS="-O3 -march=native" CXXFLAGS="-O3 -march=native"`, `./build.sh` via `meson`/`ninja`/`openblas`/`libdnnl`/`zlib`) sans `sudo` (binaire installé dans `<installDir>/lc0/lc0`, ou détection/réutilisation possible d'un `lc0` déjà installé).
   - Téléchargement sélectionnable des **poids `.pb.gz`** dans `<installDir>/lc0/weights/` :
     - **Pack Maia (1100–1900, 9 modèles humains)** : `maia-1100.pb.gz` … `maia-1900.pb.gz` (`https://github.com/CSSLab/maia-chess/raw/master/maia_weights/...`).
     - **T1 rapide CPU** : `t1-256x10-distilled-swa-2432500.pb.gz` (`https://storage.lczero.org/files/networks-contrib/...`).
     - **T3 Transformer fort** : `t3-512x15x16h-distill-swa-2767500.pb.gz` (`https://storage.lczero.org/files/networks-contrib/...`).
   - Enregistrement avec dialecte `lc0` et option par défaut `WeightsFile` pointant sur le premier réseau puissant/Maia installé ; exposition de `WeightsFile`, `Backend` et `NNCacheSize` dans **Options / Tester** pour changer de réseau en 1 clic.
   - Aucune exécution de `sudo` côté serveur : si un outil/bibliothèque de compilation manque (`meson`, `ninja`, `pkg-config`, `libopenblas-dev`, `libdnnl-dev`, `zlib1g-dev`), l'UI affiche la commande `sudo apt install ...` exacte à copier.

Critères de succès :
- Téléchargement sécurisé (liste blanche stricte d'hôtes, re-validation à chaque redirection, timeouts et limites de taille, extraction confinée anti Zip-Slip / anti symlink sortant, exécution sans shell).
- Vérification réelle du binaire installé via handshake UCI (`UciEngineProcess`) avant enregistrement dans `EngineStore`.
- Suivi de progression en temps réel (SSE), annulation propre, détection des prérequis système et journal technique repliable.
- `npm run typecheck`, `npm test` (tous tests existants + nouveaux tests unitaires/intégration sans appel réseau réel) et `npm run build` verts.

## Décisions Validées (One-Way Doors)
1. **Dossier d'installation par défaut** : `<dataDir>/engines/<moteur>` (`data/engines/{stockfish,rodent4,rodent5,lc0}`, ignoré par Git), modifiable via un sélecteur de dossier dans l'UI.
2. **Moteur du même dialecte déjà configuré** : mise à jour de `binaryPath`, `personalitiesDir` (et `WeightsFile` pour Lc0 si absent) sur l'entrée existante dans `engines.json` en conservant ses options UCI (`Threads`, `Hash`, etc.).
3. **Sécurité réseau & zéro `sudo`** :
   - Liste blanche stricte d'hôtes officiels : `api.github.com`, `github.com`, `raw.githubusercontent.com`, `objects.githubusercontent.com`, `release-assets.githubusercontent.com`, `codeload.github.com`, `storage.lczero.org` (HTTPS uniquement) ; `www.pkoziol.cal24.pl` (HTTP/HTTPS uniquement pour `FinalRodent.7z`). Aucune URL arbitraire acceptée depuis le client.
   - Zéro élévation de privilèges (`sudo`) depuis le backend Node : installation autonome en espace utilisateur et affichage d'une commande `apt` informative si une dépendance système manque.
4. **Dialecte `lc0`** : ajout rétrocompatible de `'lc0'` à `EngineDialect` (`shared/src/uci.ts`, `engineStore.ts`, `apiRouter.ts`, `EngineManagerModal.tsx`).

## Découpage & Suivi des Tranches
- [x] **T1 — Contrat partagé, dialecte `lc0` & catalogue des sources officielles (`shared/` + `server/`)**
  `[Two-Way] · [Static] · [~240 lines / 5 files] · [Seams checked: N/A]`
  - Types `shared/src/engineInstaller.ts` (`InstallableEngineId` incluant `'lc0'`, `Lc0WeightPackId`, `EngineInstallPhase`, `EngineInstallJob`, `EngineCatalogEntry`, `SystemToolStatus`, `EngineInstallerSnapshot`) + export `shared/src/index.ts`.
  - Ajout rétrocompatible de `'lc0'` dans `shared/src/uci.ts` et `detectDialect()` dans `server/src/storage/engineStore.ts`.
  - Module pur `server/src/engines/engineCatalog.ts` : définition des 4 moteurs + packs de poids Lc0 (Maia 1100–1900, T1, T3), sélection d'asset par plateforme/arch et liste blanche d'hôtes.
  - Tests `server/tests/engineCatalog.test.ts`.
- [x] **T2 — Téléchargement sécurisé, extraction confinée & détection des outils (`server/src/engines/safeDownload.ts` + `archiveExtractor.ts`)**
  `[One-Way] · [Runtime] · [~360 lines / 2 files] · [Seams checked: Yes]`
  - `safeDownload.ts` : `fetch` avec `redirect: 'manual'` (max 5 hops, contrôle d'hôte à chaque hop), timeouts explicites, borne 500 Mo (adaptée aux gros poids `.pb.gz`), progression et `AbortSignal`.
  - `archiveExtractor.ts` : extraction sans shell (`tar`, `unzip`, `7z`/`7za`) en staging isolé, contrôle anti Zip-Slip / anti symlink sortant, borne 600 Mo, promotion atomique, détection des outils & libs (`tar`, `unzip`, `7z`, `git`, `g++`, `make`, `go`, `meson`, `ninja`, `pkg-config`, `openblas`, `zlib`, `dnnl`).
  - Tests `server/tests/safeDownload.test.ts` et `server/tests/archiveExtractor.test.ts` (serveur local de test + archives synthétiques, cas SSRF/traversal).
- [x] **T3a — Orchestrateur d'installation & installateur Lc0 (`server/src/engines/engineInstaller.ts` + `lc0Installer.ts`)**
  `[Two-Way] · [Runtime] · [~450 lines / 2 files] · [Seams checked: Yes]`
  - `engineInstaller.ts` : installation Stockfish, Rodent IV (`FinalRodent.7z` + build C++ `nescitus/rodent-iv`), Rodent V (release Linux ou `go build`), vérification UCI via `UciEngineProcess`, enregistrement `EngineStore`, association `books/` (`BookStore`), annulation et bus SSE.
  - `lc0Installer.ts` : clone/build `v0.32.1` (`CFLAGS="-O3 -march=native" CXXFLAGS="-O3 -march=native"` sans shell) + téléchargement des packs de poids sélectionnés (Maia 1100–1900, T1, T3) avec reprise/skip des poids déjà présents et configuration de `WeightsFile`.
  - Tests `server/tests/engineInstaller.test.ts` (dépendances injectées + `fakeUciEngine.mjs`, zéro réseau).
- [x] **T3b — Routes REST/SSE & branchement serveur (`server/src/routes/engineInstallRoutes.ts` + `apiRouter.ts` + `index.ts`)**
  `[Two-Way] · [Runtime] · [~160 lines / 3 files] · [Seams checked: Yes]`
  - Routes `/api/engines/install/status` (`GET`), `/api/engines/install/events` (`GET` SSE), `/api/engines/install` (`POST` avec `{ engineId, installDir?, lc0Weights?, lc0SkipBuildIfPresent? }`), `/api/engines/install/:engineId/cancel` (`POST`).
  - Autorisation de `'lc0'` dans `VALID_DIALECTS` de `apiRouter.ts` + tests API dans `server/tests/api.test.ts`.
- [x] **T4 — Interface « Installer » dans `EngineManagerModal` (`web/`)**
  `[Two-Way] · [Runtime] · [~440 lines / 5 files] · [Seams checked: Yes]`
  - Client API (`apiClient.ts`) + hook `useEngineInstaller.ts` (SSE + rafraîchissement automatique `onChanged`).
  - Composant `EngineInstallerTab.tsx` + `EngineInstallerTab.module.css` (esthétique *Grand Cercle Contemporain* de `DESIGN.md`) intégré par onglets dans `EngineManagerModal.tsx` : sélecteur de dossier cible, 4 fiches (**Stockfish**, **Rodent IV**, **Rodent V**, **Lc0** avec cases à cocher des packs de poids Maia / T1 / T3 et commande `apt` informative si dépendance manquante), barre de progression, annulation, « Tout installer » et journal technique repliable.
  - Ajout de `'lc0'` dans `DIALECTS`/`DIALECT_LABEL` et de `weightsfile`/`backend`/`nncachesize` dans `COMMON_OPTIONS` de `EngineManagerModal.tsx`.
  - Tests `web/tests/engineInstallerUi.test.ts` + vérification globale (`typecheck`, `test`, `build`).

## Journal de Preuves
- **T1–T4 vérifiées ensemble** :
  - Fichiers créés : `shared/src/engineInstaller.ts`, `server/src/engines/engineCatalog.ts`, `server/src/engines/safeDownload.ts`, `server/src/engines/archiveExtractor.ts`, `server/src/engines/lc0Installer.ts`, `server/src/engines/engineInstaller.ts`, `server/src/routes/engineInstallRoutes.ts`, `web/src/state/useEngineInstaller.ts`, `web/src/components/engines/EngineInstallerTab.tsx`, `web/src/components/engines/EngineInstallerTab.module.css`.
  - Fichiers modifiés : `shared/src/uci.ts`, `shared/src/index.ts`, `server/src/storage/engineStore.ts`, `server/src/routes/apiRouter.ts`, `web/src/services/apiClient.ts`, `web/src/components/engines/EngineManagerModal.tsx`.
  - Tests créés : `server/tests/engineCatalog.test.ts` (5), `server/tests/safeDownload.test.ts` (5), `server/tests/archiveExtractor.test.ts` (5), `server/tests/engineInstaller.test.ts` (4), `server/tests/engineInstallRoutes.test.ts` (3), `web/tests/engineInstallerUi.test.ts` (3).
  - Commandes : `npm run typecheck` (0 erreur), `npm test` (102 serveur + 116 web = 218/218 verts), `npm run build` (vert en 1,71 s).

## Prochaine Tranche
Aucune — plan terminé.
