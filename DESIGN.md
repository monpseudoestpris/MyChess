# DESIGN.md — Grand Cercle Contemporain (SquareOne)

## 1. Intention & Mode
SquareOne est une interface d'échecs locale de précision et de caractère (*Operate + Experience*).
La direction **Grand Cercle Contemporain** marie la retenue d'un instrument de haute horlogerie et la chaleur feutrée d'un grand cercle d'échecs contemporain : l'échiquier et les portraits des 60 adversaires dominent la scène, tandis que les commandes se replient dans une géométrie sobre et sans bruit visuel.

## 2. Palette & Surfaces (Obsidienne & Or Champagne)
- **Fond principal** : `#090a0d` (obsidienne profonde, sans gradient criard)
- **Surfaces hiérarchisées** :
  - Rail & panneaux latéraux : `#101217` / `#13161d`
  - Contrôles & tuiles au repos : `#191d26`
  - État survolé / élevé : `#212632`
  - Puits profonds (inputs, pendules, listes) : `#0b0d11`
- **Or Champagne brossé** :
  - Accent principal : `#cfa861` (`--accent`)
  - Accent vif / actif : `#e5c481` (`--accent-hi`)
  - Encre sur or : `#141008` (`--accent-ink`)
- **Typographie sur fond sombre** :
  - Texte principal (ivoire chaud) : `#f2ede4`
  - Texte secondaire : `#c5bfb4`
  - Texte discret (contraste ≥ 4.5:1) : `#989287`
- **États sémantiques** :
  - Succès / gain : `#6fd18e`
  - Alerte / risque : `#e8b85a`
  - Erreur / perte : `#e7786a`
- **Ligues des 60 Personnalités** :
  - `cafe` (Initiés & Café) : `#b58c63`
  - `club` (Cercle & Club) : `#7ca6b8`
  - `tournoi` (Tournoi) : `#8ab88b`
  - `maitre` (Candidats & Maîtres) : `#b88fd4`
  - `elite` (Grands Maîtres & Élite) : `#e5c481`

## 3. Typographie Locale Embarquée (`web/public/fonts/`)
- **Display éditorial (`--display`)** : `Noto Serif Display` (titres de vues, noms des personnalités, résultats de partie, pendules grand format).
- **Corps & UI (`--font`)** : `Noto Sans` (13.5px / 1.5, lisibilité nette, boutons, formulaires).
- **Données & Notation (`--mono`)** : `Noto Sans Mono` avec `font-variant-numeric: tabular-nums` obligatoire sur tous les Elos, pendules, scores centipions et compteurs `V/N/D`.

## 4. Règles Strictes de Construction (`craft-floor`)
- **Pas de kickers / eyebrows** au-dessus des titres.
- **Pas de texte en dégradé**.
- **Pas de bordures unilatérales** (`border-left` d'accent) sur des boîtes arrondies.
- **Pas d'emojis d'interface** : uniquement les icônes SVG cohérentes de `Icon.tsx` (`strokeWidth=1.75`).
- **Pas de cartes imbriquées** dans des cartes : utiliser des séparateurs fins (`1px solid var(--border)`), des fonds teintés ou des onglets nets.
- **Ergonomie & 5 états** : chaque vue gère chargement, vide, erreur actionnable, action en cours et débordement (`min-width: 0`, troncature propre).
