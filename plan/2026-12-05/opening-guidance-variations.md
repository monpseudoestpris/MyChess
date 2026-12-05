# Guidage sur les premiers coups et arbre des variantes d'ouvertures

Créé le : 2026-12-05 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
- **Demande** : Dans le module d'apprentissage des ouvertures, guider l'utilisateur sur les premiers coups et montrer les variantes.
- **Critères de succès** :
  1. `eco.json` inclut les coups UCI précompilés (`tools/build-openings.mjs`), permettant de construire un arbre préfixe (trie) des 3 865 ouvertures en quelques millisecondes côté navigateur.
  2. Depuis n'importe quelle position de la ligne (y compris les tout premiers coups et en naviguant `←`/`→`), `getPositionContinuations` retourne les coups de continuation théoriques triés par richesse de variantes (code ECO, nom, nombre de sous-variantes).
  3. Le module démarre en mode **Guidé** par défaut : indication textuelle du prochain coup (`e4 (e2 → e4)`), séquence pas-à-pas cliquable, flèche principale verte (`rank: 0`) et flèches secondaires (`rank: 1..3`) pour les variantes alternatives sur le plateau 2D/3D.
  4. Un panneau **Variantes** permet de cliquer une variante (ou de jouer un autre coup théorique directement sur le plateau en mode Guidé) pour bifurquer sans rupture dans cette variante.
  5. `npm run typecheck`, `npm test` et `npm run build` verts avec nouveaux tests unitaires.

## 2. Décisions Validées (One-Way Doors)
- Ajout du 5e champ `uci` dans les tuples de `web/public/openings/eco.json` (rétrocompatible avec le parseur si absent).
- En mode **Guidé**, jouer une continuation théorique alternative pivote dans la variante choisie ; en mode **Test**, la validation reste stricte sur la ligne en cours.

## 3. Découpage & Suivi des Tranches
- [x] **T1 — Précompilation UCI (`eco.json`), arbre de variantes (`openings.ts`), guidage/pivot (`openingTrainer.ts`) et tests**
  `[Two-Way] · [Runtime] · [~220 lines / 5 files] · [Seams checked: Yes]`
- [x] **T2 — Hook `useOpeningTrainer.ts` et panneau guidé + variantes `OpeningTrainerPanel.tsx`**
  `[Two-Way] · [Runtime] · [~160 lines / 3 files] · [Seams checked: Yes]`

## 4. Journal de Preuves
- `npm run openings:build` : `web/public/openings/eco.json` régénéré (3 865 ouvertures avec UCI, 845,1 Ko, 0 ignorée).
- `npm run typecheck && npm test && npm run build` :
  - `typecheck` : 0 erreur (`shared`, `server`, `web`).
  - `@rcg/server` : 35/35 passés (5 fichiers).
  - `@rcg/web` : 39/39 passés (6 fichiers, dont `openings.test.ts` (5) et `openingTrainer.test.ts` (5)).
  - `vite build` : réussi en 1,26 s.

## 5. Prochaine Tranche
Aucune — plan terminé.
