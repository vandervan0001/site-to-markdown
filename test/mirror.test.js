import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, mkdtemp, writeFile, mkdir, symlink, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { convert } from '../src/convert.js'
import { build } from '../src/build.js'
import { digest, allowedURL, siteOrigin } from '../src/policy.js'
import { localSource, remoteSource, parseMap, publicAddress } from '../src/sources.js'

const origin = 'https://example.org'
const home = new URL(origin)
async function scratch(t) {
  const folder = await mkdtemp(join(tmpdir(), 'md-test-'))
  t.after(() => rm(folder, { recursive: true, force: true }))
  return folder
}

test('CLI exports every fixture page, resolves links and preserves facts', async t => {
  const out = join(await scratch(t), 'result')
  const args = ['src/cli.js', '--dir', 'example/site', '--origin', origin, '--out', out]
  const run = spawnSync(process.execPath, args)
  assert.equal(run.status, 0, run.stderr.toString())
  const report = JSON.parse(await readFile(join(out, 'manifest.json')))
  assert.deepEqual(report.pages.map(p => p.path), ['/', '/fr/', '/hours.html'])
  assert.deepEqual(report.unlisted, [])
  const results = []
  for (const page of report.pages) {
    const text = await readFile(join(out, page.file), 'utf8')
    assert.equal(digest(text), page.markdownHash)
    results.push(text)
  }
  assert.match(results[0], /No\. The last check-in is at \*\*16:30/)
  assert.match(results[0], /https:\/\/example.org\/fr\//)
  assert.match(results[1], /Dernier accueil/)
  assert.match(results[2], /\| Saturday \| 10:00–17:00 \|/)
  assert.equal(spawnSync(process.execPath, args).status, 1)
})

test('path filters, robots, symlinks, noindex, gaps and empty shells are distinct', async t => {
  const root = await scratch(t)
  const dir = join(root, 'input')
  await mkdir(dir)
  await writeFile(join(dir, 'robots.txt'), 'User-agent: *\nDisallow: /wip.html')
  for (const name of ['wip', 'admin', 'ok']) await writeFile(join(dir, name + '.html'), '<a href="/missing">Visible</a>')
  await symlink(join(dir, 'ok.html'), join(dir, 'alias.html'))
  await writeFile(join(dir, 'empty.html'), '<script>render()</script>')
  await writeFile(join(dir, 'no.html'), '<meta name="robots" content="noindex">Visible')
  const source = await localSource(dir, origin, 10)
  const report = await build(source, origin, join(root, 'output'))
  assert.equal(report.total, 5)
  assert.deepEqual(report.skipped.map(p => p.path), ['/admin.html', '/no.html', '/wip.html'])
  assert.deepEqual(report.errors.map(p => p.path), ['/empty.html'])
  assert.deepEqual(report.pages.map(p => p.path), ['/ok.html'])
  assert.deepEqual(report.unlisted, ['/missing'])
  await assert.rejects(localSource(dir, origin, 2), /limit/)
})

test('exclude active, hidden and sensitive content and keep the public copy', () => {
  const page = convert('<p>Visible</p><span hidden>secret</span><style>secret</style>' +
    '<div aria-hidden="true">secret</div><div style="display:none">secret</div>' +
    '<input value="secret"><a href="/login?key=secret">Label</a><script>secret</script>' +
    '<table onclick="secret"><tr><td>Value</td></tr></table>', home)
  assert.match(page.markdown, /Visible/)
  assert.match(page.markdown, /Value/)
  assert.doesNotMatch(page.markdown, /secret/)
})

test('skip noncanonical, redirected and restricted HTML', () => {
  for (const head of ['<link rel="canonical" href="/other">', '<meta http-equiv="refresh">',
    '<meta name="googlebot" content="none">','<input type="password">', '<base href="https://other.example/">']) {
    assert.ok(convert(head + 'Content', home).skipped)
  }
  assert.equal(convert('<link rel="canonical" href="/">Content', home).markdown, 'Content\n')
})

test('reject unsafe or noncanonical addresses', () => {
  for (const path of ['/fr/%61dmin/orders', '/api/data', '/x%2Flogin', '/p?q=1', '/%2500', '//other.test']) {
    assert.equal(allowedURL(new URL(path, home), origin), false)
  }
  assert.ok(allowedURL(new URL('/fr/%C3%A9nergie', home), origin))
  assert.throws(() => siteOrigin('https://someone@example.org'))
  for (const ip of ['127.0.0.1', '10.0.0.1', '169.254.169.254', '::1', '::ffff:127.0.0.1']) {
    assert.equal(publicAddress(ip), false)
  }
  assert.ok(publicAddress('1.1.1.1'))
})

test('sitemap index, deduplication, robot restrictions and same origin', async t => {
  const start = new URL('/sitemap.xml', home)
  const calls = []
  const source = await remoteSource(start, origin, 5, async (url, kind) => {
    calls.push(url.pathname)
    if (kind === 'robots') return 'User-agent: SiteToMarkdown\nDisallow: /under-review'
    if (url.href === start.href) return '<sitemapindex><sitemap><loc>https://example.org/a.xml</loc></sitemap></sitemapindex>'
    if (kind === 'xml') return '<urlset>' + ['/', '/', '/under-review', '/admin'].map(p =>
      '<url><loc>' + origin + p + '</loc></url>').join('') + '</urlset>'
    return '<p>Public</p>'
  })
  const report = await build(source, origin, join(await scratch(t), 'out'))
  assert.equal(report.pages.length, 1)
  assert.equal(report.skipped.length, 2)
  assert.deepEqual(calls, ['/robots.txt', '/sitemap.xml', '/a.xml', '/'])
  await assert.rejects(remoteSource(start, origin, 5, async (_, kind) => kind === 'robots' ? '' :
    '<urlset><url><loc>https://other.example/</loc></url></urlset>'), /same-origin/)
  assert.throws(() => parseMap('<!DOCTYPE root><urlset/>'), /DOCTYPE/)
})

test('keep meaningful image descriptions when a URL must be dropped', () => {
  const result = convert('<div class="hidden">test</div><img src="/pic?token=private" alt="Blue bike">', home)
  assert.equal(result.markdown, 'Blue bike\n')
})

test('review pins only selected pages and rejects edited exports', async t => {
  const out = join(await scratch(t), 'out')
  const report = await build(await localSource('example/site', origin, 3), origin, out)
  const review = () => spawnSync(process.execPath, ['src/review.js', out, '/fr/'])
  const run = review()
  assert.equal(run.status, 0, run.stderr.toString())
  assert.deepEqual(JSON.parse(run.stdout).approved.map(p => p.path), ['/fr/'])
  await writeFile(join(out, report.pages[1].file), 'changed')
  const stale = review()
  assert.equal(stale.status, 1)
  assert.match(stale.stderr.toString(), /changed/)
})
