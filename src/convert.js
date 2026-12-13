import { parse, serialize } from 'parse5'
import Turndown from 'turndown'
import gfm from 'turndown-plugin-gfm'
import { allowedURL } from './policy.js'

const ignored = new Set(['script', 'style', 'template', 'noscript', 'iframe', 'object',
  'input', 'textarea', 'select', 'canvas', 'svg', 'embed'])
const renderer = new Turndown({ headingStyle: 'atx', codeBlockStyle: 'fenced' })
renderer.use(gfm.tables)
renderer.use(gfm.strikethrough)
renderer.addRule('imageLabel', {
  filter: node => node.nodeName === 'IMG' && !node.getAttribute('src'),
  replacement: (_, node) => renderer.escape(node.getAttribute('alt') || '')
})
renderer.addRule('summary', {
  filter: 'summary', replacement: text => '\n\n**' + text.trim() + '**\n\n'
})

export function convert(html, url) {
  const document = parse(html)
  const links = new Set()
  let body, title, blocked, base = url
  function inspect(node, depth = 0) {
    if (depth > 200) throw Error('HTML nesting limit')
    const tag = node.tagName
    const attrs = Object.fromEntries((node.attrs || []).map(a => [a.name, a.value]))
    if (tag === 'base' && attrs.href != null) {
      base = URL.parse(attrs.href, url)
      if (base?.origin !== url.origin) blocked = 'external base URL'
    }
    if (tag === 'meta') {
      if (/^(robots|.*bot|.*bot-.*)$/i.test(attrs.name?.trim()) &&
          /\b(noindex|none|nosnippet|noarchive|noai)\b/i.test(attrs.content)) blocked = 'robots directive'
      if (/^refresh$/i.test(attrs['http-equiv'])) blocked = 'refresh'
    }
    if (tag === 'link' && /(?:^|\s)canonical(?:$|\s)/i.test(attrs.rel) &&
        URL.parse(attrs.href || '', base)?.href !== url.href) blocked = 'other canonical URL'
    if (tag === 'input' && /^password$/i.test(attrs.type)) blocked = 'password field'
    if (tag === 'title' && !title) title = node.childNodes[0]?.value?.trim()
    if (ignored.has(tag) || /(?:^|\s)(hidden|d-none)(?:$|\s)/i.test(attrs.class) || 'hidden' in attrs || 'data-nosnippet' in attrs ||
        /^true$/i.test(attrs['aria-hidden']) || /(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(attrs.style)) return false
    if (tag === 'body') body = node
    // Turndown preserves some tables as raw HTML. Drop paint, handlers and form data.
    if (node.attrs) node.attrs = node.attrs.filter(a => ['start', 'colspan', 'rowspan'].includes(a.name) && /^\d+$/.test(a.value))
    if (tag === 'a' || tag === 'img') {
      const key = tag === 'a' ? 'href' : 'src'
      const target = attrs[key] && base && URL.parse(attrs[key], base)
      const safe = target && ['http:', 'https:'].includes(target.protocol) &&
        !target.username && !target.password && !target.search &&
        (target.origin !== url.origin || allowedURL(new URL(target.pathname, url.origin), url.origin))
      if (tag === 'img' && attrs.alt) node.attrs.push({name: 'alt', value: attrs.alt})
      if (safe) {
        node.attrs.push({name: key, value: target.href})
        if (tag === 'a' && target.origin === url.origin) links.add(target.pathname)
      }
    }
    if (node.childNodes) node.childNodes = node.childNodes.filter(child => inspect(child, depth + 1))
    return true
  }
  inspect(document)
  if (blocked) return { skipped: blocked }
  if (!body) throw Error('Missing body')
  const markdown = renderer.turndown(serialize(body)).trim()
  if (!markdown) throw Error('Empty HTML. Export the rendered page first.')
  return { markdown: markdown + '\n', title: title || url.pathname, links: [...links].sort() }
}
