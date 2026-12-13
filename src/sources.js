import { readdir, readFile, lstat, realpath } from 'node:fs/promises'
import { join } from 'node:path'
import { get } from 'node:https'
import { lookup } from 'node:dns'
import { isIP } from 'node:net'
import { setTimeout as pause } from 'node:timers/promises'
import ipaddr from 'ipaddr.js'
import { SaxesParser } from 'saxes'
import { allowedURL, maxBytes, restricted, robotPolicy } from './policy.js'

const decode = bytes => new TextDecoder('utf-8', { fatal: true }).decode(bytes)
async function localFile(file) {
  const stat = await lstat(file)
  if (!stat.isFile() || stat.size > maxBytes) throw Error('Expected a regular file up to 5 MB')
  return decode(await readFile(file))
}

export async function localSource(dir, origin, limit) {
  const root = await realpath(dir)
  const rules = await localFile(join(root, 'robots.txt')).catch(error => {
    if (error.code !== 'ENOENT') throw error
    return ''
  })
  const pages = new Map()
  async function visit(folder, prefix) {
    for (const item of await readdir(folder, { withFileTypes: true })) {
      if (item.name.startsWith('.') || item.isSymbolicLink()) continue
      const file = join(folder, item.name)
      const route = prefix + encodeURIComponent(item.name)
      if (item.isDirectory()) await visit(file, route + '/')
      if (!item.isFile() || !/\.html?$/i.test(item.name)) continue
      const url = new URL(item.name === 'index.html' ? prefix : route, origin)
      pages.set(url.href, () => localFile(file))
      if (pages.size > limit) throw Error('Page limit exceeded')
    }
  }
  await visit(root, '/')
  return { pages, permits: robotPolicy(origin, rules) }
}

// Check the address used for the socket. Do not follow redirects or forward ambient credentials.
export function publicAddress(ip) {
  return ipaddr.isValid(ip) && ipaddr.parse(ip).range() === 'unicast'
}

function publicLookup(host, options, done) {
  lookup(host, { all: true }, (err, records) => {
    if (err) return done(err)
    if (!records.length || records.some(r => !publicAddress(r.address))) return done(Error('Non-public DNS result'))
    if (options.all) return done(null, records)
    done(null, records[0].address, records[0].family)
  })
}

export async function download(url, kind, accept) {
  if (isIP(url.hostname.replace(/[\[\]]/g, '')) || !url.hostname.includes('.')) throw Error('Use a DNS name')
  await pause(300)
  const response = await new Promise((resolve, reject) => {
    get(url, {
      agent: false, lookup: publicLookup, signal: AbortSignal.timeout(15000),
      headers: { 'User-Agent': 'SiteToMarkdown/0.1', 'Accept-Encoding': 'identity', ...(accept && { Accept: accept }) }
    }, resolve).on('error', reject)
  })
  return readResponse(response, kind)
}

export async function readResponse(response, kind) {
  try {
    const code = response.statusCode
    if (kind === 'robots' && code === 404) return ''
    if (code !== 200) throw Error('HTTP ' + code)
    const headers = new Headers(response.headers)
    const mime = headers.get('content-type') || ''
    if (kind === 'probe') {
      if (['content-disposition', 'cf-mitigated', 'content-range', 'www-authenticate', 'x-robots-tag']
        .some(name => headers.has(name))) throw Error('Restricted or partial response')
      // A Markdown endpoint can deliberately use private, no-store. Observe its MIME type
      // without reading the body or changing the stricter export policy.
      if (restricted(headers)) return { headers, body: null }
    }
    if (headers.has('content-encoding') || /charset\s*=/i.test(mime) && !/charset\s*=\s*"?utf-8\b/i.test(mime)) {
      throw Error('Expected uncompressed UTF-8')
    }
    if (kind === 'html') {
      if (!/^text\/html(?:;|$)/i.test(mime)) throw Error('Expected HTML')
      if (restricted(headers)) return { skipped: 'restricted response' }
    }
    if (kind === 'robots' && !/^text\/plain(?:;|$)/i.test(mime)) throw Error('Expected plain robots.txt')
    const chunks = []
    let size = 0
    for await (const chunk of response) {
      size += chunk.length
      if (size > maxBytes) throw Error('Response over 5 MB')
      chunks.push(chunk)
    }
    const body = decode(Buffer.concat(chunks))
    return kind === 'probe' ? { headers, body } : body
  } finally {
    response.destroy()
  }
}

export function parseMap(xml) {
  const stack = [], locations = []
  let root, value
  const parser = new SaxesParser({ xmlns: true })
  parser.on('doctype', () => { throw Error('DOCTYPE not supported') })
  parser.on('opentag', tag => {
    stack.push(tag.local)
    root ??= tag.local
    if (stack.length === 3 && tag.local === 'loc') value = ''
  })
  const append = text => { if (value !== undefined) value += text }
  parser.on('text', append)
  parser.on('cdata', append)
  parser.on('closetag', () => {
    if (stack.length === 3 && value !== undefined) {
      if (!value.trim() || stack[1] !== (root === 'urlset' ? 'url' : 'sitemap')) throw Error('Invalid loc')
      locations.push(value.trim())
      value = undefined
    }
    stack.pop()
  })
  parser.write(xml).close()
  if (!['urlset', 'sitemapindex'].includes(root) || !locations.length) throw Error('Invalid or empty sitemap')
  return { index: root === 'sitemapindex', locations }
}

export async function remoteSource(start, origin, limit, fetchPage = download) {
  if (!allowedURL(start, origin)) throw Error('Invalid sitemap URL')
  const permits = robotPolicy(origin, await fetchPage(new URL('/robots.txt', origin), 'robots'))
  const queue = new Set([start.href])
  const pages = new Map()
  for (const href of queue) {
    const map = new URL(href)
    if (!permits(map)) throw Error('Sitemap disallowed')
    const { index, locations } = parseMap(await fetchPage(map, 'xml'))
    for (const location of locations) {
      const url = new URL(location)
      if (url.origin !== origin || url.username || url.password || url.search || url.hash) {
        throw Error('Expected same-origin URLs without queries, fragments or credentials')
      }
      if (index) {
        if (!allowedURL(url, origin)) throw Error('Invalid nested sitemap URL')
        queue.add(url.href)
      } else {
        pages.set(url.href, () => fetchPage(url, 'html'))
      }
      if (queue.size > 50 || pages.size > limit) throw Error('Sitemap or page limit exceeded')
    }
  }
  return { pages, permits }
}
