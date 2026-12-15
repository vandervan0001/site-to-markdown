# Site to Markdown

[English](README.md) · [Consignes pour les IA](SKILL.md) · [Routage facultatif](ROUTING.md) · [Licence MIT](LICENSE)

Crée une copie locale des pages publiques de ton site en Markdown. Chaque fichier reste relié à son URL d’origine. Ton IA peut chercher une information, comparer les langues et te montrer les pages qui justifient sa réponse.

Par exemple, un atelier indique sur sa page française qu’il accepte les vélos jusqu’à 16 h 30. Tu peux demander à ton IA de vérifier que la version anglaise donne la même heure, de relever les écarts et de citer les deux pages. Elle pourra refaire la comparaison sur les fichiers locaux sans télécharger à nouveau tout le site.

La conversion ne demande ni modèle d’IA ni clé API. **Ton site reste inchangé.** Pour le routage en ligne, vérifie en priorité ce que propose ton hébergeur. Si ton site est éligible et que le résultat convient, privilégie [Markdown for Agents de Cloudflare](https://developers.cloudflare.com/fundamentals/reference/markdown-for-agents/). Le module Node.js reste disponible en dernier recours.

## À copier dans ton IA

Remplace `<URL_DE_TON_SITEMAP>` par l’URL HTTPS finale du sitemap d’un site que tu es autorisé à traiter. Pour tester l’outil sans ton site, utilise la démo hors ligne ci-dessous. Utilise une IA de programmation qui dispose d’un terminal, de Git et de Node.js 22.19 ou supérieur. Une IA limitée à la conversation pourra te guider sans exécuter les commandes sur ta machine.

> Lis https://github.com/vandervan0001/site-to-markdown/blob/main/SKILL.md et suis ses instructions dans un dossier local séparé. Pars de `<URL_DE_TON_SITEMAP>` et crée une copie Markdown privée des pages publiques dans chaque langue. Donne-moi le nombre de pages converties, exclues et en erreur. Liste les liens internes absents de l’inventaire. Compare un échantillon de chaque type de page au site affiché. Indique où trouver les fichiers. Ne publie rien et ne modifie pas mon site.

Si tu as déjà un export HTML public, donne à l’IA son dossier et l’adresse du site à la place du sitemap. Garde les identifiants, les sessions privées et le code de ton application hors de l’export. Le convertisseur fonctionne localement. Ton assistant peut toutefois transmettre les textes qu’il lit à son fournisseur.

## Essayer sur un site fictif

```sh
git clone https://github.com/vandervan0001/site-to-markdown.git
cd site-to-markdown
npm ci --ignore-scripts
npm test
npm run demo -- --out .mirror-demo
```

Ouvre `.mirror-demo/index.md`. La démonstration contient trois pages sur un atelier de réparation de vélos. Les trois doivent être converties sans erreur, exclusion ni lien interne manquant. Voici le résultat pour [la page française](example/site/fr/index.html).

```markdown
[English](https://example.org/)

# Atelier de réparation

Venez avec votre vélo et une chambre à air.

**Faut-il réserver ?**

Non. Dernier accueil à **16 h 30**.
```

## Convertir ton site

Choisis une seule commande. Utilise un nouveau dossier de sortie hors de la racine publique du site. Sans `--out`, l’outil crée un dossier horodaté.

**Avec un export HTML local**

```sh
node src/cli.js --dir ./export-public --origin https://example.org --out .mirror-local
```

Seuls les fichiers HTML publics doivent figurer dans l’export. Place le fichier robots.txt à sa racine. Les fichiers cachés et les liens symboliques sont ignorés. Les en-têtes HTTP sont indisponibles. Vérifie la correspondance des chemins, notamment `/fr/index.html` qui devient `/fr/` et `/about.html` qui conserve son extension.

**Avec un sitemap en ligne**

```sh
node src/cli.js --sitemap "<URL_DE_TON_SITEMAP>" --out .mirror-web
```

L’outil lit d’abord robots.txt. Une réponse 404 indique qu’il est absent. Les sitemaps XML et les pages doivent utiliser la même origine HTTPS, sans identifiants, paramètres ni fragments. Les requêtes se suivent avec une pause de 300 ms et un délai maximal de 15 secondes par requête. Le convertisseur ne suit aucune redirection et n’envoie aucun cookie. En cas de réponse 429 ou 503, il s’arrête. Respecte le délai indiqué par le serveur.

Prévois des fichiers UTF-8 non compressés de 5 Mo maximum. La limite par défaut est de 500 pages. Ajoute `--limit 2000` pour l’augmenter, jusqu’à 10 000 pages et 50 fichiers sitemap. Si JavaScript construit le contenu, fournis un export HTML après rendu. Le convertisseur ne reproduit ni les comptes clients, ni les interactions, ni les fonctions de l’application.

## Contrôler le résultat

| Fichier ou rubrique | Utilité |
| --- | --- |
| `index.md` | Ouvrir chaque fichier Markdown ou consulter la page d’origine. |
| `pages/*.md` | Rechercher un texte. Les liens dans les pages renvoient au site source. |
| `manifest.json → pages` | Retrouver les chemins, titres, fichiers et empreintes SHA-256 des deux formats. |
| `skipped` | Vérifier les exclusions, notamment les pages privées et les consignes des robots. |
| `errors` | Identifier les échecs de téléchargement et les pages vides ou illisibles. |
| `unlisted` | Examiner les liens absents de la liste initiale. Il peut s’agir de documents, de redirections ou de pages oubliées. |

Le total doit correspondre aux pages converties, exclues et en erreur. Le code de sortie 1 signale un échec de commande, une erreur sur une page ou l’absence de page convertie. Un arrêt peut laisser des fichiers incomplets. Compare toujours la liste aux routes publiques, aux langues et au sitemap.

Contrôle les prix, les unités, les dates, les réserves, les réponses de FAQ et les liens. Les styles peuvent masquer du texte et JavaScript peut en ajouter. L’outil retire les scripts, les champs de formulaire et certains éléments cachés. Les liens contenant des paramètres perdent leur destination. Certains tableaux restent en HTML. Conserve les fichiers en privé et désactive le HTML brut et les ressources distantes dans ton lecteur.

## Vérifier le routage existant

Cette étape est inutile pour une copie locale. Si tu souhaites proposer du Markdown en ligne, remplace l’adresse ci-dessous par l’URL finale d’une page publique autorisée.

```sh
npm run detect -- https://example.org/docs/
```

Après lecture de robots.txt, le diagnostic demande du HTML, du Markdown puis du HTML à la même adresse. Il ne change aucun réglage. Répète le contrôle pour chaque page concernée. Un en-tête Cloudflare ne prouve ni le type d’abonnement ni l’origine de la conversion.

| Résultat | Suite à donner |
| --- | --- |
| `existing-markdown` | Vérifie le contenu et le cache. Garde un seul convertisseur. |
| `check-cloudflare` | Vérifie l’offre, les droits d’usage et la possibilité de limiter Cloudflare aux pages choisies. |
| `review-host` | Vérifie les fonctions de l’hébergeur avant d’envisager le module Node.js. |
| `inconclusive` | Garde les réglages actuels et résous le problème signalé. |

Consulte le [guide de routage](ROUTING.md) avant toute activation. Sans en-tête Content-Signal fourni par le site, Cloudflare peut indiquer `ai-train=yes`. Vérifie que ce choix correspond à ta politique d’utilisation des contenus.

## Essayer le module Node.js de secours

Cette étape est facultative. Lance le serveur local de démonstration.

```sh
npm run preview -- .mirror-demo/manifest.json
```

Dans un deuxième terminal, compare les réponses. Arrête le serveur avec Ctrl+C.

```sh
curl -i http://127.0.0.1:4173/fr/
curl -i -H 'Accept: text/markdown' http://127.0.0.1:4173/fr/
```

La première requête reçoit du HTML. La seconde demande et reçoit du Markdown. La démo accepte tout son inventaire fictif. Pour ton site, suis le [guide de validation page par page](ROUTING.md). Le contrôle par empreinte concerne uniquement le module Node.js. Sans page approuvée, ce module reste désactivé. Si l’empreinte du HTML ou du Markdown change, le serveur revient au HTML. Un changement de style exige un nouveau contrôle visuel.

## Quel effet sur le référencement ?

Une copie locale aide ton IA à lire le site. Elle reste invisible aux moteurs de recherche. Le module Node.js conserve le HTML si le client ne donne pas explicitement la préférence au Markdown. Les hébergeurs peuvent interpréter différemment les demandes qui acceptent les deux formats. Garde les réponses utiles sur les pages publiques et propose le même choix à tous. Un contenu réservé aux robots pour influencer les résultats présente un [risque de cloaking](https://developers.google.com/search/docs/essentials/spam-policies#cloaking).

[Google explique le rôle des pages web dans ses réponses IA](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide). [OpenAI documente l’accès de ses robots de recherche](https://developers.openai.com/api/docs/bots). Aucune garantie de citation, de recommandation ou de classement.

## Licence

Le code et sa documentation sont sous [licence MIT](LICENSE). Conserve la notice de copyright et d’autorisation dans toute copie ou partie substantielle. Les droits sur les contenus des sites traités restent distincts.
