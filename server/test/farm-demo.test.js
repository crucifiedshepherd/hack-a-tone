import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gameMemory } from '../dev/game-memory.js'
import { handle } from '../mac/actions.js'

const example = JSON.parse(readFileSync(new URL('../../docs/stage0/state.json', import.meta.url)))

function session(t) {
  const db = gameMemory()
  t.after(() => db.sql.close())
  return (elapsed, path = 'state', input = {}, player = 1) =>
    handle(db, player, example.serverTime + elapsed, '/api/' + path, input)
}

test('first state matches the complete documented API example', async t => {
  const call = session(t)
  // Compare the wire JSON. The handler also has optional undefined properties.
  assert.deepEqual(JSON.parse(JSON.stringify(await call(0))), example)
})

test('demo: sign in, build and move mill, process two cycles, sell once and reopen', async t => {
  const call = session(t)
  const first = await call(0)
  const profile = await call(0, 'profile', { universityId: 1 })
  assert.equal(first.player.universityId, null)
  assert.equal(profile.player.universityId, 1)
  assert.deepEqual(await call(0), profile)

  const built = await call(0, 'farm/build', { kind: 'mill', x: 13, y: 18, version: profile.farm.version })
  const { id } = built.farm.buildings.find(b => b.kind === 'mill')
  assert.equal(built.farm.coins, 250)
  assert.equal(built.farm.xp, 20)
  const moved = await call(59, 'farm/move', { id, x: 13, y: 19, version: built.farm.version })
  const mill = moved.farm.buildings.find(b => b.id === id)
  assert.deepEqual([mill.x, mill.y], [13, 19])
  assert.equal(moved.farm.coins, 250)
  assert.equal(moved.farm.xp, 20)
  const { x, y } = moved.farm.buildings.find(b => b.kind === 'warehouse')
  const version = moved.farm.version
  assert.deepEqual(await call(59, 'farm/move', { id, x, y, version }), { error: 'OCCUPIED' })
  assert.deepEqual((await call(59)).farm, moved.farm)

  const ready = await call(120)
  assert.equal(ready.farm.version, version)
  assert.deepEqual(ready.farm.inventory, { wheat: 10, flour: 5, milk: 0, cheese: 0 })
  const sale = { version, period: ready.market.period, product: 'flour', quantity: 5 }
  const sold = await call(120, 'market/sell', sale)
  assert.equal(sold.farm.coins, 310)
  assert.equal(sold.farm.inventory.flour, 0)
  assert.deepEqual(await call(120, 'market/sell', sale), { error: 'STALE_VERSION' })
  assert.deepEqual(await call(120), sold)
  assert.deepEqual(sold.player, profile.player)
  assert.deepEqual((await call(120, 'state', {}, 2)).farm.inventory, first.farm.inventory)
})

test('market rollover requires fresh confirmation even at fixed prices', async t => {
  const call = session(t)
  await call(0, 'profile', { universityId: 1 })
  const boundary = 900 - example.serverTime % 900 + 900
  const old = await call(boundary - 1)
  const sale = { version: old.farm.version, period: old.market.period, product: 'wheat', quantity: 10 }
  assert.deepEqual(await call(boundary, 'market/sell', sale), { error: 'STALE_MARKET' })
  const fresh = await call(boundary)
  assert.equal(fresh.farm.coins, old.farm.coins)
  assert.deepEqual(fresh.farm.inventory, old.farm.inventory)
  const sold = await call(boundary, 'market/sell', { ...sale, period: fresh.market.period })
  assert.equal(sold.farm.coins, old.farm.coins + 50)
})
