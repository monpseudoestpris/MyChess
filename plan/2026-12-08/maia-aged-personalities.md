# Personnalités Maia (Lc0) à différents âges (1100–1900 Elo)

Créé le : 2026-12-08 · Statut : TERMINÉ

## Demande & Objectif Vérifiable
Ajouter **9 personnalités officielles Maia** (une par modèle `maia-1100.pb.gz` … `maia-1900.pb.gz`), représentant **Maia à différents âges** (de 8 ans à 54 ans), affichées et jouables **uniquement si Lc0 est installé/exécutable (`up`) et que le fichier `maia-<elo>.pb.gz` correspondant est présent sur disque**.

Critères de succès :
- 9 fiches officielles (`maia-1100` … `maia-1900`, `dialect: 'lc0'`, `collection: 'maia'`, `weightFileName: 'maia-<elo>.pb.gz'`) avec biographies, citations, ouvertures favorites reconnues par `openingRepertoire.ts` et 9 portraits studio `.webp` (`480×600`) dans `web/public/portraits/maia/`.
- Détection dynamique côté serveur (`resolveMaiaWeightPath` + `isEngineBinaryUp`) : `/api/personalities/official` n'expose chaque personnalité Maia que si un moteur `lc0` configuré est exécutable et si son fichier `maia-<elo>.pb.gz` existe (dans `data/engines/lc0/weights/`, `<binaryDir>/weights/`, `dirname(WeightsFile)` ou `~/.local/share/lc0/`).
- Exécution réelle côté `EngineOrchestrator` : chargement automatique de `WeightsFile` vers le bon `maia-<elo>.pb.gz` pour la personnalité Maia sélectionnée.
- Intégration UI (`PersonalityGalleryView`, `PersonalityPickerModal`, `PersonalityCard`, `PersonalityInspector`, `App.tsx`) : collection **Maia**, dialecte **Lc0**, rechargement automatique du catalogue officiel dès que les moteurs changent (après installation de Lc0/Maia).
- `npm run typecheck`, `npm test` et `npm run build` verts.

## Décisions Validées (One-Way Doors)
- Tous les ajouts sont rétrocompatibles (Two-Way Doors) : extension de `OfficialPersonalityMeta['dialect']` (`'rodent4' | 'rodent5' | 'lc0'`), `collection` (`'maia'`) et champ optionnel `weightFileName`.

## Découpage & Suivi des Tranches
- [x] **T1 — Contrats, 9 personnalités Maia & détection dynamique (`shared/` + `server/src/personalities/`)**
  `[Two-Way] · [Static] · [~320 lines / 5 files] · [Seams checked: Yes]`
- [x] **T2 — Portraits studio `.webp` des 9 âges de Maia (`web/public/portraits/maia/`)**
  `[Two-Way] · [Static] · [9 assets] · [Seams checked: N/A]`
- [x] **T3 — Orchestrateur Lc0 (`WeightsFile` dynamique), API conditionnelle & tests serveur (`server/`)**
  `[Two-Way] · [Runtime] · [~220 lines / 5 files] · [Seams checked: Yes]`
- [x] **T4 — Filtres Maia/Lc0 dans la Galerie & le Sélecteur d'adversaire + vérif globale (`web/`)**
  `[Two-Way] · [Runtime] · [~160 lines / 6 files] · [Seams checked: Yes]`

## Journal de Preuves
- **T1–T4 vérifiées ensemble** :
  - Fichiers créés : `server/src/personalities/maiaPersonalities.ts`, `server/tests/maiaPersonalities.test.ts`, 9 portraits studio `480×600` `.webp` dans `web/public/portraits/maia/maia-{1100..1900}.webp`.
  - Fichiers modifiés : `shared/src/personality.ts`, `server/src/personalities/officialRegistry.ts`, `server/src/personalities/personalityRepository.ts`, `server/src/match/engineOrchestrator.ts`, `server/src/ws/wsServer.ts`, `server/src/routes/apiRouter.ts`, `server/tests/rodentCatalog.test.ts`, `web/src/services/apiClient.ts`, `web/src/state/useChessApp.ts`, `web/src/components/personality/{PersonalityBadges.ts,PersonalityCard.tsx,PersonalityInspector.tsx,PersonalityGalleryView.tsx,PersonalityPickerModal.tsx}`.
  - Commandes : `npm run typecheck` (0 erreur), `npm test` (105 serveur + 116 web = 221/221 verts), `npm run build` (vert en 1,81 s).

## Prochaine Tranche
Aucune — plan terminé.
