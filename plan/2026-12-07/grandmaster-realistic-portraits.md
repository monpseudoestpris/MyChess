# Plan — Portraits Réalistes & Fiches Officielles des 26 Grands Maîtres (Rodent IV & V)

Statut : TERMINÉ
Date : 2026-12-07

## Tranches d'exécution
- [x] **T1 — Modèle & Registre des 26 Grands Maîtres** : `collection` dans `shared/src/personality.ts`, création de `server/src/personalities/grandmasterPersonalities.ts` (`22` Rodent IV + `4` Rodent V), fusion dans `officialRegistry.ts`, déduplication/exposition dans `personalityRepository.ts`.
- [x] **T2 — 24 portraits photographiques réalistes `.webp`** : 6 planches contact 2×2 en 2 vagues via `image-generator`, découpe `480×600` dans `web/public/portraits/gm/*.webp`, contrôle visuel.
- [x] **T3 — Interface Galerie, Sélecteur & Cartes** : filtre de collection (`Tous`, `Grands Maîtres`, `Le Cercle`) dans `PersonalityGalleryView.tsx` & `PersonalityPickerModal.tsx`, badge `Grand Maître` dans `PersonalityCard.tsx` & `PersonalityInspector.tsx`.
- [x] **T4 — Tests, Build & Vérification Navigateur** : `rodentCatalog.test.ts`, `api.test.ts`, `npm run typecheck && npm test && npm run build`, contrôle navigateur sur `127.0.0.1:5179`, `README.md`, `HANDOFF.md` et clôture.
