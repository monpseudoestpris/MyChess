# Plan — Commentaire IA & Stockfish des Ouvertures (« Mes Études »)

Créé le : 2026-12-24 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
Permettre de travailler n'importe quelle ligne d'ouverture dans **Apprendre → Ouvertures** (issue du catalogue ECO ou définie librement sur l'échiquier / par PGN) avec une **explication textuelle structurée de chaque coup**, ancrée sur **Stockfish `MultiPV 3` + `WDL`** et rédigée par le **Prof IA (Vertex AI)** :
- **Lot initial sur la ligne principale** : Stockfish évalue chaque demi-coup (~400 ms/pli, `MultiPV 3`), puis Vertex AI rédige en une passe une synthèse globale de la ligne et une fiche structurée par coup (*Idée principale*, *Plan de milieu de jeu*, *Menaces & pièges*).
- **Exploration à la demande des variantes & déviations** : à chaque pli, affichage combiné des continuations ECO, des fréquences humaines `.si5` (si une base est active) et des alternatives/pièges Stockfish `MultiPV 3`, plus possibilité de **jouer un coup libre sur le plateau** (« et si on joue X ? ») pour déclencher une évaluation Stockfish + commentaire IA ciblé sur cette déviation.
- **Persistance locale « Mes études »** (`data/opening-studies.json`) : sauvegarde automatique de la ligne principale et de toutes les branches explorées, chargement instantané ultérieur sans relancer Stockfish ni Vertex AI, et bouton **Régénérer**.

## 2. Décisions Validées (One-Way Doors & Arbitrages `/grill-me`)
1. **Point d'entrée** : Intégré dans `Apprendre → Ouvertures` (catalogue ECO existant + **Saisie libre** directement sur l'échiquier ou collage PGN/SAN).
2. **Rythme Stockfish + IA** : **Hybride** — pré-analyse complète de la ligne principale en un lot, puis analyse à la demande sur chaque variante/déviation cliquée ou jouée.
3. **Sources de variantes** : **Combinées** — ECO + fréquences humaines `.si5` (optionnel) + Stockfish `MultiPV 3` + coup libre sur le plateau.
4. **Persistance** : **Store JSON atomique** `data/opening-studies.json` avec liste *Mes études* (sans cache caché opaque), chargement instantané par empreinte `(lineUci, side)` et bouton **Régénérer**.
5. **Contenu pédagogique** : **Fiche épurée et structurée** uniquement (synthèse globale de la ligne + par coup : idée principale, plan de milieu de jeu, menaces/pièges ancrés sur Stockfish). Pas de TTS dédié, pas de sélecteur GM supplémentaire, pas d'édition manuelle ni d'export SRS dans cette itération.
6. **Profondeur & ton** : **Équilibré** — Stockfish `~400 ms/pli` (`MultiPV 3`, `WDL` actif), explications concises (2–4 phrases par coup, niveau club 1200–2000 Elo).

## 3. Deltas de Spécification

### 3.1 `specs/06-apprendre-et-srs.md` (§5 — Ouvertures)

#### ADDED
- **Mode « Saisie libre / PGN » dans `Apprendre → Ouvertures`** :
  - L'utilisateur peut définir une ligne personnalisée en dehors du catalogue ECO : (a) en jouant directement une suite de coups légaux sur l'échiquier (`1..24` demi-coups max), ou (b) en collant un texte PGN/SAN (supportant la notation anglaise `N/B/R/Q/K` et française `C/F/T/D/R`, numéros de coups et commentaires `{...}` ignorés).
  - La ligne personnalisée détecte automatiquement son code/nom ECO le plus précis via `detectOpening` si elle recoupe la théorie, ou prend un titre par défaut (`Ligne personnalisée · 1. e4 …`).
  - Cas limites : PGN vide, coup illégal ou dépassement de `24` demi-coups → erreur explicite en français sans corrompre la session active.
- **Étude commentée Stockfish + IA sur la ligne principale (`OpeningStudy`)** :
  - Un bouton **« Analyser & commenter la ligne »** lance :
    1. L'évaluation Stockfish via `/ws` (`review.start`, `timePerPlyMs: 400`, `multipv: 3`, `UCI_ShowWDL = true`) sur les positions de la ligne (`max 24 plis`), avec barre de progression (`i / N coups`) et bouton **Annuler** (arrêt immédiat de Stockfish + `AbortController` HTTP).
    2. L'appel `POST /api/ai/opening-study` transmettant la ligne (SAN/UCI, FENs, camp étudié `w | b | both`, nom/ECO) et les faits Stockfish par pli (éval, WDL, top 3 coups `MultiPV`), qui retourne une structure JSON stricte :
       - `summary` : `{ overview, pawnStructure, whitePlan, blackPlan }`
       - `moves[]` (1 entrée par pli `1..N`) : `{ ply, san, uci, evalText, idea, plan, threatsOrTraps }`
  - Si Vertex AI est non configuré, désactivé ou hors-ligne, l'étude affiche proprement les faits Stockfish + continuations ECO/`.si5` avec un bandeau informatif (sans erreur bloquante).
- **Variantes combinées & déviations à la demande (`OpeningBranchNote`)** :
  - Sur le pli consulté, une section **Variantes & déviations** agrège sans doublons (clé `uci`) :
    - les continuations ECO (`getPositionContinuations`),
    - les coups humains fréquents `.si5` (via `POST /api/databases/opening-tree` si une base est active, avec fréquence `%` et nombre de parties),
    - les 3 meilleures suites Stockfish `MultiPV 3` (avec évaluation).
  - Cliquer une variante listée ou **jouer un coup légal libre sur le plateau** (« Tester une déviation ») déclenche :
    1. Une sonde Stockfish ciblée (`fenBefore` + `fenAfter`, `400 ms`, `MultiPV 3`),
    2. `POST /api/ai/opening-branch` retournant `{ verdict: 'solid' | 'dubious' | 'mistake' | 'transposition', evalText, idea, refutationOrPlan, bestReplySan, pvSan[] }`,
    3. L'attachement immédiat de cette note de branche au pli courant (et sa sauvegarde dans l'étude si persistée).
- **Persistance locale « Mes études » (`data/opening-studies.json`, `/api/opening-studies/*`)** :
  - `GET /api/opening-studies` → liste triée par `updatedAt` décroissant (métadonnées + nombre de variantes sauvegardées).
  - `GET /api/opening-studies/:id` → étude complète (ligne principale + dictionnaire `branchesByPly`).
  - `POST /api/opening-studies` → création/mise à jour atomique (`.tmp` → `renameSync`), déduplication par empreinte `computeOpeningStudyFingerprint(lineUci, side)`. Plafond : `MAX_OPENING_STUDIES = 200`, `MAX_STUDY_PLIES = 24`, `MAX_BRANCHES_PER_STUDY = 60`.
  - `POST /api/opening-studies/:id/branches` → ajout/mise à jour d'une branche commentée (`ply`, `uci`, note) sur une étude existante.
  - `DELETE /api/opening-studies/:id` → suppression.
  - Validation stricte aux frontières (`PathGuardError` → `400`) : coups UCI validés par regex, FENs validées, textes bornés, rejet de tout champ hors bornes.
  - Un bouton **Régénérer** relance Stockfish + IA et écrase la fiche existante (tout en conservant ou réinitialisant proprement les branches selon l'empreinte).

#### MODIFIED
- **Panneau `Apprendre → Ouvertures` (`OpeningTrainerPanel.tsx`)** : enrichi d'un bloc **Étude commentée** synchronisé avec le pli consulté (`session.game.ply`) et d'un accès **Mes études** + **Saisie libre / PGN**, sans modifier le comportement existant des modes `Guidé` et `Test` ni la persistance `mychess.openingProgress.v1`.

### 3.2 `specs/04-analyse-intuition-et-coach.md` (§5 — Prof d'Échecs IA)

#### ADDED
- **Endpoints IA d'étude d'ouvertures (`POST /api/ai/opening-study` & `POST /api/ai/opening-branch`)** :
  - Respectent les mêmes garde-fous que `/api/ai/coach` : anti-flood (`20 req / 60 s`), annulation client (`res.on('close')` → `AiRequestAbortedError` / `499` sans polluer `lastErrorCode`), timeout explicite (`90 s` pour `opening-study` avec `maxOutputTokens: 4096` ; `30 s` pour `opening-branch` avec `maxOutputTokens: 1024`), rendu texte React pur (zéro `dangerouslySetInnerHTML`).
  - Prompts ancrés strictement sur `<stockfish_facts>` : interdiction d'inventer des évaluations ou des variantes tactiques contredisant Stockfish ; réponse JSON validée et normalisée côté serveur (en cas de JSON malformé, erreur `invalid` explicite, jamais de crash silencieux).

### 3.3 `specs/00-architecture.md` (§2 — Persistance locale)

#### MODIFIED
- Ajout de `opening-studies.json` (`OpeningStudyStore`, écriture atomique `.tmp` → `renameSync`) dans la liste des stores locaux de `data/`.

## 4. Critères d'Acceptation Vérifiables
1. **Validation & persistance store** : `OpeningStudyStore` persiste atomiquement dans `data/opening-studies.json`, déduplique par `(lineUci, side)`, plafonne à `200` études / `24` plis / `60` branches, et rejette avec `400` tout UCI/FEN invalide ou dépassement de bornes.
2. **Parsing JSON IA & garde-fous** : `POST /api/ai/opening-study` et `POST /api/ai/opening-branch` construisent des prompts ancrés sur les faits Stockfish, parsent et valident strictement le JSON retourné (y compris entouré de blocs Markdown ````json`), gèrent l'annulation client (`499`) sans marquer `timeout`, et renvoient une erreur typée si Vertex AI est désactivé ou renvoie un JSON invalide.
3. **Saisie libre / PGN & fusion des variantes** : Le parseur PGN/SAN accepte les notations anglaises et françaises (`1. e4 c5 2. Cf3 d6`), rejette proprement les coups illégaux ou lignes `> 24` plis, et `mergeOpeningVariations` fusionne sans doublon ECO + `.si5` + Stockfish `MultiPV 3`.
4. **Annulation & hors-ligne** : Annuler une analyse en cours coupe immédiatement Stockfish (`review.stop`) et la requête HTTP (`AbortController`) ; sans Vertex AI configuré, les faits Stockfish et variantes ECO/`.si5` s'affichent sans erreur bloquante.
5. **Non-régression** : Les modes `Guidé` et `Test` existants d'`Apprendre → Ouvertures`, `npm run typecheck`, `npm test` et `npm run build` restent 100 % verts.

## 5. Découpage & Suivi des Tranches

- [x] **T1 — Contrats partagés & Store atomique `OpeningStudyStore` (`/api/opening-studies/*`)**
  `[Two-Way] · [Runtime] · [~320 lines / 5 files] · [Seams checked: Yes]`
  - `shared/src/openingStudy.ts`, `shared/src/index.ts`
  - `server/src/storage/openingStudyStore.ts`, `server/src/routes/openingStudyRoutes.ts`, `server/src/routes/apiRouter.ts`
  - Tests : `server/tests/openingStudyStore.test.ts` (CRUD, déduplication, branches, atomicité, limites & rejets `400`).

- [x] **T2 — Backend IA Vertex AI (`opening-study` & `opening-branch`) + validation JSON stricte**
  `[Two-Way] · [Runtime] · [~340 lines / 4 files] · [Seams checked: Yes]`
  - `server/src/ai/openingStudyPromptBuilder.ts` (Sprout : construction prompts `<stockfish_facts>` + parseur/validateur JSON)
  - `server/src/ai/aiCoachService.ts`, `server/src/routes/aiRoutes.ts`
  - Tests : `server/tests/openingStudyAi.test.ts` (prompts, parsing JSON valide/markdown/invalide, annulation `499`, hors-ligne).

- [x] **T3 — Domaine pur & Hook d'orchestration (`Stockfish MultiPV 3` + ECO/`.si5` + IA + Saisie libre/PGN)**
  `[Two-Way] · [Runtime] · [~420 lines / 4 files] · [Seams checked: Yes]`
  - `web/src/domain/openingStudy.ts` (parseur PGN/SAN FR+EN, fusion variantes ECO/`.si5`/Stockfish, utilitaires empreinte)
  - `web/src/services/apiClient.ts` (clients `/api/opening-studies/*`, `/api/ai/opening-study`, `/api/ai/opening-branch`)
  - `web/src/state/useOpeningStudy.ts` (batch Stockfish WS + IA, déviation à la demande, cache/persistance, annulation)
  - Tests : `web/tests/openingStudy.test.ts`.

- [x] **T4 — Interface Grand Cercle dans `Apprendre → Ouvertures` (Fiche structurée, Variantes, Saisie libre/PGN & Mes études)**
  `[Two-Way] · [Runtime] · [~420 lines / 5 files] · [Seams checked: Yes]`
  - `web/src/components/openings/OpeningStudyPanel.tsx`, `web/src/components/openings/OpeningStudyPanel.module.css`
  - Intégration minimale dans `web/src/state/useOpeningTrainer.ts`, `web/src/App.tsx`.

- [x] **T5 — Vérification (`adversarial-verify`, `regression-guard`) & Fusion zéro-dérive (`specs/`, `HANDOFF.md`)**
  `[Two-Way] · [Static] · [~80 lines / 4 files] · [Seams checked: Yes]`
  - `npm run typecheck && npm test && npm run build`, fusion dans `specs/06-apprendre-et-srs.md`, `specs/04-analyse-intuition-et-coach.md`, `specs/00-architecture.md` et mise à jour `HANDOFF.md`.

## 6. Journal de Preuves
- **T1** : `npm run typecheck` (0 erreur), `openingStudyStore.test.ts` (`4/4` verts).
- **T2** : `npm run typecheck --workspace=@rcg/server` (0 erreur), `openingStudyAi.test.ts` (`5/5`), `openingStudyStore.test.ts` (`4/4`), `aiRoutes.test.ts` (`5/5`).
- **T3** : `npm run typecheck --workspace=@rcg/web` (0 erreur), `web/tests/openingStudy.test.ts` (`6/6` verts).
- **T4 & T5** : `npm run typecheck` (0 erreur sur `shared`, `server`, `web`), `web` `44/44` fichiers / `161/161` tests verts, `npm run build` vert (`dist/` compilé en `6.18 s`). Note baseline pré-existante : `server/tests/rodentCatalog.test.ts` signale 2 fichiers `.txt` absents dans `data/personalities/` (hors périmètre, non touché).

## 7. Prochaine Tranche
Aucune — plan terminé et fusionné dans `specs/`.
