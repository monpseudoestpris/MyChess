# 04 — Bilan Stockfish, Dangers, Intuition sans Spoiler & Mode Coach

> Périmètre : `server/src/analysis/gameReviewer.ts`, `shared/src/review.ts`, `web/src/domain/{tacticalThreats,pvExplorer,intuitionAssist,learn/coachAnalysis}.ts`, `web/src/state/{useGameReview,usePvPreview,useIntuitionAssist,useCoachMode}.ts`.

## 1. Bilan de Partie Stockfish (`GameReviewer` & `shared/src/review.ts`)

- **Canal** : WebSocket `/ws` (`review.start` / `review.stop` hors file bloquante → `review.started`, `review.ply`, `review.done`, `review.error`). Accepte les champs optionnels `personality?: string` (fichier `.txt` confiné) et `slot?: 'primary' | 'style'` (double instance `GameReviewer` pour exécuter des sondes de style en parallèle sans interrompre l'analyse principale).
- **Presets & réglages** (`MAX_REVIEW_PLIES = 500`) :
  - `fast` : profondeur `12`, `MultiPV 1`, max `450 ms`/pli.
  - `balanced` (défaut) : profondeur `16`, `MultiPV 2`, max `900 ms`/pli.
  - `deep` : profondeur `20`, `MultiPV 2`, max `1800 ms`/pli.
  - Mode temps par coup : `timePerPlyMs ∈ [100, 30 000]` ms (pilules UI `200/500/1000/2000/5000`, défaut `800 ms`, exécuté via `go movetime`), `multipv ∈ [1, 4]` (défaut UI `3`), persistés dans `mychess.reviewPrefs.v1`.
- **Options UCI forcées** : `UCI_LimitStrength = false`, `UCI_ShowWDL = true`, `MultiPV = clamped(multipv)` ; pour `rodent4` / `rodent5` avec personnalité, `alloptions` (Rodent V) + chargement du `.txt` puis forçage `UseBook = false` / `OwnBook = false` afin de garantir l'émission des lignes `MultiPV`.
- **Annulation** : `review.stop` positionne `cancelled = true`, coupe les timers, envoie `stop` + `quit(500 ms)` et émet `review.done { cancelled: true }`.
- **Calcul Win%, Précision & Classification (`shared/src/review.ts`)** :
  - `cpToWinPercent(cp)` (borné `[-1000, +1000]`) : `50 + 50 * (2 / (1 + exp(-0.00368208 * cp)) - 1)`.
  - `moveAccuracyFromWinLoss(winLoss)` : `clamp(103.1668 * exp(-0.04354 * winLoss) - 3.1669, 0, 100)` (`100` si `book` ou meilleur coup moteur).
  - Classification par coup : `book` (`ply <= bookPlies`), `blunder` (`??` : entrée/oubli de mat forcé sauf si toujours mat ou `>= +500 cp`, ou `winLoss > 20`), `great` (`!` : meilleur coup ou `winLoss <= 0.5 && cpLoss <= 10` avec `winBefore - winSecond >= 15 && winBefore >= 35`), `best`, `excellent` (`<= 2`), `good` (`<= 5`), `inaccuracy` (`<= 10`, `?!`), `mistake` (`<= 20`, `?`).
  - Résumé par camp : moyenne arithmétique de `accuracy` (0,1), `acpl` (entier) et occasions ratées (`missed-mate`, `missed-win`, `missed-tactic`).

## 2. Dangers Bilatéraux & Rejeu de Variantes (`tacticalThreats.ts`, `pvExplorer.ts`)

- **Dangers (`analyzePositionDangers`)** : calcule simultanément les dangers pour les **Blancs et les Noirs** (max `4` dangers/camp, triés `critical > high > medium`) : échec, mat en 1, mat forcé moteur, réfutation d'erreur, pression tactique (`cp >= 150 || matDelta >= 2`, `high` si `>= 350 || matDelta >= 3`), pièces en prise non défendues (`pieceVal >= 3` ou attaquant au trait), pièces attaquées par pièce moindre.
- **Navigation PV (`PvLinePlayer`, `usePvPreview`)** : projection non destructive des variantes moteur sur le plateau 2D/3D (jusqu'à `24` coups affichés / `30` en preview), contrôles `|< < ▶/⏸ > >|`, lecture auto `1500 ms`/coup, raccourcis `←`/`→`/`Début`/`Fin`/`Échap`, réinitialisation dès changement de partie ou de pli.

## 3. Aide & Intuition Sans Spoiler (`intuitionAssist.ts`, `useIntuitionAssist.ts`)

- **Surfaces autorisées** : `Partie` (hors Compétition) et `Apprendre → Coach`. Strictement coupée en Compétition. Préférences dans `mychess.intuitionPrefs.v1` (incluant la bascule *Sans éval* masquant `EvalBar`).
- **Sonde légère** : `review.start` (`preset: 'fast'`, `timePerPlyMs: 220`, `multipv: 2`, WDL actif) sur connexion WS dédiée.
- **Indicateurs** :
  - **Tranchant (`0..100`)** : calculé depuis WDL (`4*pW*pL*0.78 + (1-pD)*(1-|pW-pL|)*0.34`, boosté par `winGap * 1.35` max `52`) ou repli MultiPV. Niveaux : `calm` (`< 32`), `tense` (`32..59`), `sharp` (`>= 60`).
  - **Moment critique** : `Win%(PV1) - Win%(PV2) >= 18` (`CRITICAL_WIN_GAP_THRESHOLD = 18`).
  - **Opportunité adverse** : coup adverse offrant `winGain >= 15` (`OPPONENT_SLIP_WIN_GAIN_THRESHOLD = 15`) **et** `winAfter >= 38`.
- **Indices en cascade (3 paliers)** :
  1. **Radar de menace** : inversion légale du trait (`invertFenTurnForThreatRadar`, purge en-passant), sonde `220 ms` (`multipv: 1`) → flèche `danger`.
  2. **Case de départ seule** : surlignage `#e5c481` avec badge `?` + flèche menace.
  3. **Coup complet SAN** : flèche `best` + suite PV (`8` plis).
- **Scan visuel tactique (`Alt` maintenu ou bouton `Scan`)** : pur client sans moteur (`computeTacticalScanOverlay`), nettoyé sur `blur`/`visibilitychange`. Marque pièces en prise (`!`), sous-défendues ou attaquées par pièce moindre (`A/D`, rouge pour soi / vert pour l'adversaire) et pièces non défendues (*loose pieces*, `0`, hors Roi et pions sur 2e/7e rangée).

## 4. Mode Coach Interactif dès le Coup 1 (`coachAnalysis.ts`, `useCoachMode.ts`)

- **Session** : jeu Blancs ou Noirs contre le Coach (forces `1000 | 1300 | 1600 | 1900 | 2200 | 'max'`, réponse Coach `movetime: 650 ms`), WebSocket dédié.
- **Évaluation immédiate sans masquage `book`** : chaque coup joueur est analysé (`fenBefore` + `fenAfter`) via `review.start` (`balanced`, `timePerPlyMs: 800`, `multipv: 3`), avec ouverture ECO détectée, jusqu'à `3` meilleurs coups alternatifs et `4` risques/punitions projetables via `PvLinePlayer`.
- **Classification Coach** : `best` (`played === bestMove`), `blunder` (`allowedMate || winLoss >= 20 || cpLoss >= 250`), `mistake` (`winLoss >= 10 || cpLoss >= 120`), `inaccuracy` (`winLoss >= 5 || cpLoss >= 55`), `excellent` (`winLoss <= 1.5 && cpLoss <= 20`), sinon `good`.
- **Pause pédagogique** : si `pauseOnMistake` est actif, tout verdict `inaccuracy` / `mistake` / `blunder` met la partie en pause avec choix **Reprendre mon coup** ou **Continuer**, et bouton d'ajout 1-clic vers les révisions SRS.

### 4.1 Personnalités de Coachs Grands Maîtres (`shared/src/coachPersona.ts`, `CoachPersonaPicker.tsx`)

- **Catalogue** : option `null` (*Coach Classique · Neutre*) et les **26 profils Grands Maîtres** (`22` `rodent4` + `4` `rodent5`), avec **8 vedettes** en accès rapide (*Tal*, *Kasparov*, *Fischer*, *Karpov*, *Petrossian*, *Nimzowitsch*, *Botvinnik*, *Rubinstein*). Préférence partagée persistée sous `mychess.coachPersona.v1`.
- **Mode Hybride (`Stockfish` + `Rodent IV/V`)** : lorsqu'un moteur configuré correspond au `dialect` du GM choisi :
  1. L'adversaire en Mode Coach démarre avec la personnalité `.txt` et le répertoire d'ouvertures du GM tout en s'adaptant à `coachStrength` via `overrideOfficialElo: true` (isolé au Mode Coach, sans modifier l'Elo verrouillé en Partie libre/Compétition).
  2. Une sonde parallèle `slot: 'style'` (`500 ms`, `MultiPV 2` sur `fenBefore`, `UseBook`/`OwnBook = false`) extrait « L'œil du Maître » (`gmStyleChoice`) avec variante rejouable via `PvLinePlayer`. En l'absence du moteur Rodent correspondant, repli transparent sur `Stockfish + Voix hors-ligne du GM`.

## 5. Prof d'Échecs IA Optionnel (Google Vertex AI)

- **Activation & hors ligne (`server/src/ai/`, `/api/ai/*`)** : supporte **ADC** (`gcloud` / compte de service + `project` + `location`) et **Clé API Vertex** (variables d'environnement prioritaires sur `data/ai.json` en `0600`). Clé jamais renvoyée en clair par HTTP. Si non configuré, désactivé ou hors ligne, aucun appel réseau automatique n'est déclenché et les contrôles UI se masquent/désactivent proprement.
- **Personnalisation Grand Maître** : `AiPositionContext` et `AiReviewSummaryContext` acceptent `coachPersonaId?: string | null` (validé côté serveur sur la liste blanche stricte des 26 IDs `grandmaster` ; rejet `400` sinon) et `gmStyleMove?`. `chessPromptBuilder.ts` incarne la philosophie du GM à la 1re personne tout en maintenant l'ancrage strict sur `<chess_context>` et la règle anti-spoiler ; sélecteur compact partagé dans `AiLiveCommentaryBar` et `AiChatDrawer`.
- **Modèles, thinking, voix & limites** : défaut `gemini-3.8-flash` (`gemini-3.5-flash-lite`, `gemini-4-hydrogen`, `gemini-4-neon`, `gemini-4-carbon` ou ID libre). `buildThinkingConfig` adapte `thinkingConfig` par génération (`MINIMAL` sur `gemini-3*-flash-lite`, mappage `MINIMAL → LOW` sur `gemini-3.8-flash` et `gemini-4-*`, `thinkingBudget: 0/512` sur `gemini-2.5-flash`). Les annulations (`AiRequestAbortedError`, HTTP `499` sur fermeture client `res.on('close')` ou annulation utilisateur) ne polluent plus `lastErrorCode` en `timeout`. Synthèse vocale **Google Cloud Text-to-Speech** (`POST /api/ai/speak`, voix masculine sérieuse `fr-FR-Chirp3-HD-Charon` par défaut, ou `fr-FR-Chirp3-HD-Orus`, `fr-FR-Studio-D`, `fr-FR-Neural2-G`, timeout `15 s`, max `1200` caractères, lecture auto `mychess.aiAutoSpeak.v1` + bouton Écouter/Stop), anti-flood `20 req / 60 s`, max `1` commentaire de partie concurrent, max `12` messages de discussion (`1000` caractères/message), rendu texte React pur (zéro `dangerouslySetInnerHTML`).
- **5 surfaces pédagogiques guidées par les faits Stockfish** (strictement coupées en **Compétition FIDE**) :
  1. **Mode Coach** (`CoachModePanel.tsx`) : explication en français du coup joué, des risques et du meilleur plan (`maxOutputTokens: 1024`, sans recalcul de l'échiquier).
  2. **Commentaire de partie à la demande avec pause** (`AiLiveCommentaryBar.tsx`, `App.tsx`) : aucun appel automatique coup par coup ; un bouton **« Commenter »** met automatiquement la partie et la pendule en pause (`pauseGame()`), transmet l'historique complet depuis le début (`gameMovesSan`, jusqu'à `300` plis numérotés) + la position courante et les faits Stockfish au modèle configuré (`timeoutMs: 90 s`, `maxOutputTokens: 2048`), propose **« Annuler »** pendant l'analyse puis **« Reprendre la partie »** / `✕` (reprise automatique uniquement si la pause a été déclenchée par le commentaire).
  3. **Bilan Stockfish** (`GameReviewPanel.tsx`) : synthèse pédagogique globale de la partie + explication à la demande sur le pli sélectionné.
  4. **Discussion contextuelle** (`AiChatDrawer.tsx`) : tchat sur la position courante avec questions rapides et saisie libre.
  5. **Problèmes & Révisions SRS** (`PuzzlePanel.tsx`, `SrsReviewPanel.tsx`) : indice pédagogique anti-spoiler (interdiction de révéler le coup gagnant ni sa case d'arrivée).
  6. **Études d'ouvertures (`POST /api/ai/opening-study` & `POST /api/ai/opening-branch`)** : rédaction JSON structurée en 1 passe sur une ligne (`timeoutMs: 90 s`, `maxOutputTokens: 4096`) et commentaire ciblé de déviation (`timeoutMs: 30 s`, `maxOutputTokens: 1024`), ancrés strictement sur `<stockfish_facts>` (`MultiPV 3` + `WDL`), avec validation JSON stricte côté serveur (`AiServiceError('invalid')` si malformé) et annulation `499` propre.

## 6. Critères d'Acceptation Vérifiables

- L'annulation d'un bilan en cours arrête le processus Stockfish immédiatement sans bloquer les autres commandes WS.
- Le relâchement de `Alt` ou la perte de focus (`blur`/`visibilitychange`) retire immédiatement le calque Scan visuel.
- En Mode Coach, même le coup 1 reçoit une classification immédiate (pas de masquage `book`) et jusqu'à 3 alternatives `MultiPV`.
- Les variantes PV jouées via `PvLinePlayer` ne modifient jamais l'historique réel de la partie en cours.
