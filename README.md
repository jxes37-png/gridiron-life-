# Gridiron Life 🏈

Un RPG de vie 2D sur mobile où tu incarnes un joueur de football américain **de sa naissance à sa reconversion** : enfance, junior, collège, lycée, université, NFL, retraite, héritage.

Inspiré des **Sims** et de **BitLife**, avec un ancrage réel : villes, universités et équipes NFL réelles (noms en texte, sans logos).

## Vision

- **Personnification complète** : prénom, nom, carnation, ethnie d'origine, ville/pays de naissance, taille adulte visée… et **re-personnalisation en cours de jeu** (coiffure, barbe, tatouages, style vestimentaire, accessoires).
- **Physique vivant** : croissance de la taille jusqu'à l'âge adulte, **poids évolutif** selon tes choix (musculation, nutrition, blessures, retraite), avec un impact réel sur tes stats, ton poste et ta santé.
- **Carrière complète** : recrutement au lycée, bourses universitaires, combine, draft, contrats, blessures, déclin, retraite, reconversion et vote au Hall of Fame.
- **Vie perso** : relations (parents, coach, agent, conjoint, rival), sponsors, médias, finances et risque de faillite après la carrière.
- **Matchs simulés** play-by-play avec **choix clés** (appels de jeu, 4e down, gestion du clock).
- **Sessions courtes** : boucle hebdomadaire, sauvegarde automatique locale.

## Stack

- Web mobile-first (HTML/CSS/JS, modules ES), **zéro dépendance**, aucun build.
- Rendu 2D : avatar pixel-art généré sur `<canvas>`, interface en cartes tactiles.
- Logique de jeu 100 % découplée du DOM pour être testée sous Node.

## Lancer le jeu

```bash
# Simple serveur statique (ou ouvre index.html dans un navigateur)
python3 -m http.server 8080
# puis http://localhost:8080
```

## Tests

```bash
node --test tests/
```

Les tests simulent des centaines de carrières complètes (naissance → héritage) pour vérifier la robustesse du moteur : stats bornées, croissance, poids/IMC, draft, contrats, retraite, finances.

## Structure

```
index.html          Point d'entrée mobile
css/style.css       Thème sombre, cartes, navigation basse
js/data/            Données réelles : équipes NFL, universités, villes, noms
js/core/            Moteur pur : état, temps, stats, matchs, carrière, événements
js/ui/              Écrans tactiles + avatar canvas personnalisable
tests/              Tests unitaires + simulations de carrières (Node)
```

## Licence

Projet personnel. Les noms d'équipes, d'universités et de villes sont utilisés à des fins descriptives ; aucun logo ni asset officiel n'est inclus.
