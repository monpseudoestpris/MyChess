# Plan — Pack de 8 Personnalités « Extrêmes » Caricaturées (Rodent IV & V)

Créé le : 2026-12-09 · Statut : TERMINÉ

## 1. Demande & Objectif Vérifiable
Ajouter une nouvelle collection officielle **`extreme` (« Extrêmes »)** de **8 adversaires d'entraînement aux curseurs UCI poussés à leurs valeurs limites** (`0`/`500`, `-100`/`+100`, `-256`/`+256`, et `hceWeight = 245..256` sur Rodent V pour maximiser l'expression du style) :
- **Rodent IV (4)** :
  1. **Kenji « Vent Divin »** (*L'Aviateur Kamikaze*, `1850 Elo`) — `OwnAttack=500`, `KingTropism=500`, `PawnStorm=500`, `OppAttack=10`, `PawnShield=5`, `Material=60`, `ExchangeImbalance=-50`, `Contempt=100` (*Gambit Muzio* / *Gambit Letton*).
  2. **Barnabé Tremblemain** (*Le Grand Pleutre*, `1380 Elo`) — `OppAttack=500`, `PawnShield=500`, `OwnAttack=0`, `PawnStorm=0`, `Space=15`, `Contempt=-100`, `KeepQueen=-50`, `KeepRook=-50` (*Système Hippopotame* / *Défense Hippopotame*).
  3. **Séraphin Grippesou** (*L'Avare Glouton*, `1680 Elo`) — `Material=500`, `PawnValueMg=200`, `QueenValueMg=1500`, `KeepPawn=100`, `OwnMobility=25`, `PrimaryPstWeight=20` (*Gambit Dame* / *Gambit Dame Accepté*).
  4. **Maître Séverin l'Équarrisseur** (*Le Simplificateur Maniaque*, `2060 Elo`) — `KeepQueen=-50`, `KeepRook=-50`, `KeepBishop=-50`, `KeepKnight=-50`, `KeepPawn=90`, `PassedPawns=460`, `PawnStructure=460` (*Variante d'Échange Espagnole* / *Finale Berlinoise*).
- **Rodent V (4)** :
  5. **Baron Von Boulet** (*La Charge Sans Marche Arrière*, `1980 Elo`) — `hceWeight=250`, `nnueWeight=35`, `forwardness=256`, `kingTropism=256`, `likesClosed=-256`, `OppSafety=500`, `OwnThreats=500`, `OwnSafety=15` (*Gambit Danois* / *Défense Scandinave*).
  6. **Madame Paranoïa** (*L'Étouffeuse Prophylactique*, `2180 Elo`) — `hceWeight=245`, `nnueWeight=45`, `OppMobility=500`, `OppThreats=500`, `OppPassers=500`, `OppPST=460`, `OppSafety=10` (*Est-Indienne Petrossian* / *Défense Caro-Kann*).
  7. **Docteur Chaos** (*Le Saboteur de Théorie*, `1740 Elo`) — `hceWeight=256`, `nnueWeight=25`, `OwnPST=0`, `OwnPawns=0`, `OwnThreats=470`, `forwardness=195`, `likesClosed=-195` (*Attaque Grob* / *Défense Owen*).
  8. **Général Tortue** (*Le Bunker Cadenassé*, `1520 Elo`) — `hceWeight=250`, `nnueWeight=35`, `likesClosed=256`, `forwardness=-256`, `kingTropism=-256`, `OwnSafety=500`, `OwnPawns=500`, `OppSafety=0` (*Système Colle* / *Défense Française*).

## 2. Décisions Validées (One-Way Doors)
- Extension additive de `OfficialPersonalityMeta.collection` avec `'extreme'`.
- Respect strict de la charte visuelle `DESIGN.md` / `impeccable` : portrait d'aviateur vintage en casque de cuir, lunettes de laiton et écharpe de soie blanche sur fond obsidienne, **sans aucun emblème militariste, drapeau à rayons ni insigne de guerre**.

## 3. Découpage & Suivi des Tranches
- [x] **T1 — Spécifications `extremePersonalities.ts`, registre & 8 fichiers `.txt`**
  `[Two-Way] · [Static] · [~320 lignes / 11 fichiers] · [Seams checked: Yes]`
- [x] **T2 — 8 Portraits studio `.webp` (`480×600`) & filtres/badges UI « Extrêmes »**
  `[Two-Way] · [Runtime] · [~55 lignes / 4 fichiers UI + 8 assets] · [Seams checked: Yes]`
- [x] **T3 — Mise à jour des tests catalogue/répertoire (`152` personnalités), `typecheck` & `build`**
  `[Two-Way] · [Static] · [~25 lignes / 2 fichiers de test] · [Seams checked: Yes]`

## 4. Journal de Preuves
- **Fichiers créés / modifiés** :
  - `shared/src/personality.ts`, `server/src/personalities/extremePersonalities.ts`, `server/src/personalities/officialRegistry.ts`
  - `data/personalities/rodent4/extreme-{kenji-kamikaze,barnabe-pleutre,seraphin-grippesou,equarrisseur-finales}.txt`
  - `data/personalities/rodent5/extreme-{baron-boulet,madame-paranoia,docteur-chaos,general-tortue}.txt`
  - `web/public/portraits/extreme/{kenji-kamikaze,barnabe-pleutre,seraphin-grippesou,equarrisseur-finales,baron-boulet,madame-paranoia,docteur-chaos,general-tortue}.webp` (`480×600`, `20 Ko` à `48 Ko`)
  - `web/src/components/personality/{PersonalityCard,PersonalityInspector,PersonalityGalleryView,PersonalityPickerModal}.tsx`
  - `server/tests/{rodentCatalog,api}.test.ts`
- **Commandes & résultats réels** :
  - `npx vitest run --reporter=basic server/tests/rodentCatalog.test.ts server/tests/openingRepertoire.test.ts server/tests/api.test.ts` : **26/26 tests verts** (`152` personnalités au registre dont `141` Rodent + `11` Lc0/Maia, 100 % des options UCI et ouvertures validées, 8 portraits `.webp > 4 Ko`).
  - `npm run typecheck` : **0 erreur TypeScript**.
  - `npm run build` : **build Vite production vert**.

## 5. Prochaine Tranche
Aucune (`TERMINÉ`). Prochain volet de la feuille de route : **Pack B — Boucle Mémorielle : Mes Gaffes → Flashcards SRS & Cartographie des Faiblesses**.
