# Opening books aléatoires pour le mode Adversaire Aléatoire

Créé le : 2026-12-05 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
- **Demande** : Lors de la génération d'un adversaire aléatoire (mode Aléatoire), l'outil choisit au hasard un opening book (`.bin` Polyglot) dans un dossier configuré par l'utilisateur via une modale.
- **Critères de succès** :
  1. Le dossier d'opening books est configurable via une modale (avec explorateur de dossiers), persisté dans `data/books.json` via `GET/PUT /api/books`, et effaçable.
  2. Le serveur valide que le chemin est absolu et correspond à un dossier existant, puis liste uniquement les fichiers `.bin` réguliers (hors fichiers cachés ou caractères UCI invalides).
  3. `generateOpponent(...)` tire un opening book déterministe via son PRNG lorsqu'une liste non vide est fournie, écrit les options UCI adaptées au dialecte (`GuideBookFile` + `MainBookFile` pour Rodent IV ; `GuideBook` + `MainBook` pour Rodent V) dans `opp.text`, et reste 100 % rétrocompatible si aucun livre n'est configuré.
  4. L'UI affiche le statut du dossier dans le panneau Aléatoire, ouvre la modale de configuration (également accessible depuis la barre latérale), indique qu'un livre est actif sur la carte adversaire et révèle le nom du livre à la fin de la partie.
  5. `npm run typecheck`, `npm test` et `npm run build` passent au vert avec de nouveaux tests dédiés serveur et web.

## 2. Décisions Validées (One-Way Doors)
- Persistance du dossier dans `data/books.json` (même convention que `data/profile.json` et `data/puzzles.json`).
- Format supporté : fichiers Polyglot `.bin` (seul format supporté par Rodent IV et Rodent V).
- Application au moteur : écriture des deux options (`GuideBookFile` + `MainBookFile` pour Rodent IV, `GuideBook` + `MainBook` pour Rodent V) pour éviter qu'un `guide.bin` par défaut n'écrase le livre tiré au sort.

## 3. Découpage & Suivi des Tranches
- [x] **T1 — Contrat partagé, persistance `BookStore` et routes `/api/books`**
  `[Two-Way] · [Runtime] · [~160 lines / 5 files] · [Seams checked: Yes]`
- [x] **T2 — Sélection aléatoire dans `randomPersonality.ts`, modale `OpeningBooksModal` et intégration UI**
  `[Two-Way] · [Runtime] · [~240 lines / 8 files] · [Seams checked: Yes]`

## 4. Journal de Preuves
- **T1 & T2** :
  - Fichiers ajoutés : `shared/src/books.ts`, `server/src/storage/bookStore.ts`, `web/src/components/game/OpeningBooksModal.tsx`
  - Fichiers modifiés : `shared/src/index.ts`, `server/src/index.ts`, `server/src/routes/apiRouter.ts`, `server/tests/api.test.ts`, `web/src/domain/randomPersonality.ts`, `web/src/services/apiClient.ts`, `web/src/state/useChessApp.ts`, `web/src/components/game/RandomOpponentPanel.tsx`, `web/src/components/game/NewGameControls.tsx`, `web/src/App.tsx`, `web/src/components/ui/Icon.tsx`, `web/tests/randomPersonality.test.ts`
  - Commande : `npm run typecheck && npm test && npm run build`
  - Résultats : `typecheck` vert (3 workspaces), `server` 35/35 passés (5 fichiers), `web` 29/29 passés (4 fichiers), `vite build` vert en 1.25s.

## 5. Prochaine Tranche
Aucune — plan terminé.
