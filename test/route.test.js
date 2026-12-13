import test from 'node:test'
import assert from 'node:assert/strict'
import { createRouter, wantsMarkdown } from '../src/route.js'
import { digest } from '../src/policy.js'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from '../src/build.js'
import { localSource } from '../src/sources.js'

const origin = 'https://example.org'
const html = '<h1>Workshop</h1>'
const markdown = '# Workshop\n'
const entry = { path: '/', htmlHash: digest(html), markdownHash: digest(markdown) }
const route = createRouter({ origin, approved: [entry] })
const request = (headers = {}) => new Request(origin, { headers: { accept: 'text/markdown', ...headers } })
const response = (headers = {}, body = html) => new Response(body, { headers: {
  'content-type': 'text/html', vary: 'Accept-Encoding', etag: '"old"', ...headers
} })

test('only explicit Markdown with higher quality wins', () => {
  for (const h of [null, '*/*', 'text/*', 'text/html', 'text/markdown;q=0', 'text/markdown,*/*',
    'text/html, text/markdown', 'text/markdown;q=0.9,text/html', 'text/markdown;q=2',
    'text/markdown;q=1,text/markdown;q=0', 'text/markdown;unknown=1']) assert.equal(wantsMarkdown(h), false, h)
  for (const h of ['text/markdown', 'Text/Markdown, */*;q=0.1', 'text/html;q=0.2,text/markdown;q=0.9']) {
    assert.equal(wantsMarkdown(h), true, h)
  }
})

test('browser, crawler and agent get identical handling and cache isolation', async () => {
  for (const agent of ['Mozilla/5.0', 'Googlebot', 'OAI-SearchBot']) {
    for (const accept of ['text/html', 'text/markdown']) {
      const res = await route(request({ 'user-agent': agent, accept }), response())
      assert.equal(res.headers.get('vary'), 'Accept-Encoding, Accept')
      assert.equal(res.headers.get('content-type').split(';')[0], accept)
      assert.equal(await res.text(), accept === 'text/html' ? html : markdown)
      if (accept === 'text/markdown') {
        assert.equal(res.headers.get('cache-control'), 'private, no-store')
        assert.equal(res.headers.get('etag'), null)
      } else assert.equal(res.headers.get('etag'), '"old"')
    }
  }
})

test('off by default, pinned to the reviewed HTML and Markdown', async () => {
  assert.equal(await (await createRouter({ origin })(request(), response())).text(), html)
  const stale = await route(request(), response({}, html + ' updated'))
  assert.equal(await stale.text(), html + ' updated')
  const mismatch = createRouter({ origin, approved: [{ ...entry, markdownHash: digest('Extra claims') }] })
  assert.equal(await (await mismatch(request(), response())).text(), html)
  assert.throws(() => createRouter({ origin, approved: [{ ...entry, path: '/admin/' }] }))
})

test('restricted requests and responses keep HTML', async () => {
  for (const headers of [{ cookie: 'a=b' }, { authorization: 'x' }, { range: 'bytes=0-2' }, { 'if-none-match': '*' }]) {
    assert.equal(await (await route(request(headers), response())).text(), html)
  }
  for (const headers of [{ 'set-cookie': 'a=b' }, { 'cache-control': 'private' }, { 'cache-control': 'no-transform' },
    { 'content-encoding': 'gzip' }, { 'x-robots-tag': 'noindex' }, { vary: 'Cookie' }, { 'content-type': 'application/json' }]) {
    assert.equal(await (await route(request(), response(headers))).text(), html)
  }
  for (const url of [origin + '/other', origin + '/?q=test', 'https://other.example/']) {
    assert.equal(await (await route(new Request(url, request()), response())).text(), html)
  }
  assert.equal((await route(request(), new Response(null, { status: 304 }))).status, 304)
})

test('preview serves both formats over HTTP on the same URL', { timeout: 10000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), 'md-http-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const out = join(root, 'result')
  await build(await localSource('example/site', origin, 3), origin, out)
  const child = spawn(process.execPath, ['example/server.js', join(out, 'manifest.json')], {
    env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'inherit']
  })
  t.after(() => child.kill())
  const [data] = await once(child.stdout, 'data')
  const url = data.toString().trim()
  for (const accept of ['text/html', 'text/markdown', 'text/html']) {
    const res = await fetch(url, { headers: { accept }, signal: AbortSignal.timeout(2000) })
    assert.equal(res.status, 200)
    assert.equal(res.headers.get('content-type').split(';')[0], accept)
    assert.match(await res.text(), accept === 'text/html' ? /<h1>Repair workshop/ : /# Repair workshop/)
  }
})
