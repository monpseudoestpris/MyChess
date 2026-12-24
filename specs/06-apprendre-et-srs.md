# 06 — Hub Apprendre, Révisions SRS & Ateliers Pédagogiques

> Périmètre : `server/src/routes/srsRoutes.ts`, `server/src/storage/srsStore.ts`, `shared/src/srs.ts`, `web/src/domain/learn/`, `web/src/domain/{endgameCatalog,endgameDrill,endgameGenerator,endgameSession,openings,openingTrainer}.ts`, `web/src/state/{useLearnHub,useSrsTrainer,useTabiyaSparring,useBlindCalculation,useEndgameTrainer,useOpeningTrainer,useMatingPatterns,useCenterLab,usePositionJudge,useTacticsStrategy,useLearnArticles}.ts`.

## 1. Navigation Hub `Apprendre`

L'onglet principal **Apprendre** (`LearnSubNav.tsx`) regroupe **11 sous-onglets** :
`coach` (spécifié en `04`), `srs` (badge `dueCount`), `tabiyas`, `calculation`, `articles`, `mates`, `center`, `judge`, `tactics`, `openings`, `endgames`.

## 2. Révisions SRS & Cartographie des Faiblesses (`/api/srs/*`)

### Contrats HTTP & Stockage (`data/srs.json`, écriture atomique)
- `GET /api/srs/status` → `{ cards, samples, dueCount, stats }`.
- `POST /api/srs/cards` `{ cards }` (max `100`/requête) → ajout dédupliqué par empreinte `computeSrsFingerprint(fenBefore, mistakeUci)` (4 premiers champs FEN + `|` + coup minuscule). Plafond `MAX_SRS_CARDS = 1000`.
- `POST /api/srs/review` `{ cardId, grade }` (`again | hard | good | easy`) → applique SM-2.
- `DELETE /api/srs/cards/:id` → suppression.
- `POST /api/srs/weakness-sample` `{ sample }` → upsert par `sampleFingerprint` (plafond `MAX_WEAKNESS_SAMPLES = 300`).
- Validation stricte aux frontières : FEN valide, coups UCI stricts, tableaux bornés (`acceptedMovesUci` ≤ 12, `bestPvUci` ≤ 24, `punishmentPvUci` ≤ 24, `acceptedPunishmentsUci` ≤ 12), `phase ∈ {opening, middlegame, endgame}`, `nature ∈ {vigilance, calculation, only-defense}`, `source ∈ {review, coach}`.

### Règles SM-2 & Cycle Pédagogique (`shared/src/srs.ts`, `srsExtractor.ts`, `useSrsTrainer.ts`)
- **SM-2** : `easeFactor` initial `2.5` borné `[1.3, 3.0]`, intervalle max `180 j` (`again` : `reps=0`, `lapses+1`, `J+1`, `ease-0.2` ; `hard` : `×1.2`, `ease-0.15` ; `good` : `J+1 → J+3 → J+7 → interval×ease` ; `easy` : `J+3 → J+7 → interval×ease`, `ease+0.1`).
- **Extraction automatique** : depuis Bilan Stockfish (`mistake`, `blunder`, `missedOpportunity`, ou `inaccuracy` avec `winLoss >= 14`) ou en 1 clic depuis Mode Coach. Tolérance alternatives : `3,5 %` Win (correction) et `4,5 %` Win (punition).
- **Cycle en 2 étapes** (`drillMode: 'both' | 'fix' | 'punish'`) : (1) corriger sa gaffe sur `fenBefore`, puis (2) retourner l'échiquier pour punir sa propre gaffe sur `fenAfterMistake`. Indice 2 paliers (`?` case de départ, puis flèche `best`). Erreur/indice → `hard`, révélation → `again`.
- **Cartographie des faiblesses** : alimentée automatiquement en fin de Bilan Stockfish (`App.tsx`) ; agrège ACPL par phase, taux de conversion des avantages (`Win% >= 67,5 %`), sauvetages (`<= 32,5 %`) et ouvertures sous-performantes.

## 3. Tabiyas & Théorie Humaine (`tabiyaCatalog.ts`, `useTabiyaSparring.ts`)

- **12 structures Tabiya** (`TABIYA_CATALOG`) avec surlignages structurels affichés jusqu'à `ply <= 2`, + tirage réel `.si5` (`eco`, `minPlies: 26`, arrêt entre `ply 18..24`).
- **Mode `human-theory`** : compile l'arbre `.si5` (`maxGames: 1500`, `maxPlies: 20`) par tranche Elo (`1200-1600`, `1400-1900`, `1800-2200`, `2200+`) + ECO ; répond par tirage pondéré dans l'arbre (`minGames = 2`), affiche le voyant **« Hors théorie »** et bascule sur le moteur (`movetime: 650 ms`, forces `1200/1500/1800/2100/max`) dès la sortie d'arbre.
- **Échange temporaire de camps** (`startTemporarySideSwap`) : inverse les couleurs pour `4` coups, puis propose de continuer sur place ou de rembobiner au pli avant échange.

## 4. Calcul à l'Aveugle / Coups Candidats (`blindCalculation.ts`, `useBlindCalculation.ts`)

- **Sources** : **12** études curatées (`CALCULATION_STUDIES`), tirage `.si5` (`minElo: 1800`, `minPlies: 32`) ou import de la position courante. Stats dans `mychess.blindCalcStats.v1`.
- **Échiquier figé (`startFen`)** : étape 1 optionnelle de **2 à 3 coups candidats** (`C1..C3`), étape 2 saisie d'une variante de **3 ou 4 demi-coups** (clic plateau, boutons filtrés ou saisie SAN/UCI avec normalisation pièces FR `C/F/T/D/R`), visualisée par flèches numérotées `#1..#4`.
- **Vérification Stockfish** (`review.start`, `360 ms`/pli, `multipv: 2`) : coups joueur `<= 3,5 %` Win (`optimal`), `<= 8,5 %` (`sound`), sinon `inaccurate` ; réponse adverse imaginée perdant `> 5,0 %` Win → **`hope-chess`** (pénalité `-22 pts` sur le score `/100`). Repli hors-ligne sur `referenceLineUci` sans moteur.

## 5. Finales, Ouvertures & Autres Ateliers

- **Finales (`endgameCatalog.ts`, `endgameDrill.ts`, `useEndgameTrainer.ts`)** :
  - **15** presets + matériel personnalisé (`custom`), 3 niveaux d'aide (`guided`, `on-demand`, `none`), forces `max | 2200 | 1800 | 1400 | 1000`, progrès `mychess.endgameProgress.v1`.
  - **Drills `.si5` + Syzygy** (`dbMaxPieces: 5 | 7`, `UCI_ShowWDL: 'true'`) : verdict théorique (`WDL >= 620/1000` prioritaire, sinon `>= +145 cp` / `<= -145 cp`) déterminant automatiquement le contrat (Conversion `win` vs Survie `draw`).
  - **Mode survie strict (`strictSurvival`)** : toute bascule `Gain → Nulle/Défaite` ou `Nulle → Défaite` rembobine immédiatement avant le coup fautif.
- **Ouvertures (`useOpenings.ts`, `useOpeningTrainer.ts`, `useOpeningStudy.ts`, `OpeningStudyPanel.tsx`)** : index ECO (`web/public/openings/eco.json`, volumes `A..E`), mode `guided` (flèches + poursuite moteur UCI optionnelle) et mode `test` (maîtrise dans `mychess.openingProgress.v1`), camps `w | b | both`, réponse auto `320 ms`.
  - **Saisie libre / PGN** : définition d'une ligne personnalisée (`1..24` plis) en jouant directement sur le plateau ou en collant un PGN/SAN (notations EN & FR `C/F/T/D/R`), avec détection ECO automatique.
  - **Étude commentée Stockfish + IA & Variantes à la demande** : pré-analyse de la ligne principale via Stockfish `review.start` (`400 ms`/pli, `MultiPV 3`, `WDL`) puis `POST /api/ai/opening-study` produisant une fiche structurée (`summary` + par coup : `idea`, `plan`, `threatsOrTraps`) avec repli Stockfish seul si Vertex AI est inactif ; agrégation sans doublon ECO + fréquences humaines `.si5` + Stockfish `MultiPV 3` + test d'un coup libre sur le plateau (`POST /api/ai/opening-branch`).
  - **Persistance locale « Mes études » (`/api/opening-studies/*`, `data/opening-studies.json`) & Catalogue intégré (`server/src/data/builtinOpeningStudies.json`)** : 26 ouvertures majeures pré-analysées (Stockfish `MultiPV 3` + synthèses et notes coup par coup) chargées nativement avec repli sur `both|<lineUci>` quel que soit le camp sélectionné ; écriture atomique des études/branches utilisateur, déduplication par empreinte `(lineUci, side)`, plafonds `200` études / `24` plis / `60` branches, validation stricte aux frontières (`400`) et bouton **Régénérer**.
- **Ateliers statiques interactifs** (progression persistée en `localStorage`) :
  - **Articles** (`24` articles dans `articlesContentPart1/2.ts`, diagramme rejouable + mini-défi).
  - **Figures de mat** (`16` schémas classiques, *Comprendre* + *Pratiquer*, ponts 1-clic vers `Problèmes` et `Mats`).
  - **Centre** (`10` exercices + bac à sable `chess.js` calculant le contrôle du centre restreint `d4/e4/d5/e5` et élargi `c3–f6`).
  - **Juger une position** (`12` positions curatées + tirage `.si5`, évaluation masquée puis révélée par Stockfish `MultiPV 3`, 5 paliers `±220 cp` / `±70 cp` + facteur dominant + coup candidat).
  - **Tactique & Stratégie** (`16` leçons guidées).

## 6. Critères d'Acceptation Vérifiables

- L'ajout en double d'une carte SRS de même `(4 premiers champs FEN, mistakeUci)` est ignoré (`skippedCount`) sans créer de doublon.
- En Calcul à l'aveugle, les pièces ne bougent jamais sur le plateau pendant la saisie de la variante ; une défense adverse imaginée faible déclenche l'alerte `hope-chess`.
- En Finales `strictSurvival`, un coup qui fait basculer le verdict théorique (ex. Gain → Nulle) annule immédiatement le coup et repositionne l'échiquier avant l'erreur.
