#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { resolve } from 'node:path'
import { localSource, remoteSource } from './sources.js'
import { siteOrigin } from './policy.js'
import { build } from './build.js'

const usage = 'node src/cli.js (--dir DIR --origin https://example.org | --sitemap https://example.org/sitemap.xml) [--out NEW_DIR] [--limit 500]'
try {
  const string = { type: 'string' }
  const { values: args } = parseArgs({ options: {
    dir: string, origin: string, sitemap: string, out: string, limit: string, help: { type: 'boolean' }
  } })
  if (args.help) {
    console.log(usage)
  } else {
    const limit = Number(args.limit ?? 500)
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 10000) throw Error('Use a page limit from 1 to 10000')
    if (args.sitemap ? args.dir || args.origin : !args.dir || !args.origin) throw Error(usage)
    const map = args.sitemap ? new URL(args.sitemap) : null
    if (map && map.protocol !== 'https:') throw Error('HTTPS required')
    const origin = siteOrigin(map?.origin ?? args.origin)
    const out = resolve(args.out || '.mirror-' + Date.now())
    const source = map ? await remoteSource(map, origin, limit) : await localSource(args.dir, origin, limit)
    const report = await build(source, origin, out)
    const { pages, total, errors, skipped, unlisted } = report
    console.log(JSON.stringify({ out, total, converted: pages.length, skipped: skipped.length, errors: errors.length, unlisted: unlisted.length }))
    if (errors.length || !pages.length) process.exitCode = 1
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
