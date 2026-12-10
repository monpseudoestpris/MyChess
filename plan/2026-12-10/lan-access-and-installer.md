# Plan — Accès Réseau Local (LAN) & Script d'Installation Portable

Créé le : 2026-12-10 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
- Rendre **MyChess** lançable sur le réseau local (LAN) pour être utilisé depuis d'autres machines dans le navigateur, sur un port unique (Express sert `web/dist` + `/api` + `/ws`), tout en conservant `127.0.0.1` par défaut.
- Protéger le mode LAN par filtrage d'hôtes privés (RFC 1918, loopback, `*.local`, `--allow-host`) + contrôle `Same-Origin` strict, avec option `--pin` facultative (cookie `HttpOnly; SameSite=Strict`).
- Fournir un script d'installation portable Linux (`install.sh`) avec profils (`--minimal`, `--cpu`, `--rocm`, `--syzygy`) et un CLI headless réutilisant `EngineInstallerService` et `SyzygyInstallerService`.

## 2. Décisions Validées (One-Way Doors)
- **Sécurité LAN** : LAN de confiance (IP privées RFC 1918 + `Same-Origin`) avec option `--pin` facultative.
- **OS cibles** : Linux (Debian/Ubuntu prioritaire, détection auto `apt` / `dnf` / `pacman`).
- **Périmètre `install.sh`** : Complet avec profils (`--minimal`, `--cpu`, `--rocm`, `--syzygy`), mode interactif ou `--non-interactive`, et auto-configuration `data/engines.json` & `data/books.json`.

## 3. Découpage & Suivi des Tranches
- [x] **T1 — Garde réseau LAN, PIN optionnel & service statique `web/dist` (`server/`)**
  `[Two-Way] · [Runtime] · [~240 lignes / 5 fichiers] · [Seams checked: Yes]`
- [x] **T2 — Écran PIN frontend optionnel (`web/`) & lanceur LAN (`launch.sh`)**
  `[Two-Way] · [Runtime] · [~170 lignes / 5 fichiers] · [Seams checked: Yes]`
- [x] **T3 — CLI headless d'installation moteurs (`server/src/cli/installEngines.ts`) & `install.sh`**
  `[Two-Way] · [Runtime] · [~320 lignes / 4 fichiers] · [Seams checked: Yes]`
- [x] **T4 — Spécifications (`specs/`), `README.md` et `HANDOFF.md`**
  `[Two-Way] · [Static] · [~80 lignes / 4 fichiers] · [Seams checked: N/A]`

## 4. Journal de Preuves
- **T1** (`networkGuard.ts`, `apiRouter.ts`, `wsServer.ts`, `index.ts`, `networkGuard.test.ts`) : `npm run typecheck --workspace=server` + `vitest run tests/networkGuard.test.ts tests/api.test.ts` → `19/19` verts.
- **T2** (`apiClient.ts`, `PinGateModal.tsx`, `PinGateModal.module.css`, `main.tsx`, `launch.sh`) : `bash -n launch.sh`, `./launch.sh --help`, `npm run typecheck --workspace=web`, `npm run build` → verts.
- **T3** (`installEngines.ts`, `server/package.json`, `install.sh`, `installEnginesCli.test.ts`) : `bash -n install.sh`, `./install.sh --help`, `npm run install-engines --workspace=server -- --help`, `vitest run tests/installEnginesCli.test.ts` → verts.
- **T4 & Validation globale** (`specs/00-architecture.md`, `specs/01-moteurs-uci-et-installeurs.md`, `README.md`, `HANDOFF.md`) : `npm run typecheck` (`0` erreur), `npm test --workspace=server` (`125/125` verts), `npm test --workspace=web` (`151/151` verts), `npm run build` vert, `bash -n launch.sh && bash -n install.sh` vert.

## 5. Prochaine Tranche
Aucune — plan terminé.
