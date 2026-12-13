# Site to Markdown

Give a coding agent a public HTML export or an HTTPS sitemap. It can build a local Markdown copy, report gaps and help you check the result against the site. No model key is required. The converter runs locally and writes a new directory on each run.

**The default is offline output.** Your website, DNS, robots rules and search results stay outside the build. Optional HTTP negotiation lets readers request Markdown at the original URL. The server checks the requested format, regardless of who asks.

[Guide en français](README.fr.md) · [Instructions for coding agents](SKILL.md) · [HTTP integration](ROUTING.md)

## Ask your coding agent

Give an agent with terminal and repository access this prompt. Replace the sample URL with a site you manage.

> Open https://github.com/vandervan0001/site-to-markdown and follow SKILL.md. Use https://example.org/sitemap.xml as the inventory. Build a private Markdown copy of every eligible page. Compare it with the rendered site. Report gaps, exclusions and changes in meaning. Leave production and routing untouched.

## Try the example

Use Node.js 22.19 or newer and npm. The fictional bike workshop has English and French pages, an FAQ and a timetable.

```sh
npm ci --ignore-scripts
npm test
npm run demo -- --out .mirror-demo
npm run preview -- .mirror-demo/manifest.json
```

From a second terminal, request the same page twice.

```sh
curl -i http://127.0.0.1:4173/
curl -i -H 'Accept: text/markdown' http://127.0.0.1:4173/
```

The loopback demo enables the three example pages when given the fixture manifest. Run `npm run preview` alone to leave Markdown off. The demo never serves the export directory.

## Build a copy

Choose one input. Keep the output outside the site's document root. Use a fresh output name for each run.

```sh
node src/cli.js --dir ./public-export --origin https://example.org --out .mirror-local
node src/cli.js --sitemap https://example.org/sitemap.xml --out .mirror-web
```

- **Local** reads UTF-8 HTML files recursively, skipping symlinks and dotfiles. Use a dedicated public export. `/fr/index.html` maps to `/fr/` and `/about.html` to `/about.html`. Check clean URLs against the actual routing rules. Include the site's robots.txt at the export root. HTTP headers are unavailable in this mode.
- **Sitemap** fetches robots.txt first. Only a 404 counts as missing. XML indexes and page URLs must stay on one HTTPS origin. Requests run sequentially, with 300 ms between downloads, no cookies or redirects, and a 15 s timeout. Use uncompressed UTF-8 files up to 5 MB. A busy origin returning 429 or 503 stops the build. Respect the provider's retry guidance.
- The default limit is 500 unique pages. Set `--limit 2000` to raise it, up to 10,000. The sitemap limit is 50 files. The tool reports unlisted links without following them.

Open `index.md` to browse the copy. Each page has a stable filename derived from its path. Links inside it point to the source site. `manifest.json` records the original paths, titles, hashes, exclusions, errors and unlisted internal links. Check `total = pages + skipped + errors`. Exit code 1 means the command failed, at least one page failed or nothing was converted. Treat interrupted builds as incomplete.

## What to check

A complete inventory only covers the supplied source. Compare it with the public routes, locales and sitemap. JavaScript-only text, CSS visibility, images, interaction states and personalized pages require human review. For client-rendered sites use a public prerendered export. The tool cannot recreate application logic, forms, accounts or media in Markdown.

The converter preserves headings, body text, lists, links, FAQ text and ordinary tables. It removes scripts, common hidden elements and form fields. It omits query-bearing link targets. Some complex tables retain HTML. Treat all input and output as untrusted. Review offline with remote assets and raw HTML disabled. Keep exports and manifests private.

## Search visibility

Keep useful answers on the public HTML pages. A second version with extra claims can mislead readers and trigger [Google's cloaking policy](https://developers.google.com/search/docs/essentials/spam-policies#cloaking). Google describes [how its AI search features use ordinary web pages](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide). OpenAI documents [search crawler access](https://developers.openai.com/api/docs/bots). Neither conversion nor crawler access guarantees a recommendation.

If you want to try HTTP negotiation, start with [one reviewed page in staging](ROUTING.md). Clients that never request Markdown keep getting HTML.
