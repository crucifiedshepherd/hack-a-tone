import test from 'node:test'
import assert from 'node:assert/strict'
import { gameMemory } from '../dev/game-memory.js'
import { handle } from '../mac/actions.js'

async function setup(t) {
  const db = gameMemory()
  t.after(() => db.sql.close())
  const call = (path = 'state', input = {}, now = 60) =>
    handle(db, 1, now, '/api/' + path, input)
  const initial = await call('profile', { universityId: 1 }, 0)
  return { db, call, initial }
}

const build = { kind: 'mill', x: 13, y: 18, version: 0 }
const sale = { product: 'wheat', quantity: 5, period: 0, version: 0 }

test('concurrent refreshes settle a single harvest without rejecting a build', async t => {
  const { call } = await setup(t)
  const [first, second, result] = await Promise.all([call(), call(), call('farm/build', build)])
  for (const response of [first, second, result]) {
    assert.equal(response.error, undefined)
    assert.equal(response.farm.inventory.wheat, 10)
    assert.equal(response.farm.lastCycleAt, 60)
  }
  assert.equal(result.farm.coins, 250)
  assert.equal(result.farm.version, 1)
  assert.deepEqual((await call()).farm, result.farm)
  const next = await call('state', {}, 120)
  assert.deepEqual(next.farm.inventory, { wheat: 10, flour: 5, milk: 0, cheese: 0 })
})

test('refresh racing two sales allows only one payout', async t => {
  const { call } = await setup(t)
  const [, ...results] = await Promise.all([call(), call('market/sell', sale), call('market/sell', sale)])
  assert.equal(results.filter(r => r.error === 'STALE_VERSION').length, 1)
  const { farm } = await call()
  assert.equal(farm.coins, 525)
  assert.equal(farm.inventory.wheat, 5)
  assert.equal(farm.version, 1)
})

test('refresh after a concurrent sale returns the stored inventory without restoring wheat', async t => {
  const { call } = await setup(t)
  const [sold, refresh] = await Promise.all([call('market/sell', sale), call()])
  assert.equal(sold.farm.coins, 525)
  assert.deepEqual(refresh.farm, sold.farm)
  assert.deepEqual((await call()).farm, sold.farm)
})

test('saved JSON with whitespace can be updated without losing existing coins', async t => {
  const { db, call, initial } = await setup(t)
  const saved = JSON.stringify({ ...initial.farm, coins: 450 }, null, 2)
  db.sql.prepare('UPDATE players SET farm=?').run(saved)
  const result = await call('farm/build', build)
  assert.equal(result.error, undefined)
  assert.equal(result.farm.coins, 200)
  assert.deepEqual((await call()).farm, result.farm)
})

test('a second write conflict stops the retry and preserves the other writer', async t => {
  const { db, call } = await setup(t)
  const run = db.run
  let attempts = 0
  db.run = (query, params) => {
    if (query.startsWith('UPDATE players SET farm=')) {
      attempts++
      db.sql.prepare("UPDATE players SET farm=json_set(farm,'$.lastCycleAt',?,'$.inventory.wheat',?)")
        .run(attempts * 60, attempts * 10)
    }
    return run(query, params)
  }
  assert.deepEqual(await call('farm/build', build, 120), { error: 'STALE_VERSION' })
  assert.equal(attempts, 2)
  const saved = JSON.parse(db.sql.prepare('SELECT farm FROM players').get().farm)
  assert.equal(saved.coins, 500)
  assert.equal(saved.inventory.wheat, 20)
  assert.equal(saved.lastCycleAt, 120)
  assert.equal(saved.version, 0)
  assert.equal(saved.buildings.some(b => b.kind === 'mill'), false)
})
