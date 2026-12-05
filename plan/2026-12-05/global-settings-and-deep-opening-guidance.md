# Paramètres globaux (Opening Books + Guidage) et conseil illimité

Créé le : 2026-12-05 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
- **Demande** :
  1. Pour les ouvertures : guider sur les premiers coups, montrer les variantes (flèches) et permettre à l'app de conseiller les coups aussi loin que l'utilisateur le veut (au-delà du livre ECO via le moteur UCI).
  2. Rendre la modale de configuration des ouvertures / opening books générale à toute l'application dans **Paramètres** : on la configure une fois et elle est utilisée partout (Aléatoire, Partie Classique, Compétition, Ouvertures).
- **Critères de succès** :
  1. `SettingsModal` unique dans la barre latérale (**Paramètres**) regroupant : dossier global des opening books `.bin` (persisté dans `data/books.json`) et préférences globales de guidage d'ouvertures (`showOpeningArrows`, `guideInGame`, `continueWithEngine`).
  2. Le dossier d'opening books configuré une fois est utilisé partout : Mode **Aléatoire**, **Partie Classique** (sélecteur par camp moteur : défaut / aléatoire / livre précis via `bookPath` sur `engine.start`), et **Compétition** (`proposeOpponent` tire un `.bin` pour les moteurs Rodent).
  3. Dans l'onglet **Ouvertures** (mode Guidé) : l'utilisateur peut continuer à jouer librement au-delà de la ligne ECO aussi loin qu'il le veut ; dès la sortie du livre ECO (ou sur demande), le moteur UCI conseille automatiquement le prochain coup avec flèche, notation SAN, évaluation et bouton « Jouer ce coup ».
  4. En mode **Partie** (hors Compétition), si `guideInGame` est actif, les flèches de variantes ECO guident les premiers coups sur le plateau 2D/3D.
  5. `npm run typecheck`, `npm test` et `npm run build` verts.

## 2. Décisions Validées (One-Way Doors)
- Ajout d'un champ optionnel `bookPath?: string` sur `engine.start` (protocole WS) et `book?: OpeningBookInfo` sur `CompetitionOpponent` (strictement additif, rétrocompatible).
- Remplacement de `OpeningBooksModal` (créé dans cette session) par `SettingsModal` unique.

## 3. Découpage & Suivi des Tranches
- [x] **T1 — Backend & Shared (`bookPath` sur `engine.start` + `matchmaker` Compétition)**
  `[Two-Way] · [Runtime] · [~60 lines / 5 files] · [Seams checked: Yes]`
- [x] **T2 — `SettingsModal` global, conseil moteur illimité dans `Ouvertures`, guidage en `Partie` et `SideEditor` books**
  `[Two-Way] · [Runtime] · [~320 lines / 8 files] · [Seams checked: Yes]`

## 4. Journal de Preuves
- Commande : `npm run typecheck && npm test && npm run build`
- Résultats :
  - `typecheck` : 0 erreur (`shared`, `server`, `web`).
  - `@rcg/server` : 35/35 passés (5 fichiers).
  - `@rcg/web` : 39/39 passés (6 fichiers, dont `openings.test.ts` (5) et `openingTrainer.test.ts` (5)).
  - `vite build` : réussi en 1,29 s.

## 5. Prochaine Tranche
Aucune — plan terminé.
