# 32 Personnalités Historiques & Célébrités (Rodent IV & V)

Créé le : 2026-12-07 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
Ajouter aux moteurs Rodent IV et Rodent V une collection **`Célébrités`** (`collection: 'celebrity'`) de **32 personnages historiques célèbres** (scientifiques, écrivains/philosophes, politiques/dirigeants, artistes/stars) dont la pratique échiquéenne ou le lien historique aux échecs est documenté :
- 16 personnalités Rodent IV + 16 personnalités Rodent V (`120` personnalités officielles au total),
- Elos calibrés (`1160` à `2180`) et options UCI conformes à `RODENT_CATALOG`,
- 32 fichiers `.txt` générés dans `data/personalities/rodent4/` et `data/personalities/rodent5/`,
- 32 portraits `.webp` (`480×600`) dans `web/public/portraits/celebrities/`,
- filtres et badges `Célébrités` dans la galerie, la modale de sélection, les cartes et l'inspecteur,
- tests, `typecheck`, `build` et documentation à jour.

## 2. Décisions Validées (One-Way Doors)
- Nouvelle collection éditoriale `'celebrity'` distincte de `'grandmaster'` et `'cercle'`.
- Préfixe d'identifiants `hist-r4-<slug>` / `hist-r5-<slug>` et fichiers `hist-<slug>.txt`.

## 3. Découpage & Suivi des Tranches
- [x] **T1** — Modèle, Registre des 32 Célébrités & fichiers UCI `.txt` (`shared/src/personality.ts`, `server/src/personalities/celebrityPersonalities.ts`, `server/src/personalities/officialRegistry.ts`, 32 `.txt`).
  `[Two-Way] · [Static] · [~480 lines / 3 files + 32 data .txt] · [Seams checked: Yes]`
- [x] **T2** — 32 portraits réalistes `.webp` (`web/public/portraits/celebrities/*.webp` via 8 planches 2×2 `image-generator` + découpe PIL `480×600`).
  `[Two-Way] · [Static] · [32 assets .webp / 0 code files] · [Seams checked: N/A]`
- [x] **T3** — Interface Galerie, Sélecteur & Badges `Célébrités` (`PersonalityGalleryView.tsx`, `PersonalityPickerModal.tsx`, `PersonalityCard.tsx`, `PersonalityInspector.tsx`).
  `[Two-Way] · [Runtime] · [~70 lines / 4 files] · [Seams checked: Yes]`
- [x] **T4** — Tests, Vérification Complète & Clôture (`rodentCatalog.test.ts`, `api.test.ts`, `typecheck`, `test`, `build`, `HANDOFF.md`).
  `[Two-Way] · [Runtime] · [~45 lines / 4 files] · [Seams checked: Yes]`

## 4. Journal de Preuves
- **T1** :
  - Fichiers : `shared/src/personality.ts`, `server/src/personalities/celebrityPersonalities.ts`, `server/src/personalities/officialRegistry.ts`, 16 fichiers `data/personalities/rodent4/hist-*.txt` et 16 fichiers `data/personalities/rodent5/hist-*.txt`.
  - Commandes : génération 32 fichiers + `npm run typecheck` → 0 erreur TS sur `shared`, `server`, `web`.
- **T2** :
  - 8 planches contact 2×2 générées via `image-generator` et contrôlées visuellement, découpées en 32 portraits `.webp` (`480×600`, 15–47 Ko) dans `web/public/portraits/celebrities/`.
- **T3** :
  - Fichiers : `web/src/components/personality/PersonalityGalleryView.tsx`, `PersonalityPickerModal.tsx`, `PersonalityCard.tsx`, `PersonalityInspector.tsx`.
- **T4** :
  - Fichiers : `server/tests/rodentCatalog.test.ts`, `server/tests/api.test.ts`, `HANDOFF.md`.
  - Commandes : `npm run typecheck && npm run build && npm test` → 0 erreur TS, build Vite OK (`dist/assets/index-CLXhH3GW.js`, 174 modules), 11 fichiers / 58 tests serveur + 14 fichiers / 73 tests web = 131/131 tests verts.

## 5. Prochaine Tranche
Aucune (plan terminé).
