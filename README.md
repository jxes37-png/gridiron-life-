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

### Option 1 — la plus simple (recommandée, aucun technique)

1. Récupère le fichier **`GridironLife.html`** à la racine du projet.
2. Ouvre-le avec ton navigateur (Chrome, Safari, Firefox…), sur **ordinateur ou téléphone**.

Aucune installation, aucun serveur : le jeu fonctionne **hors-ligne** et sauvegarde dans ton navigateur.

Sur GitHub : clique sur le fichier `GridironLife.html`, puis sur l'icône **« Download raw file »** (télécharger) en haut à droite, et enfin ouvre le fichier téléchargé.

### Option 2 — version développeur (modules ES)

```bash
python3 -m http.server 8080
# puis http://localhost:8080
```

### Régénérer le fichier autonome après une modification

```bash
npm run build
```

## Tests

```bash
npm test          # tests unitaires + simulations de carrières (Node, zéro dépendance)
```

Les tests vérifient la robustesse du moteur : stats bornées, croissance, poids/IMC, postes éligibles, matchs complets, sauvegarde, avatar (tous les styles), et 12 carrières complètes aléatoires (naissance → héritage).

## Outils d'équilibrage

```bash
node tests/sim.mjs 50           # 50 carrières aléatoires + répartition des rangs
node tests/manual-career.mjs 42 # carrière « joueur sérieux », année par année
```

## Structure

```
index.html            Point d'entrée mobile
css/style.css         Thème sombre, cartes, navigation basse
js/data/              Données réelles : 32 équipes NFL, 60 universités, villes, noms
js/data/events.js     Événements de vie, dialogues et choix de carrière
js/core/              Moteur pur : état, temps, stats, physique, matchs, carrière
js/ui/                Écrans tactiles + avatar canvas personnalisable
js/main.js            Amorçage de l'application
tests/                Tests unitaires, simulations et outils d'équilibrage (Node)
```

## MVP inclus

- Création complète : prénom, nom, origine, carnation, ville/pays, taille adulte visée, coiffure. Dans un foyer à deux parents, au moins un parent porte le nom de famille du joueur.
- Re-personnalisation à tout moment : coiffure, barbe, tatouages (motif + zone), tenue, accessoires, avec prix.
- Croissance de la taille et **poids évolutif** (musculation, prise de masse, diète, blessures, retraite) avec IMC idéal par poste et modificateurs de stats.
- Étapes : enfance → junior → collège → lycée → université → NFL → retraite → reconversion → héritage.
- Choix de poste dès le junior : 20 filières explicites en attaque, défense, double rôle attaque/défense et équipes spéciales. Les filières hybrides utilisent plusieurs postes pendant les matchs, avec spécialisation à l’université ou en NFL selon la filière. WR/CB et WR/safety peuvent confirmer un double rôle en NFL.
- Recrutement à étoiles, offres de bourses, NIL, combine, draft, contrats, Pro Bowl, All-Pro, Super Bowl, Hall of Fame.
- Matchs play-by-play avec défis adaptés au poste et à la possession : options propres à chaque rôle, doubles rôles suivant la situation, ajustements défensifs et field goals réservés au kicker.
- Relations avec PNJ qui se souviennent, sponsors, médias, finances, investissements, faillite possible.
- Édition des PNJ à tout moment via le bouton **PNJ** du bandeau, l’onglet **PNJ** ou les boutons **Modifier** dans **Liens** : prénom, nom, lieu de naissance, âge évolutif, background, carnation, avatar 2D complet ou photo personnelle importée. Les noms modifiés se propagent dans les dialogues et liens familiaux, et les retouches sont conservées dans la sauvegarde.
- Sauvegarde automatique locale et méta-progression (points legacy = potentiel bonus).

## Photos de profil et avatars

- **Toi** : à la création ou dans l’onglet **Look**, choisis « 📷 Ma photo » : elle est recadrée en carré (256×256) et compressée, puis stockée dans ta sauvegarde. Tu peux revenir à l’avatar dessiné à tout moment, sans perdre les personnalisations.
- **Pendant la partie**, un **petit rond portrait** t’accompagne : en haut de l’écran (cliquable), dans les dialogues, pendant les matchs et dans l’onglet Relations.
- **Tes PNJ** ont par défaut un **avatar vectoriel aléatoire mais stable**, sans image intégrée au jeu. Le modèle distingue visuellement les femmes et les hommes par la silhouette, le visage, les sourcils, les cils, les lèvres, les coiffures et les barbes.
- **Les parents** sont harmonisés avec le joueur : carnation, couleur de cheveux et lieu de naissance communs par défaut, avec un écart d’âge plausible de 28 à 45 ans qui évolue chaque année. Tes modifications manuelles restent prioritaires.
- **Photo personnelle facultative** : dans l’éditeur de chaque PNJ, tu peux importer ta propre image. Elle est compressée et enregistrée uniquement dans ta sauvegarde locale ; tu peux revenir à l’avatar 2D à tout moment.

## Versions

- **Version courante** : suppression des 44 images PNJ intégrées, avatars vectoriels genrés et parents harmonisés, édition du lieu de naissance, et défis de match filtrés par poste et par situation. Le fichier autonome ne contient plus aucune photo PNJ.

- **v0.4.0** (tag Git `v0.4.0`) : **fiches d’identité attachées aux photos** (`genre`, `age`, `ethnie`, `carnation`, `description` dans un `.json` à côté de l’image). Les PNJ **héritent de l’identité de leur photo** (âge, genre, origine, prénom adapté, portrait vectoriel de secours assorti) et ont une **carte de première rencontre** avec grand portrait et description. Nouvelles origines et prénoms féminins, dont l’origine **antillaise/caribéenne**.
- **v0.3.0** (tag Git `v0.3.0`) : photo de profil au choix pour le joueur, portraits circulaires dans toute l’UI, portraits vectoriels uniques par PNJ et banque de photos PNJ par dossiers de rôles (intégrées au fichier autonome via `npm run build`).
- **v0.2.0** (tag Git `v0.2.0`) : **avatar 2D vectoriel style BitLife** — fini le pixel-art : visage lissé avec dégradés, yeux et expressions qui suivent le moral, coiffures et barbes en courbes, tatouages vectoriels (dont le nom de ta ville), costume avec cravate, rides et cheveux gris avec l’âge, bandage en cas de blessure.
- **v0.1.0** (tag Git `v0.1.0`) : MVP jouable, avatar pixel-art, fichier autonome. Code préservé définitivement via ce tag.

## Licence

Projet personnel. Les noms d'équipes, d'universités et de villes sont utilisés à des fins descriptives ; aucun logo ni asset officiel n'est inclus.
