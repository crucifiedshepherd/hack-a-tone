import test from 'node:test'
import assert from 'node:assert/strict'
import { gameMemory } from '../scripts/game-memory.js'
import { handle } from '../src/api.js'
import { snapshot, productionReport } from '../../client/offline.js'

async function open(t) {
  const db = gameMemory()
  t.after(() => db.sql.close())
  const call = (time, path = 'state', input = {}, id = 1) =>
    handle(db, id, time, '/api/' + path, input)
  await call(0, 'profile', { universityId: 1 })
  return call
}

test('first visit, invalid cache, unchanged clock and another player give no report', async t => {
  const call = await open(t)
  const before = snapshot(await call(0))
  const next = await call(60)
  for (const invalid of [null, {}, { ...before, inventory: {} }, { ...before, serverTime: 61 }]) {
    assert.equal(productionReport(invalid, next), null)
  }
  assert.equal(productionReport(before, await call(60, 'state', {}, 2)), null)
  assert.equal(productionReport(snapshot(next), await call(60)), null)
})

test('elapsed time differs from completed cycles and goods are not cash', async t => {
  const call = await open(t)
  const before = snapshot(await call(59))
  const state = await call(125)
  const original = structuredClone(state)
  const report = productionReport(before, state)
  assert.equal(report.seconds, 66)
  assert.equal(report.cycles, 2)
  assert.equal(report.valueChange, 100)
  assert.equal(report.used, 20)
  assert.equal(state.farm.coins, 500)
  assert.deepEqual(state, original)
  assert.deepEqual(await call(125), original)
})

test('two harvests with a mill count consumed wheat only once', async t => {
  const call = await open(t)
  const built = await call(0, 'farm/build', { kind: 'mill', version: 0, x: 13, y: 18 })
  const state = await call(120)
  const report = productionReport(snapshot(built), state)
  assert.deepEqual(report.produced, { wheat: 20, flour: 5, milk: 0, cheese: 0 })
  assert.equal(report.consumed.wheat, 10)
  assert.equal(report.delta.wheat, 10)
  assert.equal(report.stockValue, 110)
  assert.equal(report.valueChange, 110)
})

test('dairy processing includes milk consumed from the previous stock', async t => {
  const call = await open(t)
  await call(0, 'farm/build', { kind: 'dairy', version: 0, x: 13, y: 12 })
  await call(480, 'market/sell', { product: 'wheat', period: 0, quantity: 60, version: 1 })
  await call(480, 'market/sell', { product: 'milk', period: 0, quantity: 13, version: 2 })
  const built = await call(480, 'farm/build', { kind: 'cheese_factory', version: 3, x: 25, y: 24 })
  const report = productionReport(snapshot(built), await call(540))
  assert.equal(report.consumed.milk, 6)
  assert.equal(report.produced.cheese, 3)
  assert.equal(report.delta.milk, 0)
  assert.equal(report.valueChange, 122)
})

test('full warehouse gives no false offline gain', async t => {
  const call = await open(t)
  const full = snapshot(await call(600))
  const report = productionReport(full, await call(86400))
  assert.equal(report.used, report.capacity)
  assert.equal(report.stockValue, 500)
  assert.equal(report.valueChange, 0)
})

test('a different farm version suppresses the report even after more production', async t => {
  const call = await open(t)
  const before = snapshot(await call(0))
  await call(60, 'market/sell', { product: 'wheat', period: 0, quantity: 1, version: 0 })
  assert.equal(productionReport(before, await call(120)), null)
})
