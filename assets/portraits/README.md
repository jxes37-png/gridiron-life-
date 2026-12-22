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

**Fonctionnement**
- Le jeu associe **une photo fixe à chaque PNJ** : le tirage est déterministe à partir de son rôle et de son nom, donc un personnage garde le même visage toute la partie.
- S’il n’y a pas de photo dans le dossier du rôle, un **portrait vectoriel unique** est généré automatiquement pour ce PNJ.
- Les portraits apparaissent dans les dialogues, l’onglet Relations et les autres écrans, dans un petit cercle.

**Après avoir ajouté des photos via GitHub** : préviens-moi dans la conversation. Je récupère les fichiers, je régénère le manifeste et le fichier autonome, je pousse — et GitHub Pages se met à jour tout seul en ~1 minute.
