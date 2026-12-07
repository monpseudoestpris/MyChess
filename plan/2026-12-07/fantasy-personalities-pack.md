# Plan : 12 Personnalités Fantasy & Sci-Fi Légendaires (Rodent IV & V)

Créé le : 2026-12-07 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
Ajouter **12 personnalités Fantasy/Sci-Fi** (`collection: 'fantasy'`) avec des paramètres Rodent IV/V taillés sur mesure pour refléter fidèlement leur caractère sur l'échiquier, leurs ouvertures favorites, des bios/citations en français, des fichiers `.txt` officiels, des portraits studio `480×600` `.webp` et un filtre/badge **Fantasy** dans l'UI :
- **Rodent IV (6)** : Sauron (2480), Gandalf le Gris (2280), Aragorn (2120), Kaladin Stormblessed (1940), Geralt de Riv (1860), Tyrion Lannister (1580).
- **Rodent V (6)** : Rand al'Thor (2520), Dark Vador (2420), Maître Yoda (2360), Anomander Rake (2320), Dalinar Kholin (2220), Kvothe (1790).
- **Critères vérifiables** : `npm run typecheck`, `npm test` (133 personnalités officielles uniques, 100 % des options UCI valides, 100 % des ouvertures couvertes, 12 portraits `.webp > 4 Ko`) et `npm run build` verts.

## 2. Décisions Validées (One-Way Doors)
- Aucun One-Way Door : extension additive de `collection` (`'fantasy'`) et du registre officiel.

## 3. Découpage & Suivi des Tranches
- [x] **T1 — Spécifications `fantasyPersonalities.ts`, Registre & Fichiers `.txt`**
  `[Two-Way] · [Runtime] · [~420 lines / 4 files] · [Seams checked: Yes]`
- [x] **T2 — 12 Portraits Studio `.webp` (`480×600`) & Filtres/Badges UI Fantasy**
  `[Two-Way] · [Runtime] · [~60 lines / 4 UI files + 12 assets] · [Seams checked: Yes]`
- [x] **T3 — Tests (`rodentCatalog.test.ts`, `api.test.ts`, `openingRepertoire.test.ts`), Build & Handoff**
  `[Two-Way] · [Runtime] · [~30 lines / 3 test files] · [Seams checked: Yes]`

## 4. Journal de Preuves
- **T1–T3** :
  - Nouveaux fichiers : `server/src/personalities/fantasyPersonalities.ts`, 12 fichiers `data/personalities/{rodent4,rodent5}/fantasy-*.txt`, 12 portraits studio `480×600` `web/public/portraits/fantasy/*.webp`.
  - Fichiers modifiés : `shared/src/personality.ts`, `server/src/personalities/officialRegistry.ts`, `web/src/components/personality/{PersonalityCard,PersonalityInspector,PersonalityGalleryView,PersonalityPickerModal}.tsx`, `server/tests/{rodentCatalog,api,openingRepertoire}.test.ts`.
  - Vérifications exécutées : `npm run typecheck` (vert), `npm test` (79 serveur + 103 web = 182/182), `npm run build` (`vite build` 1.64s).

## 5. Prochaine Tranche
Aucune — plan terminé.
