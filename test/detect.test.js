import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readResponse } from '../src/sources.js'
import { detect } from '../src/detect.js'

const url = 'https://example.org/fr/'
const html = 'text/html'
const markdown = 'text/markdown'

function fixture(responses, robots = '') {
  const calls = []
  async function fetchPage(target, kind, accept) {
    calls.push([target.href, kind, accept])
    if (kind === 'robots') return robots
    const item = responses.shift()
    if (item instanceof Error) throw item
    const [type, headers = {}, body = 'fixture'] = item
    return { headers: new Headers({ 'content-type': type + '; charset=utf-8', ...headers }), body }
  }
  return { calls, fetchPage }
}

test('prefer working Markdown regardless of CDN and verify HTML after the Markdown request', async () => {
  for (const provider of [{}, { server: 'cloudflare' }]) {
    const headers = { ...provider, vary: 'Accept-Encoding, ACCEPT' }
    const site = fixture([[html, headers], [markdown, headers], [html, headers]])
    const result = await detect(url, site.fetchPage)
    assert.equal(result.decision, 'existing-markdown')
    assert.deepEqual(result.warnings, [])
    assert.deepEqual(site.calls, [
      ['https://example.org/robots.txt', 'robots', undefined],
      [url, 'probe', html], [url, 'probe', markdown], [url, 'probe', html]
    ])
  }
})

test('Cloudflare hints suggest a dashboard check without inferring plan or activation', async () => {
  for (const hint of [{ 'cf-ray': 'fixture' }, { server: 'Cloudflare' }]) {
    const site = fixture([[html], [html, hint], [html]])
    const result = await detect(url, site.fetchPage)
    assert.equal(result.decision, 'check-cloudflare')
    assert.match(result.nextStep, /Markdown for Agents/)
    assert.match(result.warnings.join(' '), /ai-train=yes/)
  }
  const other = fixture([[html], [html], [html]])
  assert.equal((await detect(url, other.fetchPage)).decision, 'review-host')
})

test('header-only detection flags cache and training concerns without leaking raw headers', async () => {
  const site = fixture([[html], [markdown, {
    'content-signal': 'search=yes, ai-train=yes', 'set-cookie': 'private-marker', vary: 'Accept'
  }, null], [html]])
  const result = await detect(url, site.fetchPage)
  assert.equal(result.observations[1].headersOnly, true)
  assert.equal(result.observations[1].aiTrain, 'yes')
  assert.doesNotMatch(JSON.stringify(result), /private-marker/)
  for (const warning of ['Vary: Accept', 'ai-train=yes', 'Headers only', 'signals differ']) {
    assert.ok(result.warnings.some(text => text.includes(warning)))
  }
})

test('uncertain responses stop routing decisions', async () => {
  for (const response of [
    [markdown], [html, markdown, markdown], [html, 'application/json']
  ]) {
    await assert.rejects(detect(url, fixture(response.map(t => [t])).fetchPage), /HTML/)
  }
  for (const body of ['', '<!doctype html><html>wrong format</html>']) {
    await assert.rejects(detect(url, fixture([[html], [markdown, {}, body]]).fetchPage), /HTML/)
  }
  const limited = fixture([[html], Error('HTTP 429')])
  await assert.rejects(detect(url, limited.fetchPage), /429/)
  assert.equal(limited.calls.length, 3)
})

test('respect robots and reject private paths before requesting pages', async () => {
  const site = fixture([], 'User-agent: *\nDisallow: /fr/')
  for (const target of [url + 'admin/', url + '?id=1', 'http://example.org/']) {
    await assert.rejects(detect(target, site.fetchPage), /HTTPS/)
  }
  assert.equal(site.calls.length, 0)
  await assert.rejects(detect(url, site.fetchPage), /robots.txt/)
  assert.equal(site.calls.length, 1)
})

test('CLI reports an inconclusive decision on invalid input without echoing credentials', () => {
  const result = spawnSync(process.execPath, ['src/detect.js', 'https://never-print@example.org/'])
  assert.equal(result.status, 1)
  assert.equal(JSON.parse(result.stderr).decision, 'inconclusive')
  assert.doesNotMatch(result.stderr.toString(), /never-print/)
})

test('the probe may observe formats without relaxing body export rules', async () => {
  let reads = 0
  let destroyed = 0
  const response = (headers = {}) => ({
    statusCode: 200,
    headers: { 'content-type': html, ...headers },
    async * [Symbol.asyncIterator]() {
      reads++
      yield Buffer.from('public fixture')
    },
    destroy() { destroyed++ }
  })
  assert.equal(await readResponse(response(), 'html'), 'public fixture')
  assert.equal((await readResponse(response(), 'probe')).body, 'public fixture')
  for (const headers of [{ 'set-cookie': 'session=fixture' }, { 'cache-control': 'private, no-store' }]) {
    assert.equal((await readResponse(response(headers), 'probe')).body, null)
    assert.equal((await readResponse(response(headers), 'html')).skipped, 'restricted response')
  }
  await assert.rejects(readResponse(response({ 'cf-mitigated': 'challenge' }), 'probe'), /Restricted/)
  assert.equal(reads, 2)
  assert.equal(destroyed, 7)
})
