# HANDOFF

## 1. Aperçu du Projet
GUI d'échecs locale (Node/React/Three.js) pour moteurs UCI Rodent IV/V : éditeur de personnalités, 2D/3D, plateaux extensibles. Voir README.md.

## 2. Santé de Référence
typecheck vert, 17 tests serveur + 10 web verts, build web OK. Parcours navigateur validé (ajout moteur, partie, 3D, analyse, studio) avec le moteur de démo.

## 3. Plan Actif
plan/2026-12-04/rodent-chess-gui.md (T0–T3b faites, T4 finition restante)

## 4. Travaux Ponctuels Récents
Aucun.

## 5. Risques & Blocages Connus
- Jamais testé avec de vrais binaires Rodent IV/V : le format exact des personnalités et le catalogue sont à valider.
- Dev : backend et Vite doivent tourner dans le même environnement réseau (sinon proxy 500).
- Port 3001 occupé sur la machine : backend sur 3101.
- Annuler un coup ne restaure pas la pendule.
- Visuel refait (T5) : pièces 2D SVG dérivées des profils 3D, UI encre/laiton. Polices = pile serif système (pas de webfont) ; bundle web >500 Ko.

## 6. Prochaine Action Immédiate
Tester avec vos binaires Rodent IV/V, corriger le catalogue/format, puis validation visuelle par l utilisateur.
