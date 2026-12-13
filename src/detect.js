import { pathToFileURL } from 'node:url'
import { allowedURL, robotPolicy, siteOrigin } from './policy.js'
import { download } from './sources.js'

const html = 'text/html'
const markdown = 'text/markdown'
const nextStep = {
  'existing-markdown': 'Keep the existing endpoint. Verify content and cache isolation. Do not add another converter.',
  'check-cloudflare': 'Check Markdown for Agents availability and scoped rules in Cloudflare before considering the Node adapter.',
  'review-host': 'Check provider settings for native Markdown first. Consider the reviewed Node adapter only if unavailable or unsuitable.'
}

function evidence(accept, headers, body) {
  const type = headers.get('content-type')?.split(';')[0].trim().toLowerCase()
  if ((body !== null && !body.trim()) || headers.get('content-length') === '0' || ![html, markdown].includes(type)) throw Error('Expected nonempty HTML or Markdown')
  if (type === markdown && /^\s*<(?:!doctype\s+html|html|head|body)\b/i.test(body)) {
    throw Error('Markdown response looks like an HTML document')
  }
  const signals = headers.get('content-signal') || ''
  return {
    accept, type, headersOnly: body === null,
    cloudflareHint: headers.has('cf-ray') || /^cloudflare$/i.test(headers.get('server') || ''),
    variesOnAccept: /(?:^|,)\s*accept\s*(?:,|$)/i.test(headers.get('vary') || ''),
    aiTrain: /(?:^|,)\s*ai-train\s*=\s*(yes|no)\s*(?:,|$)/i.exec(signals)?.[1]?.toLowerCase() || 'unknown'
  }
}

// Probe one URL, never the entire zone. Public headers cannot prove plan or rule ownership.
export async function detect(input, fetchPage = download) {
  const url = new URL(input)
  const origin = siteOrigin(url.origin)
  if (!allowedURL(url, origin)) throw Error('Use a public HTTPS page without credentials, query or fragment')
  const observations = []
  const rules = await fetchPage(new URL('/robots.txt', origin), 'robots')
  if (!robotPolicy(origin, rules)(url)) throw Error('Page disallowed by robots.txt')
  for (const accept of [html, markdown, html]) {
    const { headers, body } = await fetchPage(url, 'probe', accept)
    const result = evidence(accept, headers, body)
    observations.push(result)
    if (accept === html && result.type !== html) throw Error('HTML request received Markdown. Check cache isolation')
  }

  const cloudflareHint = observations.some(row => row.cloudflareHint)
  const active = observations[1].type === markdown
  const warnings = []
  if (observations.some(row => row.headersOnly)) warnings.push('Headers only for restricted responses. Verify the public content and cache policy manually.')
  if (active && observations.some(row => !row.variesOnAccept)) {
    warnings.push('Missing Vary: Accept on at least one response. Verify shared caches before rollout.')
  }
  if (observations.some(row => row.aiTrain === 'yes')) warnings.push('The response advertises ai-train=yes. Confirm the owner’s policy.')
  if (active && observations[1].aiTrain !== observations[0].aiTrain) warnings.push('Training signals differ between HTML and Markdown.')
  if (!active && cloudflareHint) warnings.push('Check Content-Signal before enabling conversion. Cloudflare may default to ai-train=yes.')
  const decision = active ? 'existing-markdown' : cloudflareHint ? 'check-cloudflare' : 'review-host'
  return { url: url.href, decision, nextStep: nextStep[decision], observations, warnings }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 3) throw Error('Usage: npm run detect -- https://example.org/page')
    console.log(JSON.stringify(await detect(process.argv[2]), null, 2))
  } catch (error) {
    console.error(JSON.stringify({ decision: 'inconclusive', nextStep: 'Leave routing unchanged and resolve the check.', reason: error.message }))
    process.exitCode = 1
  }
}
