# Banque de photos des PNJ 📸

Dépose tes images **dans le dossier du rôle correspondant** (formats acceptés : `.jpg`, `.jpeg`, `.png`, `.webp`, `.gif`) :

| Dossier | Personnages concernés |
|---|---|
| `coach/` | Entraîneurs |
| `agent/` | Agents |
| `partner/` | Partenaires amoureuses |
| `rival/` | Rivaux |
| `parents/` | Parents |
| `media/` | Journalistes, médias |
| `doctor/` | Médecins du staff |
| `sponsor/` | Marques et sponsors |
| `friend/` | Amis |

**Recommandations**
- Images **carrées d’environ 256×256 px**, idéalement **moins de 100 Ko** chacune (le fichier autonome les intègre en base64).
- Utilise des images **libres de droits** ou dont tu possèdes les droits.

**Fiches d’identité (v0.4)**
- À côté de chaque image, un petit fichier JSON du même nom porte sa description : `sofia.jpg` + `sofia.json`.
- Champs : `genre` (`"femme"` ou `"homme"`), `age` (nombre), `ethnie` (texte libre : `antillaise-americaine`, `afro-americain`, `caucasienne`…), `carnation` (texte libre : `peau ébène foncée`, `claire`…), `description` (phrase libre affichée à la première rencontre).
- Exemple `sofia.json` :
  ```json
  {
    "genre": "femme",
    "age": 35,
    "ethnie": "antillaise-americaine",
    "carnation": "peau ébène foncée",
    "description": "Agent au caractère bien trempé, elle connaît tous les rouages de la NFL."
  }
  ```
- Champs optionnels : `nom` (nom complet imposé, ex. `"Kylee Tsubasa"`), `ageMode: "joueur"` (le personnage a **le même âge que le joueur**), `background` (élément de background imposé, ex. `"Fille d’un coach."`), `style` (style vestimentaire descriptif). Sans `description`, le caractère et le background sont **générés aléatoirement mais stables** pendant la partie.
- `minPlayerAge` : âge minimum du joueur pour rencontrer ce personnage (ex. `18` pour un personnage **adulte uniquement**). En dessous, le jeu choisit automatiquement un autre partenaire adapté. Les interactions restent non explicites.
- Une fiche `.json` **sans image** est acceptée : le personnage aura un portrait vectoriel cohérent, et une image ajoutée plus tard avec le même nom de base (ex. `agent_3.jpg` pour `agent_3.json`) s’y branchera automatiquement.
- Le PNJ **hérite de cette identité** : âge, genre, origine et prénom adapté ; son portrait vectoriel de secours respecte aussi la fiche. Tu peux aussi simplement me donner ces infos dans le chat avec les photos : je crée les JSON moi-même.

**Fonctionnement**
- Le jeu associe **une photo fixe à chaque PNJ** : le tirage est déterministe à partir de son rôle et de son nom, donc un personnage garde le même visage toute la partie.
- S’il n’y a pas de photo dans le dossier du rôle, un **portrait vectoriel unique** est généré automatiquement pour ce PNJ.
- Les portraits apparaissent dans les dialogues, l’onglet Relations et les autres écrans, dans un petit cercle.

**Après avoir ajouté des photos via GitHub** : préviens-moi dans la conversation. Je récupère les fichiers, je régénère le manifeste et le fichier autonome, je pousse — et GitHub Pages se met à jour tout seul en ~1 minute.
