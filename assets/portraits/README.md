# Métadonnées des PNJ

Le jeu n’intègre **aucune image de PNJ**. Chaque personnage reçoit un avatar vectoriel aléatoire mais stable. Les parents sont harmonisés avec le joueur pour la carnation, la couleur de cheveux, le lieu de naissance et l’écart d’âge.

Une photo personnelle peut être importée dans le jeu via **PNJ → Modifier → Importer une photo**. Elle est compressée et stockée dans la sauvegarde locale, jamais dans ce dépôt.

## Fiches JSON

Les dossiers `coach/`, `agent/`, `partner/`, `rival/`, `parents/`, `media/`, `doctor/`, `sponsor/` et `friend/` contiennent des fiches `.json` qui préservent les identités et les liens familiaux. Le build lit uniquement ces fichiers JSON et ignore les images éventuellement présentes.

Champs acceptés :

- `genre` : `"femme"` ou `"homme"`
- `age` : âge initial en nombre
- `ageMode: "joueur"` : même âge que le joueur, avec évolution automatique
- `nom` : nom complet imposé
- `ethnie` : origine textuelle utilisée pour l’identité
- `carnation` : carnation textuelle de la fiche
- `description` : présentation affichée lors de la première rencontre
- `background` : élément de background ajouté à la description ; les jetons `{agent1}` et `{partner1}` sont résolus avec les noms actuels
- `birthCityId` : identifiant d’une ville de `js/data/cities.js`
- `style` : style vestimentaire descriptif
- `minPlayerAge` : âge minimal du joueur pour les partenaires concernés ; les interactions restent non explicites

Exemple :

```json
{
  "nom": "Sofia Vega",
  "genre": "femme",
  "age": 35,
  "ethnie": "antillaise-americaine",
  "birthCityId": "miami",
  "background": "Agent sportive et exigeante.",
  "description": "Elle connaît tous les rouages de la NFL."
}
```

Sans `nom`, `description` ou `background`, ces éléments sont générés aléatoirement mais restent stables pendant la partie. Les modifications faites dans l’éditeur PNJ sont propres à la sauvegarde et priment sur la fiche d’origine.
