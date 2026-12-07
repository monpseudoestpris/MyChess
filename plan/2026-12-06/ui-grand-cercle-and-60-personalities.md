# Refonte UI « Grand Cercle Contemporain » & Système des 60 Personnalités (Rodent IV & V)

Créé le : 2026-12-06 · Statut : TERMINÉ

## Demande & Objectif Vérifiable
1. **Refonte complète de l'interface** : direction esthétique *Grand Cercle Contemporain* (Obsidienne profonde & Or Champagne brossé, typographies locales embarquées, zéro emoji d'interface, zéro kicker, ergonomie épurée et adaptative sur 100 % des écrans).
   - Critère : `DESIGN.md`, fontes locales dans `web/public/fonts/`, scènes adaptatives (Galerie pleine largeur pour Personnalités, panneau droit en 3 onglets pour Partie, popover Apparence sur le plateau), toutes vues (`Bases`, `Ouvertures`, `Finales`, `Problèmes`, `Compétition`, modales) harmonisées et vérifiées visuellement.
2. **60 Personnalités officielles (30 Rodent IV + 30 Rodent V)** :
   - Critère : 60 personnages originaux uniques (zéro doublon entre R4 et R5), répartis en 5 ligues de 6 joueurs (`cafe`, `club`, `tournoi`, `maitre`, `elite`) de 820 à 2860 Elo, Elo strictement fixé et verrouillé, photo portrait studio `.webp`, carte riche (biographie, tempérament, citation, point faible, ouvertures favorites, 4 jauges), palmarès `V/N/D` + sceau « Vaincu ».

## Décisions Validées (One-Way Doors)
- **D1** : Esthétique **Grand Cercle Contemporain** (sombre obsidienne `#090a0d`/`#13161d`, or champagne `#cfa861`, texte ivoire `#f2ede4`), fontes embarquées `Noto Serif Display`, `Noto Sans`, `Noto Sans Mono`.
- **D2** : Architecture adaptative : rail latéral gauche, vue pleine largeur pour la Galerie Personnalités, onglets `Match | Coups & Analyse | Conseil` + barre de match épinglée en Partie, popover Apparence plateau.
- **D3** : 60 personnages originaux uniques (30 Rodent IV `r4-01..30` + 30 Rodent V `r5-01..30`).
- **D4** : 60 portraits photographiques Studio Clair-Obscur Chaud (Éditorial Leica) générés en planches 2×2 et découpés en `.webp` 480×600 dans `web/public/portraits/{rodent4,rodent5}/`.
- **D5** : 5 ligues équilibrées (6 joueurs/ligue/moteur), Elo fixé et verrouillé en Partie et en Compétition (`UCI_LimitStrength=true`, `UCI_Elo=<elo_carte>`).
- **D6** : Carte riche (photo, nom, surnom, origine, Elo/ligue, tempérament, 4 jauges, citation, bio, point faible, ouvertures favorites) + `PlayerBanner` sobre en match avec fiche ouvrable en 1 clic.
- **D7** : Galerie Officielle protégée en lecture seule (remplace les 30 `archetype-*.txt` génériques) + onglet séparé « Atelier Sur-Mesure » préservant l'éditeur complet de curseurs UCI et les créations perso.
- **D8** : Lancement de partie centré Adversaire (Modale sélecteur visuel + Couleur + Pastilles cadence) + Mode « Adversaire Mystère » (tire l'une des 60 personnalités cachée jusqu'à la fin) + Mode « Duel libre » (Humain vs Humain ou Moteur vs Moteur).
- **D9** : Palmarès `V/N/D` persisté par personnalité dans `ProfileStore` (`duels`), hors parties avec annulation de coup (`undoUsed`).
- **D10** : Harmonisation complète de 100 % des écrans d'étude et des modales.

## Découpage & Suivi des Tranches
- [x] **T1 – Domaine partagé, catalogue des 60 personnalités & fichiers UCI** (`shared/src/personality.ts`, `shared/src/competition.ts`, `officialPersonalitiesR4.ts`, `officialPersonalitiesR5.ts`, `officialRegistry.ts`, `data/personalities/*`, `rodentCatalog.test.ts`).
  `Two-Way · Static · ~500 lines / 6 files · Seams checked: Yes (rodentCatalog.test.ts)`
- [x] **T2 – Backend : Orchestrateur Elo fixe, matchmaker officiel & palmarès** (`personalityRepository.ts`, `apiRouter.ts`, `engineOrchestrator.ts`, `matchmaker.ts`, `profileStore.ts`, `apiClient.ts`).
  `Two-Way · Runtime · ~250 lines / 6 files · Seams checked: Yes (api.test.ts, competition.test.ts)`
- [x] **T3 – Génération & traitement des 60 portraits studio clair-obscur** (`web/public/portraits/rodent4/*.webp`, `web/public/portraits/rodent5/*.webp`).
  `Two-Way · Static · 60 assets WebP + 1 script scratch · Seams checked: N/A`
- [x] **T4 – Design system « Grand Cercle », fontes locales & scène plateau** (`DESIGN.md`, `web/public/fonts/`, `tokens.css`, `layout.css`, `Icon.tsx`, `ChessBoardContainer.tsx`, `BoardAppearancePopover.tsx`, `PlayerBanner.tsx`).
  `Two-Way · Static · ~460 lines / 6 files · Seams checked: Yes (themes.test.ts, capturedPieces.test.ts)`
- [x] **T5 – Galerie pleine scène des 60 personnalités & Atelier Sur-Mesure** (`PersonalityCard.tsx`, `PersonalityInspector.tsx`, `PersonalityCardModal.tsx`, `PersonalityGalleryView.tsx`, `PersonalityStudio.tsx`).
  `Two-Way · Runtime · ~490 lines / 6 files · Seams checked: N/A`
- [x] **T6 – Nouvelle Partie, sélecteur visuel, Mode Mystère, onglets Partie & Compétition** (`PersonalityPickerModal.tsx`, `NewGameControls.tsx`, `RandomOpponentPanel.tsx`, `useChessApp.ts`, `App.tsx`, `CompetitionPanel.tsx`).
  `Two-Way · Runtime · ~500 lines / 6 files · Seams checked: Yes`
- [x] **T7 – Harmonisation Bases, Ouvertures, Finales, Problèmes, Modales & vérification finale** (`GameViewerPanel`, `OpeningTrainerPanel`, `EndgameTrainerPanel`, `PuzzlePanel`, modales, contrôle visuel navigateur, `adversarial-verify`, `README.md`, `HANDOFF.md`).
  `Two-Way · Runtime · ~320 lines / 6 files · Seams checked: Yes`

## Journal de Preuves
- T1 : `shared/src/personality.ts`, `shared/src/competition.ts`, `officialPersonalitiesR4.ts` (30 fiches), `officialPersonalitiesR5.ts` (30 fiches), `officialRegistry.ts`, 60 fichiers `data/personalities/{rodent4,rodent5}/r{4,5}-*.txt`, suppression des 30 `archetype-*.txt` ; `npm run typecheck` OK, `rodentCatalog.test.ts` 5/5 OK, `npm test --workspace=server` 52/52 OK.
- T2 : `personalityRepository.ts`, `matchmaker.ts`, `profileStore.ts`, `engineOrchestrator.ts`, `apiRouter.ts`, `apiClient.ts`, `competition.test.ts` (+1 test + duel HTTP), `api.test.ts` (+1 test lecture seule & Rodent UCI_Elo) ; `npm run typecheck` OK, `npm test` 54 serveur + 60 web = 114/114 OK.

- T3 : 15 planches 2×2 générées (5 vagues de 3 sous-agents `image-generator`), découpées en 60 portraits `.webp` 480×600 (`web/public/portraits/rodent4/r4-*.webp`, `rodent5/r5-*.webp`), inspectées visuellement ; `rodentCatalog.test.ts` 5/5 OK (vérifie l'existence et la taille > 4 Ko des 60 WebP).

- T4 : `DESIGN.md`, 11 fontes Noto copiées dans `web/public/fonts/`, `tokens.css`, `layout.css`, `Icon.tsx`, `BoardAppearancePopover.tsx`, `ChessBoardContainer.tsx`, `PlayerBanner.tsx` ; `npm run typecheck` OK, `npm test --workspace=web` 60/60 OK.

- T5 : `PersonalityBadges.ts`, `PersonalityCard.tsx`, `PersonalityInspector.tsx`, `PersonalityCardModal.tsx`, `PersonalityGalleryView.tsx`, `PersonalityStudio.tsx` ; `npm run typecheck` OK.

- T6 : `PersonalityPickerModal.tsx`, `NewGameControls.tsx`, `RandomOpponentPanel.tsx` (Mode Mystère avec révélation finale), `useChessApp.ts` (`undoUsed`, `officialPersonalities`), `App.tsx` (`PlayerBanner`, onglets `Match | Coups & Analyse | Conseil`, scène `studio-full`, enregistrement auto palmarès), `CompetitionPanel.tsx` (carte adversaire avec portrait & enjeu FIDE) ; `npm run typecheck` OK, `npm test` 54 + 60 = 114/114 OK.

- T7 : Suppression des derniers emojis/couleurs obsolètes (`AdvisorPanel`, `FilePickerModal`, `GameViewerPanel`, `GuessMoveControls`, `EndgameTrainerPanel`, CSS modules) ; vérification visuelle navigateur complète (`1440×900` et `390×844` sur `127.0.0.1:5179` : 0 erreur JS, 0 erreur HTTP `/api/*`, 61 `<img>` chargées sans échec, 0 débordement horizontal, correctif mobile onglets dans `layout.css`), `README.md` et `HANDOFF.md` mis à jour, `npm run typecheck && npm test && npm run build` verts après dernière édition.

## Prochaine Tranche
Aucune.
