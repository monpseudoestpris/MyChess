# Plan & Spécifications — Prof d'Échecs IA Optionnel (Google Vertex AI)

- **Créé le** : 2026-12-11
- **Statut** : TERMINÉ

---

## 1. Demande & Objectif Vérifiable

Intégrer de manière **100 % optionnelle** un **Prof d'échecs IA** connecté à **Google Cloud Vertex AI** (modèles Gemini 4 `gemini-4-hydrogen` / `gemini-4-neon` par défaut, ou tout ID de modèle personnalisé).
Si la connexion Internet est absente ou si aucune authentification Vertex AI (ADC `gcloud` / Compte de Service / Clé API) n'est configurée, **toutes les fonctions IA se désactivent proprement** sans erreur bloquante et sans impacter le fonctionnement hors ligne de `mychess`.

### Critères de succès mesurables
1. **Zéro impact hors ligne / sans clé** : sans config Vertex AI (ou réseau coupé), `GET /api/ai/status` renvoie `available: false`, aucun appel externe n'est déclenché automatiquement, et les contrôles Prof IA sont masqués ou désactivés avec un statut clair dans Paramètres.
2. **Double authentification Vertex AI** : support natif de **ADC** (`gcloud` / compte de service GCP + `project` + `location`) **et** d'une **Clé API Vertex AI** optionnelle (via variables d'environnement ou Paramètres UI stockés dans `data/ai.json` en mode `0600`, ignoré par Git).
3. **5 surfaces pédagogiques couvertes** :
   - **Mode Coach** (`Apprendre → Coach`) : explication en français du coup joué, de l'erreur éventuelle et du meilleur plan.
   - **Commentaires en direct** (activable en Partie libre, **strictement coupé en Compétition FIDE**) : commentaire court (1–2 phrases) en français après un coup, guidé par les faits Stockfish.
   - **Bilan Stockfish** : synthèse pédagogique globale de la partie + explication à la demande sur n'importe quel coup sélectionné.
   - **Discussion contextuelle** : panneau de tchat sur la position courante (Partie libre, Analyse, Apprendre ; coupé en Compétition) avec questions rapides et saisie libre.
   - **Problèmes & Révisions SRS** : indice pédagogique progressif en français **sans jamais spoiler le coup solution**.
4. **Fiabilité échiquéenne & Sécurité** :
   - Les faits objectifs calculés localement (FEN, SAN, coup Stockfish, `MultiPV`, `Win%`, dangers tactiques, ouverture ECO) sont injectés dans le prompt pour empêcher les hallucinations tactiques.
   - Clé API jamais renvoyée en clair par l'API HTTP, jamais loguée, rendu texte React pur (zéro `dangerouslySetInnerHTML`), timeouts stricts, anti-flood serveur et protection PIN conservée en mode `--lan`.
5. **Porte qualité** : `npm run typecheck`, `npm test` (tous tests serveur & web 100 % hors ligne) et `npm run build` verts.

---

## 2. Spec Deltas (`specs/00-architecture.md` & `specs/04-analyse-intuition-et-coach.md`)

### `ADDED` — Configuration & Connexion Vertex AI (`server/src/ai/`)
- **Persistance locale** : `data/ai.json` (écriture atomique `.tmp` → `renameSync`, permissions POSIX `0600`, exclu de Git via `data/` dans `.gitignore`).
- **Résolution de configuration** (ordre de priorité : variables d'environnement > `data/ai.json` > valeurs par défaut) :
  - `enabled` (`boolean`, défaut `true` si configuré, permet de couper manuellement le Prof IA depuis Paramètres).
  - `authMode` : `'auto' | 'adc' | 'api-key'` (défaut `'auto'` : utilise `apiKey` si fournie, sinon ADC).
  - `project` : `GOOGLE_CLOUD_PROJECT` / `VERTEX_PROJECT` ou valeur saisie dans Paramètres.
  - `location` : `GOOGLE_CLOUD_LOCATION` / `VERTEX_LOCATION` ou valeur saisie (défaut `'global'`).
  - `model` : `VERTEX_MODEL` ou valeur saisie (défaut `'gemini-4-hydrogen'` ; présélections UI : `gemini-4-hydrogen`, `gemini-4-neon`, `gemini-4-carbon`, `gemini-3.8-flash` + saisie libre).
  - `apiKey` : `VERTEX_API_KEY` / `GOOGLE_CLOUD_API_KEY` ou valeur saisie dans Paramètres (optionnelle ; jamais renvoyée dans les réponses HTTP, uniquement `hasApiKey: boolean`).
- **Détection ADC sans lecture de secret** : l'authentification ADC (`gcloud` ou compte de service) est entièrement déléguée au SDK officiel `@google/genai` ; le code applicatif ne lit ni ne journalise jamais aucun fichier de jeton ou de clé GCP.
- **Modèles & Timeouts** : timeout explicite de `20 s` par appel (`10 s` pour le test de connexion), borne de sortie `maxOutputTokens` (`220` en commentaire direct, `550` en explication/indice/chat, `900` en synthèse de bilan), max `12` messages dans l'historique d'une conversation contextuelle, limite anti-flood serveur (`20 req / 60 s` par IP + 1 appel `live-commentary` concurrent max).
- **Taxonomie d'erreurs opérationnelles** : `unconfigured | disabled | offline | auth | quota | model | timeout | invalid`. Toute erreur réseau/quota/auth renvoie un JSON structuré `{ error, code }` sans jamais faire planter le serveur ni afficher de stack trace.

### `ADDED` — Contrats HTTP `/api/ai/*` (protégés par `localOnly` / garde LAN + PIN)
- `GET /api/ai/status` → `{ configured, enabled, available, authMode, effectiveAuth: 'api-key' | 'adc' | 'none', project, location, model, hasApiKey, lastErrorCode? }` (ne lance **aucun** appel réseau sortant).
- `PATCH /api/ai/config` `{ enabled?, authMode?, project?, location?, model?, apiKey?: string | null }` → valide et persiste `data/ai.json` (`0600`), renvoie le nouveau statut (sans la clé).
- `POST /api/ai/test` → effectue un mini-appel Vertex AI réel (`maxOutputTokens: 16`, timeout `10 s`) et renvoie `{ ok: boolean, latencyMs?: number, model: string, error?: string, code?: AiErrorCode }`.
- `POST /api/ai/coach` `{ kind: 'explain-move' | 'live-commentary' | 'review-summary' | 'hint', context: ... }` → valide FEN/coups/tailles, construit le prompt système + contexte factuel Stockfish délimité (`<chess_context>`), appelle Vertex AI et renvoie `{ text: string, model: string, latencyMs: number }`.
- `POST /api/ai/chat` `{ context: AiPositionContext, messages: Array<{ role: 'user' | 'assistant', text: string }> }` → max `12` messages, `1000` caractères par message utilisateur, renvoie `{ reply: string, model: string, latencyMs: number }`.

### `ADDED` — Règles Pédagogiques & UX (`web/src/components/ai/`)
- **Garde Compétition FIDE** : en mode `Compétition`, le Prof IA (commentaires en direct, discussion contextuelle, indices) est **strictement désactivé et masqué**.
- **Mode hors ligne / non configuré** : si `!ai.status.available`, aucun appel `/api/ai/coach` ou `/api/ai/chat` n'est envoyé ; les déclencheurs IA restent masqués (ou affichent une puce discrète « Prof IA inactif » dans Paramètres).
- **Commentaires en direct** : désactivés par défaut (`mychess.aiLiveCommentary.v1 = false`), activables via un interrupteur dédié dans la barre d'outils du plateau (en Partie libre hors Compétition) ; annule automatiquement la requête précédente (`AbortController`) si un nouveau coup est joué avant la réponse.
- **Anti-spoiler (Problèmes & SRS)** : le prompt `hint` reçoit la solution/thème pour rester juste, avec interdiction explicite de nommer la case d'arrivée ou la notation du coup gagnant (donne uniquement le motif tactique / stratégique ou la pièce/zone à observer).
- **Sécurité DOM** : affichage des réponses IA en texte structuré React pur (paragraphes / listes), **aucun `dangerouslySetInnerHTML`** ni rendu de liens/images Markdown externes.

### `MODIFIED` — `specs/00-architecture.md`
- Ajout de la persistance optionnelle `data/ai.json` (`0600`) et du canal HTTPS sortant optionnel vers Google Vertex AI (`*.googleapis.com`) uniquement lorsque configuré et sollicité par l'utilisateur.

---

## 3. Décisions Validées (One-Way Doors)

> **À valider par l'utilisateur avant exécution :**
1. **Nouvelle dépendance de production serveur** : ajout de **`@google/genai`** dans `server/package.json` (SDK officiel Google unifié supportant nativement Vertex AI via ADC `gcloud` / compte de service **et** Clé API Express, sans réimplémenter OAuth2).
2. **Modèle par défaut** : **`gemini-4-hydrogen`** (rapide et économique pour les commentaires en direct & explications), avec bascule en 1 clic vers **`gemini-4-neon`** (plus approfondi) ou saisie libre dans Paramètres.
3. **Stockage optionnel en Paramètres** : `data/ai.json` (`chmod 0600`, déjà exclu de Git par `data/`) permettant de régler Projet GCP, Région, Modèle et Clé API optionnelle depuis l'UI, les variables d'environnement restant prioritaires.

---

## 4. Découpage & Suivi des Tranches

- [x] **T1 — Contrats partagés, Configuration & Client Vertex AI résilient**
  `[One-Way] · [Runtime] · [~320 lines / 4 files] · [Seams checked: N/A (nouveaux modules)]`
  - Installer `@google/genai` dans `server/`.
  - Créer `shared/src/ai.ts` (types, codes d'erreur, presets modèles) et l'exporter dans `shared/src/index.ts`.
  - Créer `server/src/ai/aiConfigStore.ts` (résolution `env > data/ai.json`, écriture atomique `0600`, validation stricte).
  - Créer `server/src/ai/vertexClient.ts` (adaptateur `@google/genai`, timeouts, taxonomie d'erreurs, injection de dépendance testable hors ligne).
  - Écrire `server/tests/aiConfigAndClient.test.ts`.

- [x] **T2 — Prompts Échiquéens, Service Prof IA & Routes `/api/ai/*`**
  `[Two-Way] · [Runtime] · [~420 lines / 4 files] · [Seams checked: Yes (apiRouter.ts)]`
  - Créer `server/src/ai/chessPromptBuilder.ts` (fonctions pures pour les 5 modes + délimitation anti prompt-injection + règle anti-spoiler).
  - Créer `server/src/ai/aiCoachService.ts` (validation stricte FEN/payloads, rate-limit, gestion concurrence `live-commentary`).
  - Créer `server/src/routes/aiRoutes.ts` et le monter dans `server/src/routes/apiRouter.ts`.
  - Écrire `server/tests/aiRoutes.test.ts` (tests complets sans réseau).

- [x] **T3 — Client API Frontend, Hook `useAiCoach` & Paramètres Vertex AI**
  `[Two-Way] · [Runtime] · [~360 lines / 5 files] · [Seams checked: Yes (SettingsModal.tsx, apiClient.ts)]`
  - Étendre `web/src/services/apiClient.ts` avec les 5 appels `/api/ai/*`.
  - Créer `web/src/state/useAiCoach.ts` (statut global, préférences `liveCommentary`, `AbortController`, cache léger par clé de position).
  - Créer `web/src/components/settings/AiSettingsSection.tsx` + `AiSettingsSection.module.css` et l'intégrer dans `SettingsModal.tsx`.
  - Écrire `web/tests/aiCoachState.test.ts`.

- [x] **T4 — Composants Prof IA, Mode Coach, Commentaires en Direct & Discussion Contextuelle**
  `[Two-Way] · [Runtime] · [~450 lines / 6 files] · [Seams checked: Yes (CoachModePanel.tsx, App.tsx)]`
  - Créer `web/src/components/ai/AiTutorCard.tsx` + `.module.css` (rendu texte sûr, 5 états UI).
  - Créer `web/src/components/ai/AiChatDrawer.tsx` + `.module.css` (discussion contextuelle sur la position, questions rapides, auto-scroll intelligent).
  - Intégrer dans `CoachModePanel.tsx` (explication IA du coup + plan).
  - Intégrer en Sprout minimal dans `App.tsx` (interrupteur **Commentaires IA**, bandeau discret en Partie libre hors Compétition, bouton **Prof IA** ouvrant la discussion contextuelle).

- [x] **T5 — Bilan Stockfish, Problèmes, Révisions SRS, Fusion Specs & Vérification Finale**
  `[Two-Way] · [Runtime] · [~280 lines / 5 files] · [Seams checked: Yes (GameReviewPanel.tsx, PuzzlePanel.tsx, SrsReviewPanel.tsx)]`
  - Intégrer **Synthèse Prof IA** & **Expliquer ce coup (IA)** dans `GameReviewPanel.tsx`.
  - Intégrer **Indice Prof IA (sans spoiler)** dans `PuzzlePanel.tsx` et `SrsReviewPanel.tsx`.
  - Fusionner les Spec Deltas dans `specs/00-architecture.md` et `specs/04-analyse-intuition-et-coach.md`, mettre à jour `HANDOFF.md`.
  - Exécuter la porte de vérification complète (`npm run typecheck`, `npm test`, `npm run build`).

---

## 5. Journal de Preuves

- **T1** : `@google/genai@3.9.0` installé dans `server/package.json` ; `shared/src/ai.ts`, `server/src/ai/aiConfigStore.ts`, `server/src/ai/vertexClient.ts`, `server/tests/aiConfigAndClient.test.ts` (`7/7` verts, `npm run typecheck` vert).
- **T2** : `server/src/ai/chessPromptBuilder.ts`, `server/src/ai/aiCoachService.ts`, `server/src/routes/aiRoutes.ts`, `server/src/routes/apiRouter.ts`, `server/tests/aiRoutes.test.ts` (`10/10` tests AI verts, `npm run typecheck` vert).
- **T3** : `web/src/services/apiClient.ts`, `web/src/state/useAiCoach.ts`, `web/src/components/settings/AiSettingsSection.{tsx,module.css}`, `web/src/components/settings/SettingsModal.tsx`, `web/tests/aiCoachState.test.ts` (`2/2` verts, `npm run typecheck` vert).
- **T4** : `web/src/components/ai/{AiTutorCard,AiChatDrawer,AiLiveCommentaryBar}.{tsx,module.css}`, `web/src/components/learn/CoachModePanel.tsx`, `web/src/App.tsx` (`npm run typecheck` vert).
- **T5** : `web/src/components/game/GameReviewPanel.tsx`, `web/src/components/puzzles/PuzzlePanel.tsx`, `web/src/components/learn/SrsReviewPanel.tsx`, `specs/00-architecture.md`, `specs/04-analyse-intuition-et-coach.md`, `HANDOFF.md`.

---

## 6. Prochaine Tranche

Aucune (plan TERMINÉ).
