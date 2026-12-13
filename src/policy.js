import { createHash } from 'node:crypto'
import robotsParser from 'robots-parser'

export const digest = data => createHash('sha256').update(data).digest('hex')
export const maxBytes = 5_000_000

export function siteOrigin(value) {
  const url = new URL(value)
  if (url.protocol !== 'https:' || url.href !== url.origin + '/' || url.port) {
    throw Error('Use a bare HTTPS origin without credentials, path or port')
  }
  return url.origin
}

export function allowedURL(url, origin) {
  if (!url || url.origin !== origin || url.href !== origin + url.pathname) return false
  let path
  try { path = decodeURIComponent(url.pathname) } catch { return false }
  if (/%(?:2f|5c)/i.test(url.pathname) || /[%\\?#;\p{C}]|\/\/|\/\./u.test(path)) return false
  return !/\/(admin|wp-admin|api|auth|login|logout|sign-?in|sign-?out|signup|account|profile|private|portal|cart|checkout|dashboard|preview|draft|internal|staging|intranet|reset-password|members|compte|connexion|panier)(?:[./_-]|$)/i.test(path)
}

export function robotPolicy(origin, body) {
  const rules = robotsParser(origin + '/robots.txt', body)
  return url => ['*', 'SiteToMarkdown'].every(name => rules.isAllowed(url.href, name) === true)
}

export function restricted(headers) {
  return headers.has('set-cookie') || headers.has('www-authenticate') ||
    /\b(private|no-store|no-transform)\b/i.test(headers.get('cache-control') || '') ||
    headers.has('x-robots-tag') || /(?:^|,)\s*(cookie|authorization|\*)\s*(?:,|$)/i.test(headers.get('vary') || '')
}
