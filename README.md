# Site to Markdown

[Français](README.fr.md) · [Agent instructions](SKILL.md) · [Optional HTTP routing](ROUTING.md) · [MIT license](LICENSE)

Turn your public website into a local collection of Markdown files. Each page keeps its source URL. Your coding agent can search the collection, compare translations, find missing pages and show you exactly where an answer came from.

For example, a workshop tells customers they can arrive until 16:30. Its French page says 16 h 30. You can ask an agent to compare the two policies and cite both pages. It can read the files again without downloading the site each time.

The converter runs locally without a model or API key. By default it makes **no changes to your site**. For live delivery, check what your host already serves. Prefer [Cloudflare Markdown for Agents](https://developers.cloudflare.com/fundamentals/reference/markdown-for-agents/) on eligible sites when its output meets your requirements. A Node.js adapter is available as a fallback.

## Start with your AI assistant

Use a coding agent with a terminal, Git and Node.js 22.19 or newer. Replace `<YOUR_SITEMAP_URL>` with the final HTTPS URL of a sitemap you own or have permission to process. If you only want to test the tool, use the offline demo below. A chat assistant without terminal access can explain the steps but cannot run the build on your machine.

> Read https://github.com/vandervan0001/site-to-markdown/blob/main/SKILL.md and follow it in a separate local checkout. Use `<YOUR_SITEMAP_URL>` as the public inventory. Build a private Markdown copy in every available language. Report how many pages were converted, skipped or failed, and list internal links missing from the inventory. Compare representative pages with the rendered site. Show me where to find the files. Do not publish anything or change my site.

Already have a public HTML export? Give your agent its directory and the website origin instead of a sitemap. Never share a repository root, private session or credentials. The converter does not call an AI service. Your assistant may transmit text to its own provider, so choose the files it can read.

## Try it locally

The demo uses a fictional bicycle workshop. It works offline after installation. From a new directory, run the following commands.

```sh
git clone https://github.com/vandervan0001/site-to-markdown.git
cd site-to-markdown
npm ci --ignore-scripts
npm test
npm run demo -- --out .mirror-demo
```

Open `.mirror-demo/index.md`. Expect three pages, zero errors, zero exclusions and zero unlisted internal links. Here is the [French fixture](example/site/fr/index.html) after conversion.

```markdown
[English](https://example.org/)

# Atelier de réparation

Venez avec votre vélo et une chambre à air.

**Faut-il réserver ?**

Non. Dernier accueil à **16 h 30**.
```

## Build a copy

Choose **one** input. Run the command from this repository and use a new output directory outside any public web root. Omit `--out` to create a timestamped directory.

```sh
node src/cli.js --dir ./public-export --origin https://example.org --out .mirror-local
```

Local mode reads UTF-8 HTML files recursively and skips dotfiles and symlinks. Supply only the dedicated public export. Include the site's robots.txt at its root. HTTP headers are unavailable here. Check actual URL conventions, since `/fr/index.html` maps to `/fr/` and `/about.html` to `/about.html`.

```sh
node src/cli.js --sitemap "<YOUR_SITEMAP_URL>" --out .mirror-web
```

Sitemap mode fetches robots.txt first. A 404 counts as missing. XML indexes and pages must stay on one HTTPS origin with no explicit nonstandard port. Use final URLs without credentials, queries or fragments. Requests are sequential with a 300 ms pause, a 15 s timeout and no cookies or redirects. A 429 or 503 stops the build. Respect the server's retry guidance.

Use uncompressed UTF-8 files up to 5 MB. The default limit is 500 unique pages. Add `--limit 2000` for a larger inventory, up to 10,000 pages and 50 sitemap files. The tool does not execute JavaScript. Use a public prerendered export for client-rendered content.

## Read the results

| File or field | What to do with it |
| --- | --- |
| `index.md` | Open the local Markdown file for a path or visit the original URL. |
| `pages/*.md` | Search the converted text. Links inside a page point back to the source site. |
| `manifest.json → pages` | Look up paths, titles, filenames and SHA-256 hashes of both representations. |
| `skipped` | Check policy exclusions such as private routes, robots directives and other canonical URLs. |
| `errors` | Resolve failed downloads, unsupported formats or empty bodies before relying on the output. |
| `unlisted` | Classify linked paths absent from the input. Some may be assets, redirects or intentionally excluded pages. |

Verify `total = pages.length + skipped.length + errors.length`. Exit code 1 means a failed command, one or more page errors or no converted pages. An interrupted build can leave partial files. A successful run only covers the supplied inventory. Compare it with the site's public routes, locales and sitemap.

Review prices, dates, units, conditions, negations, FAQ answers and links against what a visitor sees. CSS can hide text and JavaScript can add it. Scripts, common hidden elements and form fields are removed. Links with query strings lose their targets. Some tables retain HTML. Treat the output as untrusted data and keep it private. Disable raw HTML and remote asset loading in your viewer.

## Check for existing Markdown before changing routing

Skip this step for a local copy. For live delivery, test one approved public page at its final URL after installation.

```sh
npm run detect -- https://example.org/docs/
```

Replace the example URL. The command checks robots.txt, then requests HTML, Markdown and HTML again on that URL. It prints a recommendation without changing your site. Repeat for each proposed route. A CDN header cannot confirm your subscription or identify who converted the page.

| Decision | Next step |
| --- | --- |
| `existing-markdown` | Review the existing response and cache warnings. Keep one converter. |
| `check-cloudflare` | Check plan eligibility, content policy and a scoped Cloudflare rule. |
| `review-host` | Check the host for native support before considering the Node.js adapter. |
| `inconclusive` | Leave routing unchanged. Resolve the failed check first. |

[Choose a delivery method](ROUTING.md) before enabling anything. Cloudflare can set `ai-train=yes` when the origin omits a Content-Signal header. Confirm the owner's policy first.

## Try the Node.js fallback

This step is optional. Start the loopback demo with its fixture manifest.

```sh
npm run preview -- .mirror-demo/manifest.json
```

In another terminal, compare the two responses. Stop the server with Ctrl+C.

```sh
curl -i http://127.0.0.1:4173/fr/
curl -i -H 'Accept: text/markdown' http://127.0.0.1:4173/fr/
```

The first request gets HTML. The second gets Markdown. The demo accepts the entire fixture manifest for convenience. In your own application use [explicit page approval and the staging checklist](ROUTING.md). These hash checks apply only to the Node.js adapter. An empty approval list leaves it off. A changed HTML or Markdown hash restores HTML. A change in CSS alone requires a new visual check.

## Does this improve search visibility?

The copy helps your own tools read and check content. It does not automatically make another service discover it. The Node.js adapter serves HTML unless the client explicitly prefers Markdown. Native hosts may handle mixed Accept headers differently. Keep useful answers on the public pages and give all clients the same choice of format. Publishing extra claims only for bots risks [cloaking](https://developers.google.com/search/docs/essentials/spam-policies#cloaking).

Google explains [how AI search uses ordinary web pages](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide). OpenAI documents [search crawler access](https://developers.openai.com/api/docs/bots). Neither access nor conversion guarantees citations, rankings or recommendations.

## License

The code and documentation use the [MIT license](LICENSE). Keep the copyright and permission notice with copies or substantial portions. The license does not give you rights to third-party website content.
