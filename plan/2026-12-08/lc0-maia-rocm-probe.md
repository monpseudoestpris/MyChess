# Test & Détection Auto Lc0 / Maia / ROCm + Prise en compte à l'installation

Créé le : 2026-12-08 · Statut : TERMINÉ

## Demande & Objectif Vérifiable
Ajouter un test/diagnostic complet pour savoir si **Lc0** et **Maia** (1100–1900) sont installés et si **ROCm (GPU AMD)** est présent/actif, avec **détection automatique** au démarrage et dans la modale **Moteurs**, ainsi que la **prise en compte de ROCm** lors de l'installation et de la configuration UCI (`Backend`).

## Décisions Validées (One-Way Doors)
- Rétrocompatible (Two-Way Door) : nouveaux endpoints `POST /api/engines/detect-lc0` et `GET /api/engines/lc0/probe`, champs optionnels sur `SystemToolStatus` et `StartEngineInstallRequest`.

## Découpage & Suivi des Tranches
- [x] **T1 — Contrats partagés & sonde `lc0Probe.ts` (UCI + ROCm + Maia + détection auto)**
  `[Two-Way] · [Runtime] · [~220 lines / 3 files] · [Seams checked: Yes]`
- [x] **T2 — Prise en compte ROCm à l'installation, routes API & tests serveur**
  `[Two-Way] · [Runtime] · [~160 lines / 4 files] · [Seams checked: Yes]`
- [x] **T3 — Encart Diagnostic Lc0/Maia/ROCm dans `EngineManagerModal` + détection auto au démarrage (`web/`)**
  `[Two-Way] · [Runtime] · [~190 lines / 5 files] · [Seams checked: Yes]`

## Journal de Preuves
- **T1–T3 vérifiées ensemble** :
  - Fichiers créés : `server/src/engines/lc0Probe.ts`, `server/tests/lc0Probe.test.ts`, `web/src/components/engines/Lc0DiagnosticPanel.tsx`.
  - Fichiers modifiés : `shared/src/engineInstaller.ts`, `server/src/engines/archiveExtractor.ts`, `server/src/engines/lc0Installer.ts`, `server/src/engines/engineInstaller.ts`, `server/src/routes/engineInstallRoutes.ts`, `server/src/routes/apiRouter.ts`, `web/src/services/apiClient.ts`, `web/src/state/useChessApp.ts`, `web/src/state/useEngineInstaller.ts`, `web/src/components/engines/EngineInstallerTab.tsx`, `web/src/components/engines/EngineInstallerTab.module.css`, `web/src/components/engines/EngineManagerModal.tsx`.
  - Commandes : `npm run typecheck` (0 erreur), `npm test` (107 serveur + 116 web = 223/223 verts), `npm run build` (vert en 1,70 s).

## Prochaine Tranche
Aucune — plan terminé.
