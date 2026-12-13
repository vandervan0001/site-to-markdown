# Serving a reviewed Markdown representation

Use this only for stable public HTML. Leave it off if the site varies by user, loads essential facts through JavaScript, cannot isolate cache variants or relies on middleware you cannot verify.

## 1. Review the output

Compare the Markdown for each selected URL with the page people can read. Review the site's actual response headers, robots.txt, canonical URL and relevant locale. Check CSS and JavaScript as well as the initial HTML. Omitted content can change meaning. Never publish a second set of facts.

After approval, lock the selected paths. In the example, only the French page is eligible.

```sh
node src/review.js .mirror-demo /fr/ > .mirror-demo/review.json
```

Check the exit status before using the file. The command checks the manifest and Markdown hashes. It cannot decide whether the copy is faithful. Keep the reviewed file under the application owner's control. Never automatically approve a fresh build.

## 2. Integrate with a Node.js handler

Use a Node.js runtime with Web Request and Response objects. Adjust import paths for your server. Keep the tool and its dependencies outside the web root. Pass the real request and the final public HTML response, after authentication, redirects and response policy, before compression, conditional requests, signing or caching.

```js
import { readFileSync } from 'node:fs'
import { createRouter } from './site-to-markdown/src/route.js'

const origin = 'https://example.org'
const config = JSON.parse(readFileSync('./private/review.json', 'utf8'))
if (config.origin !== origin) throw Error('Wrong review origin')
const route = createRouter(config)

export async function handle(request) {
  const html = await renderPublicPage(request) // existing site handler
  return route(request, html)
}
```

Replace `renderPublicPage` with your own handler. Use a trusted canonical origin. The adapter uses Node.js APIs. Edge runtimes and static-only hosting need separate integration.

| Request on an approved URL | Response |
| --- | --- |
| No Accept header, `*/*`, a tie or HTML preferred | Original HTML |
| `Accept: text/markdown` with matching hashes | Markdown |
| Explicit Markdown preference but changed HTML or output | Original HTML |
| Cookie, authorization, range or conditional request | Original response |
| Private, restricted, encoded or non-200 response | Original response |

A reviewed URL varies on `Accept`. Markdown responses set `Cache-Control: private, no-store`. Configure every shared cache to bypass Markdown requests **before cache lookup** and respect `Vary`. Keep HTML validators separate. Do not reuse HTML content signatures on converted responses. Do not introduce a public mirror directory, redirect, bot-specific branch or separate sitemap. See the [HTTP negotiation example from Cloudflare](https://developers.cloudflare.com/fundamentals/reference/markdown-for-agents/).

## 3. Verify and roll back

On staging, use an approval for that staging origin. Request HTML, Markdown and HTML again on the same URL through the actual CDN. Compare headers, status, body and canonical metadata. Repeat with a browser and crawler user-agent string. This checks format handling only. It cannot prove a crawler visited the site.

Change one visible fact in a fixture. The stale approval must yield HTML. Check an unapproved URL, a cookie, an excluded route and an ordinary 404. Verify the original sitemap, robots.txt and indexing controls remain unchanged. If anything differs unexpectedly, remove the adapter and invalidate affected cache entries.

Recheck approvals after changes to HTML, CSS, JavaScript, policy or converter versions. Byte hashes detect source and Markdown changes only. A timestamp or nonce can cause repeated HTML fallback. Never weaken the checks to increase the number of Markdown responses.
