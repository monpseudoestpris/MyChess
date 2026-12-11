# Plan — Pack de 20 Personnalités Débutantes (< 800 Elo)

Créé le : 2026-12-11 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
Ajouter **20 personnalités officielles débutantes** situées **sous la barre des 800 Elo** (`250` à `790` Elo — **10 Rodent IV** et **10 Rodent V**), portant la galerie officielle de **166** à **186 personnalités uniques**, afin d'offrir aux joueurs débutants une progression douce, crédible et ludique avant la ligue *Initiés & Café* (`800 – 1199`).

Critères de succès vérifiables :
- **20 fiches complètes** (`10` `rodent4` + `10` `rodent5`) dans `server/src/personalities/beginnerPersonalities.ts`, avec Elos strictement `< 800` (`250` à `790`), noms/IDs/fichiers uniques, bios, citations, faiblesses, ouvertures couvertes par `openingRepertoire.ts`, fichiers `.txt` dans `data/personalities/{rodent4,rodent5}/` et **20 portraits studio `480×600` `.webp`** dans `web/public/portraits/beginner/`.
- **Jeu authentiquement débutant sous 800 Elo** : comme Rodent IV et Rodent V brident `UCI_Elo` à un plancher natif de `800`, ajout d'un calibrage de recherche optionnel `searchLimit?: { depth?: number; nodes?: number }` sur `OfficialPersonalityMeta`, appliqué par `EngineOrchestrator` (en complément de `UCI_Elo = 800`, `SearchSkill = 0|1` sur Rodent IV et `nnueWeight = 0` sur Rodent V) afin qu'un profil `250–450 Elo` joue réellement à profondeur 1 / très peu de nœuds et commette de vraies bévues humaines.
- **Ligue & Collection dédiées** : nouvelle ligue `debutant` (*Débutants & Premiers Pas*, `250 – 799`, token CSS `--league-debutant`) et nouvelle collection `beginner` (*Débutants (20)*) intégrées dans la Galerie, le Sélecteur de partie, les Cartes, l'Inspecteur et l'Adversaire Mystère.
- `npm run typecheck`, `npm test` (serveur + web) et `npm run build` 100 % verts.

## 2. Delta de Spécification (`specs/02-personnalites.md`)

### ADDED
- **Nouvelle collection `beginner` (*Débutants*)** : 20 personnalités (`10` `rodent4`, `10` `rodent5`), plage Elo `250 – 790`, `unboundedStrength = 0`.
- **Nouvelle ligue `debutant` (*Débutants & Premiers Pas*, libellé court `Débutant`, plage `250 – 799`)** en tête de `PERSONALITY_LEAGUES` (`shared/src/personality.ts`), associée au token `--league-debutant`.
- **Champ optionnel `searchLimit?: { depth?: number; nodes?: number }` sur `OfficialPersonalityMeta`** : lorsque défini sur une personnalité officielle non-Lc0, `EngineOrchestrator` transmet ce budget borné (`depth` / `nodes`) à `proc.go(...)` à la place de la recherche libre, et trace la limite dans `engine.log`.
- **Palier `< 600 Elo` dans `maxRepertoirePliesForElo`** : retourne `2` demi-coups (un seul coup théorique par camp) sous `600` Elo, puis `4` pour `600 – 1099`.

### MODIFIED
- **Galerie Officielle** : passe de **166** à **186 personnalités officielles uniques** (`93` `rodent4`, `76` `rodent5`, `17` `lc0`), réparties en **7 collections** (`cercle`, `beginner`, `grandmaster`, `celebrity`, `fantasy`, `extreme`, `maia`) et **6 ligues**.
- **Sérialisation `.txt` (`renderOfficialPersonalityFile`)** : pour une personnalité non-Lc0 bridée dont `elo < 800`, `UCI_Elo` écrit dans le fichier `.txt` est borné au plancher UCI du moteur (`Math.max(800, spec.elo)`) tout en conservant `spec.elo` dans l'en-tête commentaire et dans les métadonnées UI/matchmaking.

### REMOVED
- Aucune suppression.

## 3. Roster Proposé (20 Personnalités Débutantes)

| # | Moteur | Nom | Épithète | Elo | Tempérament | Calibrage `searchLimit` |
|---:|---|---|---|---:|---|---|
| 1 | Rodent IV | **Léo Martin** | L’Apprenti du Mercredi | 250 | Agressif | `depth: 1, nodes: 12` |
| 2 | Rodent V | **Timéo Garnier** | Le Petit Moussaillon | 280 | Agressif | `depth: 1, nodes: 15` |
| 3 | Rodent IV | **Mamie Odette** | La Joueuse du Dimanche | 310 | Solide | `depth: 1, nodes: 18` |
| 4 | Rodent V | **Papi Roger** | Le Nostalgique du Camping | 340 | Solide | `depth: 1, nodes: 22` |
| 5 | Rodent IV | **Kévin « Coup du Berger »** | Le Chasseur de Mat en 4 | 370 | Piégeux | `depth: 1, nodes: 25` |
| 6 | Rodent V | **Maya Sorensen** | L’Impatiente de la Dame | 400 | Romantique | `depth: 1, nodes: 30` |
| 7 | Rodent IV | **Inès Benjelloun** | La Rêveuse des Diagonales | 430 | Romantique | `depth: 1, nodes: 35` |
| 8 | Rodent V | **Benoît Mercier** | Le Défenseur Crispé | 460 | Prophylactique | `depth: 1, nodes: 40` |
| 9 | Rodent IV | **Tonton Patrick** | Le Roi des Pions | 490 | Agressif | `depth: 1, nodes: 45` |
| 10 | Rodent V | **Lina Haddad** | La Curieuse du Club Scolaire | 520 | Tactique | `depth: 1, nodes: 55` |
| 11 | Rodent IV | **Zoé Lefèvre** | La Fanatique des Cavaliers | 550 | Tactique | `depth: 1, nodes: 65` |
| 12 | Rodent V | **Sébastien Durand** | Le Joueur de Pause-Café | 580 | Agressif | `depth: 2, nodes: 120` |
| 13 | Rodent IV | **Moussa Traoré** | Le Prudent du Square | 610 | Prophylactique | `depth: 2, nodes: 140` |
| 14 | Rodent V | **Amina Diop** | L’Apprentie Stratège | 640 | Positionnel | `depth: 2, nodes: 180` |
| 15 | Rodent IV | **Camille Roussel** | La Collectionneuse de Pions | 670 | Piégeux | `depth: 2, nodes: 200` |
| 16 | Rodent V | **Lucas Perrot** | Le Piégeur Maladroit | 700 | Piégeux | `depth: 2, nodes: 250` |
| 17 | Rodent IV | **Hugo Chevalier** | L’Échangeur Compulsif | 730 | Universel | `depth: 2, nodes: 280` |
| 18 | Rodent V | **Élodie Marchal** | La Combattante du Vendredi | 750 | Tactique | `depth: 2, nodes: 340` |
| 19 | Rodent IV | **Nora Belkacem** | L’Élève Appliquée | 780 | Positionnel | `depth: 2, nodes: 420` |
| 20 | Rodent V | **Bastien Faure** | Presque au Club | 790 | Universel | `depth: 2, nodes: 480` |

## 4. Décisions Validées (One-Way Doors)
- Validées par l'utilisateur le 2026-12-11 :
  1. Ajout de la ligue `debutant` (`250 – 799`) et de la collection `beginner` (*Débutants (20)*).
  2. Calibrage sous 800 Elo via `searchLimit` (`depth` / `nodes`) dans `EngineOrchestrator` + plancher `UCI_Elo = 800` dans les `.txt`.

## 5. Découpage & Suivi des Tranches
- [x] **T1 — Types partagés, calibrage `EngineOrchestrator` / `openingRepertoire`, `beginnerPersonalities.ts` & 20 fichiers `.txt`**
  `[Two-Way] · [Runtime] · [~450 lignes / 6 fichiers source + 20 .txt] · [Seams checked: Yes]`
- [x] **T2 — Intégration UI (Galerie, Sélecteur, Cartes, Inspecteur, Badges, CSS `--league-debutant`)**
  `[Two-Way] · [Static] · [~90 lignes / 6 fichiers UI] · [Seams checked: Yes]`
- [x] **T3 — Génération & optimisation `480×600` `.webp` des 20 portraits studio (`web/public/portraits/beginner/`)**
  `[Two-Way] · [Static] · [20 assets .webp] · [Seams checked: N/A]`
- [x] **T4 — Tests (`rodentCatalog`, `openingRepertoire`, `api`, test unitaire `searchLimit`), fusion dans `specs/02-personnalites.md`, `typecheck`, `test` & `build`**
  `[Two-Way] · [Static] · [~80 lignes / 4 fichiers de test + specs] · [Seams checked: Yes]`

## 6. Journal de Preuves
- **Fichiers créés / modifiés** :
  - `shared/src/personality.ts`, `server/src/personalities/beginnerPersonalities.ts`, `server/src/personalities/officialRegistry.ts`, `server/src/personalities/openingRepertoire.ts`, `server/src/match/engineOrchestrator.ts`
  - `data/personalities/rodent4/beg-r4-*.txt` (10 fichiers) & `data/personalities/rodent5/beg-r5-*.txt` (10 fichiers)
  - `web/public/portraits/beginner/*.webp` (20 portraits `480×600`, `27 Ko` à `55 Ko`)
  - `web/src/styles/tokens.css`, `web/src/components/personality/{PersonalityBadges.ts,PersonalityCard.tsx,PersonalityInspector.tsx,PersonalityGalleryView.tsx,PersonalityPickerModal.tsx}`
  - `server/tests/{rodentCatalog,api}.test.ts`, `specs/02-personnalites.md`
- **Commandes & résultats réels** :
  - `npm run typecheck` : **0 erreur** (`shared`, `server`, `web`).
  - `npm test` : **145/145 serveur** (`30/30` fichiers) + **154/154 web** (`43/43` fichiers) verts.
  - `npm run build` : **build Vite production vert**.

## 7. Prochaine Tranche
Aucune (`TERMINÉ`).
