import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { digest } from './policy.js'
import { createRouter } from './route.js'

const [folder, ...paths] = process.argv.slice(2)
try {
  if (!folder || !paths.length) throw Error('Usage: node src/review.js MIRROR /path [/path...]')
  const report = JSON.parse(await readFile(join(folder, 'manifest.json'), 'utf8'))
  if (report.errors.length || report.pages.length + report.skipped.length !== report.total) {
    throw Error('Resolve the build errors first')
  }
  const approved = []
  for (const path of paths) {
    const page = report.pages.find(p => p.path === path)
    if (!page || page.file !== 'pages/' + digest(path) + '.md') throw Error('Unknown page ' + path)
    if (digest(await readFile(join(folder, page.file))) !== page.markdownHash) {
      throw Error('Markdown changed since conversion')
    }
    approved.push({ path, htmlHash: page.htmlHash, markdownHash: page.markdownHash })
  }
  const config = { origin: report.origin, approved }
  createRouter(config)
  console.log(JSON.stringify(config, null, 2))
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
