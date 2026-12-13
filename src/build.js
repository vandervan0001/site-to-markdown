import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { allowedURL, digest } from './policy.js'
import { convert } from './convert.js'

export async function build({ pages, permits }, origin, output) {
  if (!pages.size) throw Error('No HTML pages found')
  await mkdir(output, { mode: 0o700 })
  await mkdir(join(output, 'pages'))
  const report = { origin, total: pages.size, pages: [], skipped: [], errors: [] }
  const linked = new Set()
  for (const href of [...pages.keys()].sort()) {
    const url = new URL(href)
    const path = url.pathname
    if (!allowedURL(url, origin) || !permits(url)) {
      report.skipped.push({ path, reason: 'path or robots policy' })
      continue
    }
    let html, page
    try {
      html = await pages.get(href)()
      page = typeof html === 'string' ? convert(html, url) : html
    } catch (error) {
      report.errors.push({ path, reason: error.message })
      if (/HTTP (429|503)/.test(error.message)) throw Error('Source busy. Build stopped.')
      continue
    }
    if (page.skipped) {
      report.skipped.push({ path, reason: page.skipped })
      continue
    }
    const file = 'pages/' + digest(path) + '.md'
    await writeFile(join(output, file), page.markdown, { flag: 'wx' })
    report.pages.push({ path, file, title: page.title, htmlHash: digest(html), markdownHash: digest(page.markdown) })
    for (const link of page.links) linked.add(link)
  }
  report.unlisted = [...linked].filter(path => !pages.has(origin + path)).sort()
  const lines = report.pages.map(p => '- [' + p.path + '](' + p.file + ') · <' + origin + p.path + '>')
  await writeFile(join(output, 'index.md'), ['# ' + origin, '', ...lines, ''].join('\n'))
  await writeFile(join(output, 'manifest.json'), JSON.stringify(report, null, 2) + '\n')
  return report
}
