# Plan — Commentaire IA à la Demande avec Pause de Partie

Créé le : 2026-12-12 · Statut : TERMINÉ

## 1. En-tête
- **Portée** : Commentaire du Prof IA pendant les parties (`Partie` libre, hors Compétition FIDE) — passage du mode automatique coup par coup à un mode **à la demande** avec **mise en pause automatique de la partie** et analyse complète depuis le début de la partie + position courante.
- **Fichiers concernés** : `shared/src/ai.ts`, `server/src/ai/{aiCoachService,chessPromptBuilder}.ts`, `web/src/domain/aiPositionContext.ts`, `web/src/state/{useChessApp,useAiCoach}.ts`, `web/src/components/ai/AiLiveCommentaryBar.tsx`, `web/src/components/settings/AiSettingsSection.tsx`, `web/src/App.tsx`, tests associés et `specs/04-analyse-intuition-et-coach.md`.

## 2. Deltas de Spécifications (`specs/04-analyse-intuition-et-coach.md` — §5)

### REMOVED
- **Déclenchement automatique coup par coup (`Direct ON/OFF`)** : suppression de l'interrupteur `Direct ON/OFF`, de la préférence `mychess.aiLiveCommentary.v1`, du `useEffect` automatique dans `App.tsx` et du routage forcé vers un modèle Flash allégé (`FAST_LIVE_AI_MODEL`) pour `live-commentary`.

### ADDED
- **Sollicitation à la demande (`Commenter`)** :
  - Un bouton **« Commenter »** dans la barre `Prof IA` (visible en vue `Partie` hors Compétition FIDE) permet au joueur de demander une analyse du Prof IA à tout moment dès qu'au moins un coup a été joué (ou qu'une position personnalisée est chargée).
  - La requête transmet **l'historique complet des coups depuis le début de la partie** (`gameMovesSan`, jusqu'à `300` demi-coups formatés `1. e4 e5 2. Cf3 …`) ainsi que la **position courante** (`fen`, ouverture ECO, évaluation Stockfish, meilleures suites, dangers tactiques, camp du joueur et personnalité GM active).
- **Mise en pause automatique de la partie pendant l'analyse et la réponse** :
  - Si la partie est en cours (`phase === 'running'`), cliquer sur **« Commenter »** met immédiatement la partie en pause (`pauseGame()` : arrêt du moteur s'il réfléchit, gel de la pendule, passage en `phase = 'paused'`).
  - Tant que Vertex AI analyse, la carte affiche un état d'attente explicite (*« Partie en pause — Analyse de la partie depuis le début… »*) et un bouton **« Annuler »** qui coupe la requête (`AbortController`) et reprend la partie si elle avait été mise en pause par cette demande.
  - Une fois la réponse reçue (ou en cas d'erreur), la partie reste en pause le temps de lire/écouter la réponse, avec un bouton explicite **« Reprendre la partie »** (fermer la carte via `✕` reprend également la partie si elle avait été mise en pause pour le commentaire ; si le joueur avait déjà mis la partie en pause manuellement avant de cliquer, la reprise reste manuelle).

### MODIFIED
- **Qualité & délai de `live-commentary` (`server/src/ai/chessPromptBuilder.ts`, `aiCoachService.ts`)** :
  - Utilise directement le **modèle choisi par l'utilisateur** dans les Paramètres (sans bascule forcée vers Flash Lite).
  - Timeout porté à **`90 s`** (`90_000 ms`) et `maxOutputTokens` à **`2048`** (`thinkingLevel: 'LOW'`), afin de laisser le temps d'analyser l'historique complet de la partie et la position courante sans coupure.
  - Prompt structuré demandant une synthèse claire de : (1) le déroulé et l'évolution de la partie depuis le début, (2) l'évaluation et les enjeux concrets de la position actuelle (forces, faiblesses, menaces), (3) le plan conseillé pour la suite.

## 3. Critères d'Acceptation Vérifiables
1. Aucun appel `/api/ai/coach` (`live-commentary`) n'est envoyé automatiquement quand des coups sont joués en Partie libre.
2. Cliquer sur **« Commenter »** pendant une partie en cours (`phase === 'running'`) met immédiatement la partie et la pendule en pause et arrête toute réflexion moteur en cours.
3. Le prompt envoyé à Vertex AI contient la suite numérotée complète des coups depuis le coup 1 (`gameMovesSan`) ainsi que la `FEN` et les faits Stockfish de la position courante, avec un timeout de `90 s` et le modèle configuré par l'utilisateur.
4. Cliquer sur **« Annuler »** pendant le chargement, ou sur **« Reprendre la partie »** / `✕` après réception, relance la partie et la pendule uniquement si la pause avait été déclenchée par la demande de commentaire.
5. En mode **Compétition FIDE**, le bouton reste strictement masqué et aucun appel n'est possible.

## 4. Découpage en Tranches
- [x] **T1 — Contrats partagés & Backend d'analyse de partie complète** (`shared/src/ai.ts`, `server/src/ai/{chessPromptBuilder,aiCoachService}.ts`, `server/tests/aiRoutes.test.ts`)
- [x] **T2 — Pause/reprise dédiée & UI commentaire à la demande** (`web/src/state/{useChessApp,useAiCoach}.ts`, `web/src/domain/aiPositionContext.ts`, `web/src/components/ai/AiLiveCommentaryBar.tsx`, `web/src/components/settings/AiSettingsSection.tsx`, `web/src/App.tsx`, `web/tests/aiCoachState.test.ts`)
- [x] **T3 — Vérification (`typecheck`, `test`, `build`) & fusion dans `specs/04-analyse-intuition-et-coach.md` + `HANDOFF.md`**
