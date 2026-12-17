import test from 'node:test'
import assert from 'node:assert/strict'
import { gameFiles } from '../src/static.js'
import { responseStatus, handle } from '../src/api.js'
import { gameMemory } from '../scripts/game-memory.js'
import { productionPauses } from '../../shared/production.js'
import { newFarm } from '../src/game/profile.js'
import { object } from '../src/game/placement.js'
import { runLoad } from '../scripts/farm-load.js'

function get(serve, url) {
  const response = {
    setHeader() {},
    writeHead(status, headers) { this.status = status; this.mime = headers?.['Content-Type'] },
    end(body) { this.body = body }
  }
  serve({ url }, response)
  return response
}

test('each artwork manifest resolves to the same asset keys with the right media types', () => {
  const serve = gameFiles()
  const read = path => {
    const file = get(serve, '/assets/' + path)
    assert.equal(file.status, 200, path)
    const type = { jpg: 'image/jpeg', svg: 'image/svg+xml', webp: 'image/webp',
      png: 'image/png', css: 'text/css', json: 'application/json' }
    assert.equal(file.mime, type[path.split('.').pop()], path)
    assert.ok(file.body.length, path)
    return file.body
  }
  read('theme.css')
  const keys = name => {
    const manifest = JSON.parse(read(name))
    return Object.entries(manifest).flatMap(([group, entries]) =>
      Object.entries(entries).map(([key, path]) => {
        read(path)
        return group + '/' + key
      })).sort()
  }
  const main = keys('manifest.json')
  assert.deepEqual(main, keys('fallback.json'))
  for (const kind of ['field','office','warehouse','mill','dairy','cheese_factory']) {
    for (let level = 1; level <= 5; level++) assert.ok(main.includes('buildings/' + kind + '-' + level))
  }
})

test('only the dev server enables demo accounts, and assets are served by exact path', () => {
  const prod = gameFiles()
  const dev = gameFiles({ demo: true })
  assert.match(get(prod, '/?demo=2').body, /src="https:\/\/telegram.org\/js\/telegram-web-app.js"/)
  assert.doesNotMatch(get(prod, '/?demo=2').body, /<meta name="local-demo"/)
  assert.match(get(dev, '/').body, /<meta name="local-demo"/)
  for (const path of ['/assets/index.html','/assets/README.md','/server/tests/fixtures/state.json','/server/data/players.sqlite','/server/src/config.js',
    '/players.sqlite','/assets/../server/src/auth.js','/assets/icons/unknown.svg','/server.js']) {
    assert.equal(get(prod, path).status, 404)
  }
  for (const path of ['/app.js','/rewards.js','/terrain.js','/balance.js','/production.js','/art.js','/map.js','/offline.js']) {
    assert.equal(get(prod, path).mime, 'text/javascript')
  }
})

test('empty quiz is 200 null, stale actions are 409 and input errors are 400', async t => {
  const db = gameMemory()
  t.after(() => db.sql.close())
  await handle(db, 1, 0, '/api/profile', { universityId: 1 })
  const quiz = await handle(db, 1, 0, '/api/quiz', {})
  assert.equal(quiz, null)
  assert.equal(responseStatus(quiz), 200)
  assert.equal(responseStatus({ error: 'STALE_MARKET' }), 409)
  assert.equal(responseStatus({ error: 'NO_FUNDS' }), 400)
})

test('preview respects processor priority and free space without crediting inventory', () => {
  const f = newFarm(0)
  const field = f.buildings.find(b => b.kind === 'field')
  f.buildings.push(object(17, 'mill', 13, 18), object(16, 'mill', 25, 25))
  f.inventory.wheat = 2
  f.inventory.flour = 98
  const old = structuredClone(f)
  assert.deepEqual([...productionPauses(f)], [[17, 'Нужно 2 пшеницы']])
  assert.deepEqual(f, old)
  f.buildings.find(b => b.id === 16).enabled = false
  f.inventory = { wheat: 0, flour: 100, milk: 0, cheese: 0 }
  const paused = productionPauses(f)
  assert.equal(paused.get(16), 'Остановлено')
  assert.equal(paused.get(field.id), 'Нет места на складе')
})

test('concurrent farm returns and duplicate sales stay isolated across batches', async () => {
  const report = await runLoad(11, 4)
  assert.equal(report.calls, 77)
})
