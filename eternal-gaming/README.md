# Eternal Gaming — 永遠のゲーム

L'encyclopédie fun et cultivée du jeu vidéo sur console, de l'Odyssey de 1972 à aujourd'hui.
Conception : Phong Nguyen.

## Ce que fait l'appli

| Section | Contenu |
|---|---|
| **探 Recherche** | Barre de recherche avec suggestions dès la première lettre, filtres console (de la plus récente à la plus ancienne), année et style de jeu, historique effaçable ligne par ligne ou d'un coup (avec « Annuler »). |
| **蔵 Bibliothèque** | 221 jeux rédigés à la main, triés par popularité, alphabet, console, année ou style. |
| **愛 Favoris** | Les jeux marqués d'un cœur, gardés sur l'appareil. |
| **機 Consoles** | 38 machines : photo, histoire, créateur, fin de règne, anecdote et trois jeux marquants avec leur jaquette. |
| **Fiche d'un jeu** | Premières images, de quoi ça parle, le concept, images cultes, un mot sur les créateurs, et une carte « Culture » (l'art martial, l'époque, le sport ou le mythe derrière le jeu). |
| **Dédicace** | Le lien « Eternal Gaming » du pied de page. La photo de famille n'est pas publiée : elle s'ajoute depuis la page et reste sur l'appareil. |

Petits secrets : le dé en haut à droite tire un jeu au hasard ; le code Konami (↑↑↓↓←→←→BA) ou cinq touches rapides sur le logo déclenchent une fête.

## D'où viennent les données

- **Bibliothèque maison** (`data/`) : textes originaux en français. Les années et les studios ont été recoupés avec Wikipédia
  (`tools/build_images.py` et `tools/verify_facts.py`). L'indice de popularité (0 à 100) est un **choix éditorial**, pas une mesure officielle.
- **Encyclopédie mondiale** : tout jeu absent de la bibliothèque est cherché en direct sur Wikipédia (API publique, sans clé ni compte).
  Les résumés viennent de Wikipédia en français quand l'article existe, sinon en anglais ; ils sont sous licence CC BY-SA.
- **Images** : jaquettes, captures et photos de consoles sont affichées depuis les serveurs de Wikimedia, jamais copiées dans ce dépôt.
- **Vie privée** : aucun compte, aucun traceur. Favoris et historique restent dans le navigateur (`localStorage`).
  Le portrait de la dédicace est volontairement absent du dépôt (`.gitignore`) : sur la page, « Ajouter notre photo » le range
  dans le navigateur de l'appareil, sans rien envoyer sur Internet. Si l'on choisit deux images, celle en noir et blanc devient la « version encre ».

## Lancer l'appli

Aucune installation : ce sont des fichiers statiques.

```bash
cd eternal-gaming
python3 -m http.server 8000     # puis ouvrir http://localhost:8000
```

Sur téléphone, « Ajouter à l'écran d'accueil » installe l'appli (elle fonctionne ensuite hors connexion pour la bibliothèque maison).

## Organisation

```
index.html            coquille de l'appli
css/style.css         charte graphique (bleu → noir, vagues seigaiha, kanji)
js/core.js            données, styles de jeu, favoris, historique, recherche locale
js/wiki.js            dialogue avec Wikipédia (suggestions, recherche, fiches, galeries)
js/app.js             écrans et navigation
data/consoles.js      les 38 consoles
data/games-1…6.js     les 221 jeux
data/images.js        adresses des jaquettes (généré, ne pas éditer)
assets/               logo, icônes, polices
tools/                scripts de contrôle et de génération
```

## Ajouter un jeu

1. Copier une fiche dans un fichier `data/games-N.js` et l'adapter (`id` unique, `w` = titre exact de l'article sur en.wikipedia.org).
2. `node tools/check_data.js` — vérifie les champs, les consoles et les longueurs de texte.
3. `python3 tools/build_images.py` — retrouve la jaquette et signale les écarts d'année avec Wikipédia.
4. `python3 tools/build_fonts.py` — seulement si la fiche contient un nouveau caractère japonais.

## Crédits

- Polices : Shippori Mincho B1, Zen Kaku Gothic New et Dela Gothic One (licence SIL Open Font).
- Portrait de la dédicace : stylisé à partir d'une photo de famille avec les modèles AnimeGANv3.
- Les noms de jeux, de consoles et les jaquettes appartiennent à leurs éditeurs respectifs ; ils sont cités à titre d'information.
