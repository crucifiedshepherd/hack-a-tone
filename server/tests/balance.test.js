import test from 'node:test'
import assert from 'node:assert/strict'
import { landReport, margins, simulate } from '../scripts/balance.js'
import { newFarm } from '../src/game/profile.js'
import { advance } from '../src/game/farm.js'

test('offline snapshots agree with a single hour-long server tick', async () => {
  const run = await simulate('start', 60)
  const farm = newFarm(0)
  advance(farm, 3600)
  assert.equal(run.sales, 1)
  assert.equal(run.snapshots[60], farm.coins + farm.inventory.wheat * run.market.wheat)
  assert.deepEqual(run.snapshots, { 5: 750, 15: 1000, 30: 1000, 60: 1000 })
  assert.equal(run.fullAfter, 10)
})

test('warehouse capacity reverses the ranking when sales are less frequent', async () => {
  const frequent = await simulate('grain', 1)
  const occasional = await simulate('grain', 5)
  const warehouse = await simulate('storage', 5)
  assert.equal(frequent.snapshots[60], 18000)
  assert.equal(occasional.snapshots[60], 6000)
  assert.equal(warehouse.snapshots[60], 12050)
  assert.equal(occasional.sales, 12)
  assert.equal(occasional.fullAfter, 2)
  assert.equal(warehouse.fullAfter, 5)
})

test('mill reserves grain between sales and liquidates all goods at the end', async () => {
  const run = await simulate('mill', 1)
  assert.equal(run.snapshots[60], 500 - 250 + 59 * 5 * run.market.flour + 10 * run.market.wheat)
  assert.equal((await simulate('mill', 60)).snapshots[60], 1443)
})

test('deferred purchases require a visit with enough cash before the horizon', async () => {
  const daily = await simulate('cheese', 60)
  assert.deepEqual(daily.pending, ['cheese_factory'])
  const active = await simulate('cheese', 1)
  assert.deepEqual(active.purchases, [{ kind: 'dairy', minute: 0 }, { kind: 'cheese_factory', minute: 5 }])
  assert.deepEqual(active.pending, [])
})

test('payback accounts for input costs and the previous production level', async () => {
  const { market } = await simulate('start', 60)
  const rows = margins(market)
  assert.equal(rows.length, 20)
  const mill = rows.find(row => row.kind === 'mill')
  assert.equal(mill.value, 5 * market.flour - 10 * market.wheat)
  assert.equal(mill.paybackCycles, 25)
  const field = rows.find(row => row.kind === 'field' && row.level === 2)
  assert.equal(field.gain, 8 * market.wheat)
  assert.equal(field.paybackCycles, 4)
  assert.equal(margins({ ...market, flour: 0 }).find(row => row.kind === 'mill').paybackCycles, null)
})

test('expansion increases field count but never bypasses the warehouse cap', () => {
  const rows = landReport()
  assert.deepEqual(rows.map(row => row.size), [50, 62, 74, 86, 100])
  assert.deepEqual(rows.map(row => row.officeCost), [0, 300, 900, 1800, 3000])
  for (const [index, row] of rows.entries()) {
    if (index) assert.ok(row.fields > rows[index - 1].fields)
    assert.ok(row.fields * 4 <= row.size ** 2)
    assert.equal(row.firstHarvest, Math.min(row.fields * 10, row.capacity))
  }
})
