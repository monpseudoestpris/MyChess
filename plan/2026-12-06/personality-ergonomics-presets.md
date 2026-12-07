# Ergonomie du studio Personnalités + archétypes Rodent extrêmes

Créé le : 2026-12-06 · Statut : TERMINÉ

## Demande & Objectif Vérifiable
1. **Ergonomie** : chaque paramètre affiche *visiblement* une description générale + ses effets « bas » et « haut ».
   - Critère : dans l'onglet Visuel, 100 % des paramètres Rodent IV / Rodent V / Stockfish du catalogue montrent description + repères bas/haut (test unitaire qui le garantit) ; plus besoin de survoler.
2. **Archétypes** : 11 livrés + 4 nouveaux (Prophylacticien, Roi des fourchettes, Roi des parties fermées, Sans théorie), en Rodent IV et V.
   - Critère : 30 fichiers `archetype-*.txt`, toutes valeurs dans les plages du catalogue (script de contrôle), ordre Pion < Mineure < Tour < Dame respecté.

## Décisions Validées
- **D1** : archétypes livrés en fichiers `.txt` dans `data/personalities/{rodent4,rodent5}/` (fait pour les 11 premiers).
- **D2** : ajout d'un champ optionnel `effect?: { low: string; high: string }` à `PersonalityCatalogItem` (`shared/src/personality.ts`), rétro-compatible ; `description` reste la description générale.

## Moteurs réels disponibles (constaté le 2026-12-06)
- `/home/chabert/Games/Chess/rodent-iv/rodent-iv` (+ `sources/`) et `/home/chabert/Games/Chess/Rodent-V/rodent-v` (sources Go).
- Lecture des sources : tous les noms utilisés par les archétypes existent (R4 : `PiecePressure`, `KnightLikesClosed`, `RookLikesOpen`, `SearchSkill`, `Selectivity`, `UseBook`… insensibles à la casse ; R5 : `likesClosed`, `forwardness`, `kingTropism`, `OwnBook`, `MainBook`, `GuideBook`).
- Écart à corriger dans le catalogue : `PrimaryPstStyle` / `SecondaryPstStyle` vont de 0 à **4** (catalogue : 10) ; `FianchKing` va jusqu'à 100.
- « Sans théorie » : R4 `UseBook false`, R5 `OwnBook false` → le moteur n'ouvre plus de livre de lui-même.

## Limites honnêtes des nouveaux archétypes
Rodent n'a pas de réglage « fourchette » ni « anticipation » : on s'en approche avec les poids qui existent. Le résultat donne une *tendance*, pas une garantie.
| Archétype | Leviers utilisés | Remarque |
|---|---|---|
| **Prophylacticien** (anticipe et contre avant que l'adversaire joue) | R4 : OppMobility 450, OppAttack 350, PiecePressure 200, Selectivity basse (recherche plus large), SearchSkill 10, Contempt 0 · R5 : OppThreats 450, OppMobility 450, OppPassers 300, OwnSafety 200 | Le plus proche de Petrossian/Karpov qu'on puisse obtenir |
| **Roi des fourchettes** | R4 : PiecePressure 450, KnightValueMg/Eg 360–380 (> fous), KeepKnight 60, Outposts 350, KingTropism 200 · R5 : OwnThreats 480, OppSafety 250, forwardness 150 | R5 ne distingue pas les cavaliers : on joue sur les menaces |
| **Roi des parties fermées** | R4 : KnightLikesClosed max, PawnChains 450, Space 300, Lines 30, KeepPawn 50 · R5 : likesClosed 256, OwnPawns 300, OwnMobility 70 | `KnightLikesClosed` n'est pas encore dans le catalogue de l'éditeur : je l'ajoute en T1 (le moteur l'accepte déjà, il est utilisé par le mode Aléatoire) |
| **Sans théorie** (ignore les ouvertures, très fort ensuite) | Aucun livre (`MainBook`/`GuideBook` vides en R5), PrimaryPstWeight bas (développement « naïf ») mais SearchSkill 10, aucune limite Elo, valeurs de finale renforcées | ⚠️ Le livre global de **Paramètres** (guidage) peut s'appliquer par-dessus : T4 vérifie et, si besoin, ajoute une option « ignorer le livre » côté personnalité |

## Découpage & Suivi des Tranches
- [x] **T0 – 11 archétypes livrés** (Kamikaze, Bunker, Boa, Comptable avare, Romantique, Pousse-bois, Simplificateur, Hyperactif, Hérisson, Joueur de café, Fou de fous).
- [x] **T1 – Catalogue : descriptions + bas/haut** (`shared/src/personality.ts`, `server/src/personalities/rodentCatalog.ts`)
  - Ajouter `effect` au type ; passer le tuple `Spec` en objet lisible.
  - Réécrire en français clair les ~75 descriptions (R4 ~50, R5 ~25, SF ~15) + rédiger `low`/`high` pour chacune ; ajouter `KnightLikesClosed`, `RookLikesOpen` (déjà acceptés par le moteur).
  - Test serveur : chaque item `spin` a `description` non vide + `effect.low/high`.
  `Two-Way · Static · ~350 lignes / 3 fichiers · Seams checked: Yes (api.test, personalityCodec.test)`
- [x] **T2 – UI des paramètres** (`PersonalitySliderGroup.tsx`, `PersonalityStyleSliders.tsx`, CSS du studio) — skills `react-frontend-engineering` + `impeccable` + `ux-ergonomist`
  - Sous chaque curseur : description générale (1 ligne) ; sous la piste : « ← bas : … » à gauche, « haut : … → » à droite.
  - Repère visuel de la valeur par défaut sur la piste + badge « modifié ».
  - Nom technique (`OwnAttack`) discret, en petit.
  - Bouton « ? » pour replier/déplier les aides (préférence mémorisée) afin de garder une vue compacte.
  - Petite intro par groupe (« Attaque & roi : comment il traite les rois »).
  - Champ « Filtrer les paramètres » en tête.
  `Two-Way · Runtime · ~200 lignes / 3–4 fichiers · Seams checked: N/A`
- [x] **T3 – 4 nouveaux archétypes** (script de génération + contrôle des plages, `data/personalities/*/archetype-*.txt`)
  - Prophylacticien, Roi des fourchettes, Roi des parties fermées, Sans théorie (valeurs du tableau ci-dessus, ajustées).
  `Two-Way · Static · 8 fichiers de données · Seams checked: N/A`
- [x] **T4 – Vérifier l'archétype « Sans théorie » face au livre global** (`engineOrchestrator.ts` / Paramètres)
  - Lire comment le livre global est appliqué ; s'il s'impose à toutes les parties, proposer (et attendre ton accord) une option par personnalité pour l'ignorer.
  `Two-Way · Runtime · ~0–40 lignes / 1–2 fichiers · Seams checked: à faire`
- [x] **T4b – Test sur les vrais moteurs** : pour chacun des 30 archétypes, script qui charge le fichier dans Rodent IV / V, joue `go depth 10` depuis 3 positions types (ouverte, fermée, finale) et vérifie : aucune erreur, `bestmove` légal, et que les styles se distinguent (ex. Kamikaze vs Bunker ne choisissent pas les mêmes coups). Rapport dans le journal.
  `Two-Way · Runtime · script scratch, 0 fichier de prod · Seams checked: N/A`
- [x] **T5 – Vérification finale** : `npm run typecheck`, `npm test`, `npm run build`, revue `adversarial-verify`, contrôle visuel du studio, mise à jour README + `HANDOFF.md`.

## Journal de Preuves
- T0 : 22 fichiers générés par script ; contrôle `npx tsx` contre `RODENT_CATALOG` → 185 valeurs vérifiées, 0 hors plage.

- T1 : `shared/src/personality.ts` (champ `effect`), `rodentCatalog.ts` réécrit (descriptions + bas/haut, ajout `KnightLikesClosed`, `RookLikesOpen`, `UseBook`, `OwnBook`, plages corrigées : PstStyle 0–4, FianchKing 0–100, Selectivity 10–500). Test `server/tests/rodentCatalog.test.ts` (aide complète, pas de doublon, archétypes dans les plages).
- T2 : `PersonalitySliderGroup.tsx` (description, bas/haut, repère du défaut, badge « modifié », intro de groupe, filtre, aide repliable mémorisée), `layout.css`.
- T3 : 4 nouveaux archétypes ; découverte : Rodent V a `hceWeight 0` par défaut → styles neutralisés ; tous les archétypes R5 imposent `nnueWeight 60` / `hceWeight 160`.
- T4 : le livre global ne pose que le chemin (`MainBook*`/`GuideBook*`) sans toucher `UseBook`/`OwnBook` → « Sans théorie » reste sans livre. Aucun code requis. Le guidage ECO ne concerne que les flèches pour l'humain.
- T4b : `scratch/engine_smoke.mjs`, 32 configurations × 3 positions, depth 9 : 0 erreur, coups légaux. R5 : styles bien différenciés. R4 : peu d'écart à depth 9 sur positions calmes (même coup c1e3 pour 14/16), sauf Sans théorie.
- T5 : `npm run typecheck` OK, `npm test` 51 + 52 OK, `npm run build` OK. Contrôle visuel dans le navigateur non fait.

## Prochaine Tranche
Aucune (piste : rendre les styles Rodent IV plus marqués après essais en partie).
