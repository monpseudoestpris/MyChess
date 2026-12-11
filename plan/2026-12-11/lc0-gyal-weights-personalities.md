# Plan — Intégration Optionnelle des Poids Lc0 « Gyal » & Leela 9149

Créé le : 2026-12-11 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
- Intégrer les **6 modèles de poids Lc0** placés dans `/home/chabert/Games/Chess/Gyal/` sous forme de **6 personnalités officielles Lc0** :
  1. `tinygyal-200000.pb` → **Tiny Gyal** (*La Puce Espiègle*, 1000 Elo, ligue Café)
  2. `meangirl-swa-200000.pb` → **Mean Girl** (*La Chipie Piégeuse*, 1450 Elo, ligue Club)
  3. `weights_9149.pb` → **Leela 9149** (*La Pionnière de 2018*, 1750 Elo, ligue Tournoi)
  4. `badgyal-128x10-4096-swa-100000.pb` → **Bad Gyal (Rebelle)** (*La Bagarreuse Impulsive*, 1850 Elo, ligue Tournoi)
  5. `badgyal-128x10-swa-200000.pb` → **Bad Gyal (Furie)** (*La Duelliste Sans Pitié*, 2050 Elo, ligue Maître)
  6. `goodgyal-192x16-swa-200000.pb` → **Good Gyal** (*La Stratège Harmonieuse*, 2250 Elo, ligue Maître)
- **Intégration 100 % optionnelle et pilotée par l'interface** :
  - Aucun fichier de poids n'est copié/hardcodé dans le dépôt.
  - L'utilisateur peut charger (lier) un ou plusieurs dossiers de poids Lc0 supplémentaires directement depuis l'interface (**Moteurs UCI → Diagnostic Lc0** via le sélecteur de dossier existant) et les retirer à tout moment.
  - Chaque personnalité n'apparaît dans la Galerie et le Sélecteur que si un moteur `lc0` exécutable est présent **et** que son fichier `.pb` (ou `.pb.gz`) est trouvé dans les dossiers de poids actifs.
- **Critères de succès vérifiables** :
  - Sans dossier Gyal lié, les 6 nouvelles personnalités sont absentes de `/api/personalities/official` et de l'UI.
  - Une fois `/home/chabert/Games/Chess/Gyal/` ajouté dans l'interface, les 6 personnalités apparaissent immédiatement avec leur portrait studio `.webp`, jouent réellement via Lc0 avec résolution du `WeightsFile` `.pb`, et disparaissent si le dossier est retiré.
  - `npm run typecheck`, `npm test` (serveur & web) et `npm run build` verts.

## 2. Décisions Validées (One-Way Doors) & Deltas de Spécifications

### Décisions validées par l'utilisateur
1. **Collection dans la Galerie** : Regrouper les 6 nouvelles personnalités dans la collection technique existante `maia`, libellée **« Réseaux Lc0 »** dans l'interface (zéro casse de contrat).
2. **Budget de recherche UCI** : Champ optionnel `lc0Nodes?: number` : `1` nœud pour Maia 1100–1900 et Tiny Gyal, `8` nœuds pour Mean Girl, et recherche libre (temps de la partie) pour Bad Gyal (Rebelle), Bad Gyal (Furie), Good Gyal et Leela 9149.

### Spec Deltas (`specs/01-moteurs-uci-et-installeurs.md` & `specs/02-personnalites.md`)
- **ADDED (`specs/01-moteurs-uci-et-installeurs.md`)** :
  - `EngineConfig.weightsDirs?: string[]` (chemins absolus de dossiers supplémentaires de poids Lc0, persistés dans `data/engines.json`, max 10 dossiers, validés existants/dossiers sans `[\r\n\0]` sur `PATCH /api/engines/:id`).
  - `Lc0ProbeResult.configuredWeightsDirs?: string[]` pour afficher dans le Diagnostic Lc0 les dossiers liés manuellement et permettre leur ajout/retrait depuis l'UI.
- **MODIFIED (`specs/01-moteurs-uci-et-installeurs.md`)** :
  - La sonde Lc0 (`lc0Probe.ts`) et l'orchestrateur (`engineOrchestrator.ts`) reconnaissent les fichiers de poids `.pb` **et** `.pb.gz` dans `data/engines/lc0/weights`, `<binaryDir>/weights`, `dirname(WeightsFile)`, `~/.local/share/lc0` **et** `engine.weightsDirs`.
  - Pour une personnalité Lc0 avec `lc0Nodes` défini, `engine.go` envoie `go nodes <lc0Nodes>` ; sinon, il applique les paramètres `go` standards de la partie.
- **ADDED (`specs/02-personnalites.md`)** :
  - 6 nouvelles fiches officielles `dialect: 'lc0'` dans `server/src/personalities/gyalPersonalities.ts` (*Tiny Gyal*, *Mean Girl*, *Leela 9149*, *Bad Gyal (Rebelle)*, *Bad Gyal (Furie)*, *Good Gyal*), portant le registre officiel à **166 personnalités** (83 `rodent4`, 66 `rodent5`, 17 `lc0`).
  - Activation conditionnelle identique à Maia : exposées uniquement si un binaire `lc0` exécutable est configuré **et** que le fichier `weightFileName` (`.pb` ou `.pb.gz`, taille `> 0`) est présent dans l'un des dossiers scannés.
- **MODIFIED (`specs/02-personnalites.md`)** :
  - `findMaiaWeightFile` accepte désormais `^[a-z0-9._-]+\.pb(?:\.gz)?$` (et tolère la variante `.pb` ↔ `.pb.gz` si l'autre extension est présente).

## 3. Découpage & Suivi des Tranches
- [x] **T1 — Support `.pb`/`.pb.gz` & dossiers de poids Lc0 configurables (`shared/`, `server/`)**
  `[One-Way] · [Runtime] · [~220 lignes / 6 fichiers] · [Seams checked: Yes]`
  - `shared/src/uci.ts`, `shared/src/engineInstaller.ts`, `server/src/routes/apiRouter.ts`, `server/src/personalities/maiaPersonalities.ts`, `server/src/engines/lc0Probe.ts` + tests `lc0Probe.test.ts` & `maiaPersonalities.test.ts`.
- [x] **T2 — 6 personnalités officielles Gyal & Leela 9149 + recherche UCI calibrée (`shared/`, `server/`)**
  `[Two-Way] · [Runtime] · [~240 lignes / 5 fichiers] · [Seams checked: Yes]`
  - `shared/src/personality.ts`, `server/src/personalities/gyalPersonalities.ts`, `officialRegistry.ts`, `maiaPersonalities.ts`, `engineOrchestrator.ts` + tests `maiaPersonalities.test.ts`, `rodentCatalog.test.ts`.
- [x] **T3 — 6 portraits studio `.webp` (`480×600`) (`web/public/portraits/maia/`)**
  `[Two-Way] · [Static] · [6 assets] · [Seams checked: N/A]`
  - `tinygyal.webp`, `meangirl.webp`, `leela-9149.webp`, `badgyal-100k.webp`, `badgyal-200k.webp`, `goodgyal.webp`.
- [x] **T4 — Interface de chargement des dossiers de poids Lc0 & libellés Galerie (`web/`)**
  `[Two-Way] · [Runtime] · [~180 lignes / 5 fichiers] · [Seams checked: Yes]`
  - `web/src/services/apiClient.ts`, `web/src/components/engines/Lc0DiagnosticPanel.tsx`, `web/src/components/personality/{PersonalityBadges,PersonalityGalleryView,PersonalityPickerModal,PersonalityCard,PersonalityInspector}.tsx`.
- [x] **T5 — Fusion des Spec Deltas (`specs/`), `HANDOFF.md` & vérification complète**
  `[Two-Way] · [Static] · [~60 lignes / 3 fichiers] · [Seams checked: N/A]`
  - `specs/01-moteurs-uci-et-installeurs.md`, `specs/02-personnalites.md`, `HANDOFF.md`.

## 4. Journal de Preuves
- **T1–T2** (`shared/src/{uci,engineInstaller,personality}.ts`, `server/src/personalities/{gyalPersonalities,maiaPersonalities,officialRegistry}.ts`, `server/src/engines/lc0Probe.ts`, `server/src/match/engineOrchestrator.ts`, `server/src/routes/apiRouter.ts`, `server/tests/{lc0Probe,maiaPersonalities,rodentCatalog}.test.ts`) : `npm run typecheck` (`0` erreur) + `npm test --workspace=server` (`128/128` verts, dont tests `.pb`, `weightsDirs`, `go nodes 8` pour Mean Girl et recherche libre pour Bad Gyal).
- **T3** (`web/public/portraits/maia/{tinygyal,meangirl,leela-9149,badgyal-100k,badgyal-200k,goodgyal}.webp`) : 6 portraits studio `480×600` `.webp` (`19–40 Ko`) validés par `maiaPersonalities.test.ts` et `rodentCatalog.test.ts`.
- **T4–T5** (`web/src/services/apiClient.ts`, `web/src/components/engines/Lc0DiagnosticPanel.tsx`, `web/src/components/personality/*`, `specs/{01,02}*.md`, `HANDOFF.md`) : `npm test --workspace=web` (`151/151` verts) et `npm run build` vert (`built in 1.93s`).

## 5. Prochaine Tranche
Aucune — plan terminé.
