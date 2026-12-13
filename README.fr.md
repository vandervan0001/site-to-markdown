# Site to Markdown

Ce dépôt permet à une IA de programmation de convertir les pages publiques d’un site en Markdown. La copie reste locale. Le site en ligne ne change pas.

## Demande à donner à ton IA

Remplace l’adresse d’exemple par celle de ton sitemap. L’IA doit avoir accès au dépôt et à un terminal.

> Ouvre https://github.com/vandervan0001/site-to-markdown et suis SKILL.md. Utilise https://example.org/sitemap.xml pour recenser les pages. Crée une copie Markdown locale de toutes les pages publiques autorisées, dans chaque langue. Compare le résultat aux pages visibles. Donne-moi le bilan, les exclusions et les différences de sens. Laisse le routage désactivé et ne déploie rien.

## Essai local

Avec Node.js 22.19 ou supérieur, depuis le dossier du dépôt, lance les commandes suivantes.

```sh
npm ci --ignore-scripts
npm test
npm run demo -- --out .mirror-demo
npm run preview -- .mirror-demo/manifest.json
```

Ouvre [la page française de démonstration](http://127.0.0.1:4173/fr/) dans ton navigateur. Pour voir le Markdown, lance cette commande dans un deuxième terminal.

```sh
curl -i -H 'Accept: text/markdown' http://127.0.0.1:4173/fr/
```

## Pour ton site

Choisis une seule des deux commandes. Chaque export exige un nouveau dossier de destination.

```sh
node src/cli.js --dir ./export-public --origin https://example.org --out .mirror-local
node src/cli.js --sitemap https://example.org/sitemap.xml --out .mirror-web
```

Le premier mode lit un export HTML public. Le second lit les URL du sitemap sur un même domaine HTTPS, jusqu’à 500 pages par défaut. Les redirections, les URL avec paramètres et les pages qui dépendent de JavaScript peuvent nécessiter un export adapté. Les [limites détaillées](README.md#build-a-copy) précisent les formats admis.

Ouvre `index.md` et contrôle `manifest.json`. Vérifie les erreurs, les pages exclues et les liens internes absents de l’inventaire. Compare les prix, réserves, horaires, tableaux, coordonnées et réponses aux questions avec les pages affichées. Conserve le dossier hors du site public.

Le [routage facultatif](ROUTING.md) utilise la même URL et les mêmes règles pour chaque lecteur. Seule une demande explicite de Markdown peut changer le format. Les pages doivent être approuvées individuellement. Si le contenu change, le serveur reprend le HTML. Le dispositif ne garantit ni une citation dans ChatGPT ni le maintien du classement Google.
