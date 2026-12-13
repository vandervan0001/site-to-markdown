import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { createRouter } from '../src/route.js'

const origin = 'https://example.org'
const files = new Map([['/', 'index.html'], ['/hours.html', 'hours.html'], ['/fr/', 'fr/index.html']])
const approved = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], 'utf8')).pages : []
const route = createRouter({ origin, approved })

// Loopback only. The fixture simulates the HTTPS origin used in the export.
const server = createServer(async (req, res) => {
  try {
    const file = files.get(req.url)
    if (!file) return res.writeHead(404).end()
    const request = new Request(origin + req.url, { method: req.method, headers: req.headers })
    const html = readFileSync(new URL('./site/' + file, import.meta.url))
    const response = await route(request, new Response(html, { headers: {
      'Content-Type': 'text/html; charset=utf-8', 'Vary': 'Accept-Language'
    } }))
    res.writeHead(response.status, Object.fromEntries(response.headers))
    res.end(Buffer.from(await response.arrayBuffer()))
  } catch {
    res.writeHead(500).end()
  }
})
server.listen(Number(process.env.PORT || 4173), '127.0.0.1', () => {
  console.log('http://127.0.0.1:' + server.address().port)
})
