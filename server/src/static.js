import { readFileSync } from 'node:fs'
import { extname } from 'node:path'

const mime = {
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.json': 'application/json', '.css': 'text/css',
  '.js': 'text/javascript'
}

// Only named scripts and exact paths from the two artwork manifests are public.
export function gameFiles({ demo = false } = {}) {
  const files = new Map()
  function register(path, url) {
    const type = mime[extname(path)]
    if (!type) throw Error('Unsupported asset: ' + path)
    files.set(path, { type, url })
  }
  const client = new URL('../../client/', import.meta.url)
  register('/offline.js', new URL('offline.js', client))
  register('/art.js', new URL('graphics.js', client))
  register('/rewards.js', new URL('pages/rewards.js', client))
  for (const script of ['terrain.js','balance.js','production.js']) {
    register('/'+script, new URL('../../shared/'+script, import.meta.url))
  }
  // Serve the classic scripts in dependency order in one request through the tunnel.
  const parts = ['api','ui','pages/teams','pages/profile','pages/ratings',
    'pages/tournaments','navigation','pages/market','app']
  function bundle(path, scripts) {
    files.set(path, {type:mime['.js'], bytes:Buffer.from(scripts.map(name =>
      readFileSync(new URL(name+'.js',client),'utf8')).join('\n;\n'))})
  }
  bundle('/app.js', parts)
  bundle('/map.js', ['map-camera','map-renderer','map-building','map'])
  const root = new URL('../../assets/', import.meta.url)
  register('/assets/theme.css', new URL('styles.css', client))
  for (const name of ['manifest.json', 'fallback.json']) {
    const url = new URL(name, root)
    register('/assets/' + name, url)
    const manifest = JSON.parse(readFileSync(url, 'utf8'))
    for (const group of Object.values(manifest)) {
      for (const path of Object.values(group)) {
        if (!/^[a-z]+\/[a-z0-9_-]+\.(webp|jpg|png|svg)$/.test(path)) throw Error('Invalid asset path')
        register('/assets/' + path, new URL(path, root))
      }
    }
  }
  let page = readFileSync(new URL('index.html', client), 'utf8')
  if (demo) page = page.replace('<script src="https://telegram.org/js/telegram-web-app.js"></script>',
    '<meta name="local-demo" content="true">')
  return function serve(req, res) {
    const path = req.url.split('?')[0]
    res.setHeader('X-Content-Type-Options', 'nosniff')
    if (path === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
      return res.end(page)
    }
    const file = files.get(path)
    if (file) {
      try {
        file.bytes ??= readFileSync(file.url)
        res.writeHead(200, { 'Content-Type': file.type, 'Cache-Control': file.type.startsWith('image/') ? 'public, max-age=3600' : 'no-cache' })
        return res.end(file.bytes)
      } catch (error) {
        if (error.code !== 'ENOENT') throw error
      }
    }
    res.writeHead(404)
    res.end()
  }
}
