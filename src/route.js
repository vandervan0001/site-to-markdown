import { convert } from './convert.js'
import { allowedURL, digest, maxBytes, restricted, siteOrigin } from './policy.js'

// Accept only unambiguous media ranges. Unknown parameters and ties keep HTML.
export function wantsMarkdown(accept) {
  if (!accept) return false
  const scores = new Map()
  for (const item of accept.toLowerCase().split(',')) {
    const match = /^([a-z0-9!#$&^_.+*-]+\/[a-z0-9!#$&^_.+*-]+)(?:\s*;\s*q=(0(?:\.\d{0,3})?|1(?:\.0{0,3})?))?$/.exec(item.trim())
    if (!match || scores.has(match[1])) return false
    scores.set(match[1], Number(match[2] ?? 1))
  }
  const html = scores.get('text/html') ?? scores.get('text/*') ?? scores.get('*/*') ?? 0
  return (scores.get('text/markdown') ?? 0) > html
}

// Use on a public HTML handler after access checks, before compression and validators.
// The review list pins exact source and output bytes. No files are served from disk.
export function createRouter({ origin, approved = [] }) {
  const site = siteOrigin(origin)
  const pages = new Map()
  for (const { path, htmlHash, markdownHash } of approved) {
    const url = new URL(path, site)
    if (url.pathname !== path || !allowedURL(url, site) || pages.has(path) ||
        ![htmlHash, markdownHash].every(hash => /^[a-f0-9]{64}$/.test(hash))) {
      throw Error('Invalid review entry')
    }
    pages.set(path, { htmlHash, markdownHash })
  }
  return async function route(request, response) {
    const url = new URL(request.url)
    const page = pages.get(url.pathname)
    if (!page || !allowedURL(url, site)) return response
    const headers = new Headers(response.headers)
    const vary = (headers.get('vary') || '').split(',').map(s => s.trim().toLowerCase())
    if (!vary.includes('*') && !vary.includes('accept')) headers.append('Vary', 'Accept')
    const fallback = () => new Response(response.body, {
      status: response.status, statusText: response.statusText, headers
    })
    if (request.method !== 'GET' || response.status !== 200 || restricted(headers) ||
        ['cookie', 'authorization', 'range', 'if-range', 'if-match', 'if-none-match',
          'if-modified-since', 'if-unmodified-since'].some(name => request.headers.has(name)) ||
        ['content-encoding', 'content-range', 'content-disposition', 'location'].some(name => headers.has(name)) ||
        !/^text\/html(?:\s*;\s*charset="?utf-8"?)?$/i.test(headers.get('content-type') || '') ||
        !wantsMarkdown(request.headers.get('accept'))) return fallback()
    return negotiate(response, headers, page, url, fallback)
  }
}

async function negotiate(response, headers, page, url, fallback) {
  try {
    const reader = response.clone().body.getReader()
    const chunks = []
    let size = 0
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxBytes) {
        void reader.cancel().catch(() => {})
        return fallback()
      }
      chunks.push(value)
    }
    const bytes = Buffer.concat(chunks)
    if (digest(bytes) !== page.htmlHash) return fallback()
    const { markdown } = convert(bytes.toString('utf8'), url)
    if (!markdown || digest(markdown) !== page.markdownHash) return fallback()
    for (const key of ['etag', 'last-modified', 'content-length', 'accept-ranges', 'content-md5',
      'content-digest', 'repr-digest', 'digest', 'cdn-cache-control', 'vercel-cdn-cache-control',
      'surrogate-control']) headers.delete(key)
    headers.set('Content-Type', 'text/markdown; charset=utf-8')
    headers.set('X-Content-Type-Options', 'nosniff')
    headers.set('Cache-Control', 'private, no-store')
    return new Response(markdown, { headers })
  } catch {
    return fallback()
  }
}
