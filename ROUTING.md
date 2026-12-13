# Choose one Markdown delivery method

Keep local copies offline unless the site owner requests live delivery. For live requests, check the existing endpoint first, then the host's native options. Use the [Node.js adapter](#nodejs-adapter) only when needed.

## Check the public URL

From the installed tool directory, replace the example URL with an authorized final page URL.

```sh
npm run detect -- https://example.org/docs/
```

The command reads robots.txt and sends three anonymous GET requests to the same page with `Accept: text/html`, `Accept: text/markdown` and `Accept: text/html`. It follows no redirects, sends no cookies and saves no bodies. For machine-readable output use `node src/detect.js URL` directly. Success writes JSON to stdout. Failure writes an inconclusive result to stderr and exits with code 1.

| Decision | Interpretation |
| --- | --- |
| `existing-markdown` | The endpoint returned the expected media types in order. Keep the existing implementation and check the content. The origin, a Worker or another service might have produced it. |
| `check-cloudflare` | All three responses advertised HTML. A Cloudflare header suggests checking the dashboard. A plan, feature or rule may still be unavailable. |
| `review-host` | All three advertised HTML without a recognized Cloudflare header. Ask the host about native options. |
| `inconclusive` | A policy, redirect, error or unexpected response stopped the check. Leave delivery unchanged. |

Check the warnings even on success. `headersOnly` means the tool did not read that body, for example because the server set a cookie or declared it private. A MIME type does not prove the content is correct. `aiTrain` reports the observed Content-Signal directive. An unknown value gives no permission. Manually check each page, including headers, caching and rendered text. Do not extrapolate across paths or subdomains.

## Cloudflare Markdown for Agents

Use [Cloudflare's native feature](https://developers.cloudflare.com/fundamentals/reference/markdown-for-agents/) when it fits the site's public content and policy. The [original announcement](https://blog.cloudflare.com/markdown-for-agents/) explains the negotiation model. The CLI never changes Cloudflare settings or requires a token.

1. Confirm the target host is proxied, the plan supports conversion and the relevant paths have no other converter. Check **Agent Readiness → Markdown for Agents** in the zone dashboard. Inspect existing configuration rules before proposing changes.
2. Check Content-Signal at the origin. Cloudflare documents a default of `ai-train=yes, search=yes, ai-input=yes` on converted responses if no origin signal exists. Agree on the owner's policy first. Never infer permission for training from a request to improve search visibility.
3. Choose one stable public staging page. In **Rules → Overview → Create rule → Configuration Rules**, prepare a rule matching the exact host and path. For example, use `(http.host eq "docs.example.org" and http.request.uri.path eq "/guide/" and http.request.method eq "GET" and http.request.uri.query eq "")`. Select **Markdown for Agents → On**. Keep zone-wide conversion off for this pilot. Exclude authenticated or personalized pages. If a path can serve different private content, leave it out.
4. Show the owner the exact scope. Deploy only with explicit approval. Run the same probe again. Verify HTML remains the default, review the converted body, test mixed Accept headers and confirm caches isolate both formats. Check navigation, prices, units, warnings, metadata and JSON-LD. Cloudflare may omit navigation or include metadata absent from the visible body.
5. To roll back an authorized pilot, disable the specific new rule and recheck the previous responses. Do not remove unrelated settings. If a shared cache serves the wrong format, resolve that before expanding scope.

Cloudflare converts on request. It does not compare the source and output to approved hashes. When exact byte approval is required, leave native conversion off for those paths and consider the adapter below. Never run both converters on the same route.

## Node.js adapter


Use this only for stable public HTML. Leave it off if the site varies by user, loads essential facts through JavaScript, cannot isolate cache variants or relies on middleware you cannot verify.

### 1. Review the output

Compare the Markdown for each selected URL with the page people can read. Review the site's actual response headers, robots.txt, canonical URL and relevant locale. Check CSS and JavaScript as well as the initial HTML. Omitted content can change meaning. Never publish a second set of facts.

After approval, lock the selected paths. In the example, only the French page is eligible.

```sh
node src/review.js .mirror-demo /fr/ > .mirror-demo/review.json
```

Check the exit status before using the file. The command checks the manifest and Markdown hashes. It cannot decide whether the copy is faithful. Keep the reviewed file under the application owner's control. Never automatically approve a fresh build.

### 2. Integrate with a Node.js handler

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

### 3. Verify and roll back

On staging, use an approval for that staging origin. Request HTML, Markdown and HTML again on the same URL through the actual CDN. Compare headers, status, body and canonical metadata. Repeat with a browser and crawler user-agent string. This checks format handling only. It cannot prove a crawler visited the site.

Change one visible fact in a fixture. The stale approval must yield HTML. Check an unapproved URL, a cookie, an excluded route and an ordinary 404. Verify the original sitemap, robots.txt and indexing controls remain unchanged. If anything differs unexpectedly, remove the adapter and invalidate affected cache entries.

Recheck approvals after changes to HTML, CSS, JavaScript, policy or converter versions. Byte hashes detect source and Markdown changes only. A timestamp or nonce can cause repeated HTML fallback. Never weaken the checks to increase the number of Markdown responses.
