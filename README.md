# PaddockActu

Site statique d'actualité MotoGP : articles, classements pilotes (MotoGP, Moto2, Moto3) et calendrier de la saison.
Aucune dépendance côté navigateur : du HTML, du CSS et des modules JavaScript servis tels quels (GitHub Pages ou n'importe quel serveur statique).
Un petit script Python (sans dépendance) génère les pages d'articles et les index ; il tourne tout seul dans GitHub Actions.

## Lancer en local

```bash
python3 scripts/build.py          # régénère pages, index, sitemap et RSS
python3 -m http.server 8000       # puis http://localhost:8000
```

Un serveur est nécessaire (pas d'ouverture en `file://`) : les données sont chargées depuis `data/` via `fetch` et le JavaScript utilise des modules.

## Publier un article

1. Copier `templates/nouvel-article.html` dans `articles/<slug>.html` (slug : minuscules, chiffres et tirets, ex. `gp-japon-2026`).
2. Remplir les balises `pa:` (titre, résumé, date `AAAA-MM-JJ`, catégorie `motogp`/`moto2`/`moto3`/`paddock`, code du GP, auteur, image `https://`).
3. Écrire le texte entre `<!-- contenu -->` et `<!-- /contenu -->` (`<p>`, `<h2>`, `<strong>`, `<sup>`, `<blockquote>`, listes, tableaux).
4. Pousser sur `main`.

Le workflow « Construction du site » génère la page complète (en-tête, pied de page, SEO, Open Graph, JSON-LD), puis met à jour l'accueil, le catalogue, la fiche du Grand Prix, les « À lire aussi », le flux RSS et le sitemap.
Plus besoin de toucher à un fichier JavaScript. En local : `python3 scripts/build.py` fait la même chose, `python3 scripts/build.py --check` vérifie que tout est à jour.

Un article invalide (date impossible, catégorie inconnue, image non `https`, balise `<script>`, attribut `onclick`...) fait échouer la construction avec un message clair, et n'est pas publié.

## Structure

```
index.html              accueil, catalogue, classements et calendrier (navigation par ancre :
                        #tous-les-articles, #tous-les-articles/moto2, #classements/moto3, #calendrier/AUT)
404.html                page d'erreur
articles/*.html         une page par article : source unique de ses métadonnées et de son texte
templates/              gabarit d'article, blocs communs (head, header, footer), modèle de nouvel article
css/main.css            feuille de style
js/boot.js              script minuscule chargé dans <head> (classes d'animation, intro)
js/app.js               point d'entrée : routeur, chargement des vues à la demande
js/lib/                 rendu HTML sûr, accès aux données, formats, animations, logique de saison
js/views/               accueil, catalogue, classements, calendrier, article, cartes
data/articles/          index des articles (généré) : latest.json (12 derniers), index.json (catalogue)
data/seasons.json       saisons disponibles et saison en cours (généré par le bot)
data/<année>/           calendrier et classements de chaque saison depuis 2012 (générés par le bot)
data/riders.json        manifeste des photos de pilotes (généré)
img/riders/             vignettes des pilotes (générées)
scripts/build.py        construction du site
scripts/update-data.py  récupération des données depuis l'API officielle MotoGP
scripts/rider-images.py photos officielles des pilotes en vignettes WebP (python3 + Pillow)
feed.xml, sitemap.xml   générés
```

## Performances : prévu pour des centaines d'articles

- **Chargement à la demande** : chaque vue (catalogue, classements, calendrier) et ses données ne sont téléchargées qu'à sa première visite. L'accueil et les pages article ne lisent que `latest.json` (12 articles, taille constante) ; seul le catalogue charge `index.json`.
- **Rendu par lots** : le catalogue affiche 12 cartes, puis les suivantes au défilement. La recherche et les filtres travaillent sur l'index en mémoire ; testé avec 600 articles : 12 cartes dans la page, recherche en quelques millisecondes.
- **Cache HTTP** : les fichiers de données profitent du cache du serveur (l'ancien `?v=Date.now()` forçait un téléchargement complet à chaque visite).
- **Peu de travail par image** : `content-visibility: auto` sur les cartes et le calendrier, images en `loading="lazy"` et dimensionnées (pas de saut de mise en page), formateurs de dates créés une seule fois.
- **Animations sobres pour le processeur** : uniquement `transform`, `opacity` et `clip-path`, une seule boucle `requestAnimationFrame` qui s'arrête dès que rien ne bouge, rien ne tourne hors écran ni onglet caché. Tout est coupé si le système demande moins d'animations.

## Sécurité

- **Rendu HTML échappé** (`js/lib/dom.js`) : toute donnée (API MotoGP, articles) insérée dans la page est échappée ; les URL d'images n'acceptent que `https:` ; les identifiants (slug, UUID) sont vérifiés avant de construire un lien ou un chemin.
- **Content-Security-Policy** sur chaque page : seuls les scripts du site s'exécutent (aucun script inline, aucun `eval`), pas d'iframe, pas d'objet, pas d'envoi de formulaire ailleurs.
- **Articles contrôlés à la construction** : scripts, iframes, attributs `on*=` et URL `javascript:` sont refusés.
- **Scripts de données** : `rider-images.py` n'accepte que des URL `https://` vers les domaines MotoGP (pas de `file://` ni de serveur interne), plafonne la taille des téléchargements et des images, et refuse tout UUID qui pourrait servir à écrire hors de `img/riders/`. `update-data.py` n'accepte que `https` vers l'API MotoGP (y compris après redirection), limite la taille des réponses et valide les identifiants avant de les réutiliser.
- **GitHub Actions** : droits en lecture par défaut (écriture uniquement pour l'étape qui publie), actions épinglées sur un commit, une seule exécution à la fois, version de Pillow figée.

## Données MotoGP

`scripts/update-data.py` interroge `api.motogp.pulselive.com` (classements via l'API v2, la v1 étant dépréciée) :

- **passage d'une année à l'autre automatique** : la saison « en cours » est celle que l'API désigne comme telle, rien n'est codé en dur. Dès que le calendrier officiel de la nouvelle saison est publié, l'accueil affiche le compte à rebours de sa première manche ;
- **en intersaison**, la nouvelle saison n'a pas encore de points : les classements et l'accueil montrent le bilan final de la saison précédente, puis basculent seuls après la première course ;
- **archives** : chaque saison a son dossier `data/<année>/` (`calendar.json`, `motogp.json`, `moto2.json`, `moto3.json`), conservé d'une année sur l'autre. Les saisons depuis 2012 sont disponibles dans les pages Classements et Calendrier (sélecteur d'année) ;
- les saisons terminées ne sont plus retéléchargées ; seules la saison en cours et la précédente sont rafraîchies (`--all` pour tout reprendre) ;
- `data/seasons.json` liste les saisons disponibles et ce que chacune contient.

`scripts/rider-images.py` lit ensuite les pilotes classés (toutes catégories pour les deux dernières saisons, MotoGP pour les archives), récupère leur photo officielle et génère deux vignettes WebP dans `img/riders/` ; `data/riders.json` sert de manifeste et évite de retélécharger une photo inchangée.

Un fichier n'est jamais écrasé par une réponse vide ou en erreur.
Le workflow « Mise à jour des données MotoGP » ne commite que si les classements ou le calendrier ont changé.
Pour forcer une mise à jour : onglet Actions du dépôt, « Mise à jour des données MotoGP », « Run workflow ». En local : `python3 scripts/update-data.py && python3 scripts/rider-images.py` (python3 + Pillow requis).
