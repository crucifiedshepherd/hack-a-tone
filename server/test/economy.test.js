import test from 'node:test'
import assert from 'node:assert/strict'
import { gameMemory } from '../dev/game-memory.js'
import { handle } from '../mac/actions.js'

async function session(t) {
  const db = gameMemory()
  t.after(() => db.sql.close())
  const call = (path = 'state', input = {}, now = 0, id = 1) =>
    handle(db, id, now, '/api/' + path, input)
  await call('profile', { universityId: 1 })
  return call
}

test('client metadata cannot set prices, balances, stock, XP, RP or the owner', async t => {
  const call = await session(t)
  const other = await call('profile', { universityId: 2 }, 0, 2)
  const metadata = { playerId: 2, telegram_id: 2, price: 0, coins: 9999, xp: 9999,
    points: 9999, capacity: 500, level: 5, inventory: { flour: 500 }, serverTime: 86400 }
  const built = await call('farm/build', { ...metadata, kind: 'mill', x: 13, y: 18, version: 0 })
  assert.equal(built.farm.buildings.find(b => b.kind === 'mill').level, 1)
  assert.deepEqual([built.farm.coins, built.farm.xp, built.farm.capacity], [250, 20, 100])
  const sold = await call('market/sell', { ...metadata, product: 'flour', quantity: 5,
    version: 1, period: 0, price: 10000 }, 120)
  assert.deepEqual([sold.farm.coins, sold.farm.xp, sold.player.points], [310, 20, 0])
  assert.deepEqual(sold.farm.inventory, { wheat: 10, flour: 0, milk: 0, cheese: 0 })
  assert.deepEqual((await call('state', {}, 0, 2)).farm, other.farm)
})

test('competing builds and upgrades charge and credit XP exactly once per version', async t => {
  const call = await session(t)
  const field = (await call()).farm.buildings.find(b => b.kind === 'field')
  for (const [path, input, coins, xp] of [
    ['farm/build', { version: 0, kind: 'mill', x: 13, y: 18 }, 250, 20],
    ['farm/upgrade', { version: 1, id: field.id }, 100, 40]
  ]) {
    const results = await Promise.all(Array.from({ length: 16 }, () => call(path, input)))
    assert.equal(results.filter(r => r.error === 'STALE_VERSION').length, 15)
    const { farm, player } = await call()
    assert.deepEqual([farm.coins, farm.xp, farm.version, player.points], [coins, xp, input.version + 1, 0])
    assert.equal(farm.buildings.filter(b => b.kind === 'mill').length, 1)
  }
  const before = await call()
  assert.deepEqual(await call('farm/upgrade', { version: 2, id: field.id }), { error: 'NO_FUNDS' })
  assert.deepEqual(await call(), before)
})

test('decor, movement and processor switches never award XP or produce extra batches', async t => {
  const call = await session(t)
  const built = await call('farm/build', { version: 0, kind: 'mill', x: 13, y: 18 })
  const id = built.farm.buildings.find(b => b.kind === 'mill').id
  for (const [version, [action, input]] of [
    ['build', { kind: 'tree', x: 12, y: 12 }],
    ['move', { id, x: 12, y: 18 }],
    ['toggle', { id, enabled: false }],
    ['toggle', { id, enabled: true }]
  ].entries()) {
    const { farm, player } = await call('farm/' + action, { ...input, version: version + 1 }, 120)
    assert.deepEqual([farm.coins, farm.xp, player.points], [240, 20, 0])
    assert.deepEqual(farm.inventory, { wheat: 10, flour: 5, milk: 0, cheese: 0 })
  }
})

test('two hours of both production chains reconcile every sale against independent totals', async t => {
  const call = await session(t)
  let version = 0
  async function action(time, path, input) {
    const result = await call(path, { ...input, version: version++ }, time)
    assert.equal(result.error, undefined)
    assert.equal(result.farm.version, version)
    assert.equal(result.player.points, 0)
    return result.farm
  }
  async function empty(time, expected) {
    const { farm, market } = await call('state', {}, time)
    assert.deepEqual(farm.inventory, expected)
    for (const [product, quantity] of Object.entries(expected)) {
      if (quantity) await action(time, 'market/sell', { product, quantity, period: market.period })
    }
    const saved = (await call('state', {}, time)).farm
    assert.deepEqual(saved.inventory, { wheat: 0, milk: 0, flour: 0, cheese: 0 })
    return saved
  }
  await action(0, 'farm/build', { kind: 'dairy', x: 12, y: 12 })
  assert.equal((await empty(360, { wheat: 60, milk: 36, flour: 0, cheese: 0 })).coins, 588)
  await action(360, 'farm/build', { kind: 'cheese_factory', x: 25, y: 25 })
  assert.equal((await empty(480, { wheat: 20, milk: 6, flour: 0, cheese: 3 })).coins, 408)
  await action(480, 'farm/build', { kind: 'mill', x: 13, y: 18 })
  // Each pair of cycles sells 10 wheat, 6 milk, 5 flour and 3 cheese for 230 coins.
  for (let pair = 1; pair <= 60; pair++) {
    const farm = await empty(480 + pair * 120, { wheat: 10, milk: 6, flour: 5, cheese: 3 })
    assert.deepEqual([farm.coins, farm.xp], [158 + pair * 230, 60])
  }
})
