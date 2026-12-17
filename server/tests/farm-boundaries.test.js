import { threshold } from '../src/game/progression.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { act, advance } from '../src/game/farm.js'
import { object } from '../src/game/placement.js'
import { handle } from '../src/api.js'
import { newFarm } from '../src/game/profile.js'

const market = { period: 0, prices: { wheat: 5, milk: 8, flour: 12, cheese: 24 } }
const sale = { product: 'wheat', quantity: 10, period: 0 }
const idOf = (farm, kind) => farm.buildings.find(b => b.kind === kind).id

function addBuilding(farm, kind, x, y, level = 1) {
  const item = object(farm.nextId++, kind, x, y)
  item.level = level
  farm.buildings.push(item)
  return item
}

function action(farm, path, input) {
  return act(farm, '/api/' + path, { version: farm.version, ...input }, market)
}

function expectStock(farm, time, { wheat = 0, milk = 0, flour = 0, cheese = 0 }) {
  advance(farm, time)
  assert.deepEqual(farm.inventory, { wheat, milk, flour, cheese })
}

for (const [seconds, wheat, lastCycleAt] of [
  [0, 0, 0], [59, 0, 0], [60, 10, 60], [125, 20, 120]
]) {
  test('field at ' + seconds + 's: only completed cycles count', () => {
    const farm = newFarm(0)
    expectStock(farm, seconds, { wheat })
    assert.equal(farm.lastCycleAt, lastCycleAt)
  })
}

test('two fields add their output', () => {
  const farm = newFarm(0)
  addBuilding(farm, 'field', 12, 12)
  expectStock(farm, 60, { wheat: 20 })
})

test('field yields follow the level table', () => {
  for (const [index, wheat] of [10, 18, 30, 48, 75].entries()) {
    const farm = newFarm(0)
    farm.buildings.find(b => b.kind === 'field').level = index + 1
    expectStock(farm, 60, { wheat })
  }
})

test('moving producers cannot change who fills the last warehouse unit', () => {
  const farm = newFarm(0)
  const dairy = addBuilding(farm, 'dairy', 12, 12)
  farm.inventory.flour = 99
  const original = structuredClone(farm)
  assert.equal(action(farm, 'farm/move', { id: dairy.id, x: 24, y: 23 }), undefined)
  farm.buildings.reverse()
  for (const state of [original, farm]) {
    expectStock(state, 60, { wheat: 1, flour: 99 })
  }
})

test('purchased decor gives no XP and leaves production unchanged', () => {
  const farm = newFarm(0)
  const original = structuredClone(farm)
  for (const [x, kind] of ['tree', 'flowers'].entries()) {
    assert.equal(action(farm, 'farm/build', { kind, x: 13 + x, y: 12 }), undefined)
  }
  assert.equal(farm.xp, original.xp)
  assert.equal(farm.coins, original.coins - 25)
  advance(farm, 125)
  advance(original, 125)
  assert.deepEqual(farm.inventory, original.inventory)
  assert.equal(farm.lastCycleAt, original.lastCycleAt)
})

test('disabled field produces nothing', () => {
  const farm = newFarm(0)
  farm.buildings.find(b => b.kind === 'field').enabled = false
  expectStock(farm, 60, {})
})

test('idle farm advances its clock without producing goods', () => {
  const farm = newFarm(0)
  farm.buildings = farm.buildings.filter(b => b.kind !== 'field')
  expectStock(farm, 60, {})
  assert.equal(farm.lastCycleAt, 60)
})

for (const [name, inventory, wheat] of [
  ['full warehouse stops production', { wheat: 100 }, 100],
  ['only three free slots remain', { wheat: 97 }, 100],
  ['all products share capacity', { wheat: 10, milk: 40, flour: 25, cheese: 24 }, 11]
]) {
  test(name, () => {
    const farm = newFarm(0)
    Object.assign(farm.inventory, inventory)
    expectStock(farm, 60, { ...inventory, wheat })
  })
}

test('upgrading a full warehouse allows production next cycle', () => {
  const farm = newFarm(0)
  farm.inventory.wheat = 100
  assert.equal(action(farm, 'farm/upgrade', { id: idOf(farm, 'warehouse') }), undefined)
  assert.equal(farm.capacity, 200)
  expectStock(farm, 60, { wheat: 110 })
})

test('selling after a day offline does not recover lost output', () => {
  const farm = newFarm(0)
  expectStock(farm, 86400, { wheat: 100 })
  const dayMarket = { ...market, period: 96 }
  assert.equal(act(farm, '/api/market/sell', { ...sale, version: 0, period: 96 }, dayMarket), undefined)
  expectStock(farm, 86459, { wheat: 90 })
  expectStock(farm, 86460, { wheat: 100 })
})

// Isolate processing from replenishment by the starting field.
function millFarm(wheat, level = 1) {
  const farm = newFarm(0)
  farm.buildings = []
  addBuilding(farm, 'mill', 13, 18, level)
  farm.inventory.wheat = wheat
  return farm
}

for (const [input, wheat, flour] of [
  [0, 0, 0], [1, 1, 0], [2, 0, 1], [9, 1, 4], [100, 90, 5]
]) {
  test('mill processes whole batches from ' + input + ' wheat', () => {
    expectStock(millFarm(input), 60, { wheat, flour })
  })
}

test('disabled mill leaves the grain intact', () => {
  const farm = millFarm(20)
  assert.equal(action(farm, 'farm/toggle', { id: idOf(farm, 'mill'), enabled: false }), undefined)
  expectStock(farm, 60, { wheat: 20 })
})

test('moving a mill and reversing storage order preserve output and cycle time', () => {
  const farm = millFarm(28)
  const mill = addBuilding(farm, 'mill', 25, 25, 2)
  advance(farm, 59)
  assert.equal(action(farm, 'farm/move', { id: mill.id, x: 13, y: 12 }), undefined)
  assert.deepEqual([mill.x, mill.y], [13, 12])
  farm.buildings.reverse()
  expectStock(farm, 60, { flour: 14 })
  assert.equal(farm.lastCycleAt, 60)
})

test('cheese factory consumes milk in pairs up to its level limit', () => {
  for (let level = 1; level <= 5; level++) {
    const farm = newFarm(0)
    farm.buildings = []
    addBuilding(farm, 'cheese_factory', 13, 18, level)
    farm.inventory.milk = 6 * level + 3
    expectStock(farm, 60, { milk: 3, cheese: 3 * level })
  }
})

test('processing frees space in a full warehouse before harvest', () => {
  const farm = newFarm(0)
  farm.inventory.wheat = 100
  addBuilding(farm, 'mill', 13, 18)
  expectStock(farm, 60, { wheat: 95, flour: 5 })
})

test('level five mill processes at most 25 batches', () => {
  expectStock(millFarm(60, 5), 60, { wheat: 10, flour: 25 })
})

test('both chains process only the previous harvest', () => {
  const farm = newFarm(0)
  addBuilding(farm, 'mill', 13, 18)
  addBuilding(farm, 'dairy', 12, 12)
  addBuilding(farm, 'cheese_factory', 25, 25)
  expectStock(farm, 60, { wheat: 10, milk: 6 })
  expectStock(farm, 120, { wheat: 10, milk: 6, flour: 5, cheese: 3 })
})

test('a day offline matches minute-by-minute production', () => {
  const offline = newFarm(0)
  const online = structuredClone(offline)
  for (let time = 60; time <= 86400; time += 60) advance(online, time)
  expectStock(offline, 86400, { wheat: 100 })
  assert.deepEqual(offline, online)
})

test('a year offline skips blocked cycles but advances the clock', () => {
  const farm = newFarm(0)
  let reads = 0
  // Count capacity checks instead of relying on machine-dependent timings.
  Object.defineProperty(farm, 'capacity', { get() { reads++; return 100 } })
  expectStock(farm, 31536000, { wheat: 100 })
  assert.equal(farm.lastCycleAt, 31536000)
  assert.ok(reads <= 11)
})

for (const [name, time] of [['duplicate timestamp', 60], ['earlier timestamp', 30]]) {
  test(name + ' leaves farm unchanged', () => {
    const farm = newFarm(0)
    advance(farm, 60)
    const snapshot = structuredClone(farm)
    advance(farm, time)
    assert.deepEqual(farm, snapshot)
  })
}

test('frequent refreshes preserve the partial cycle', () => {
  const farm = newFarm(0)
  for (let time = 1; time <= 125; time++) advance(farm, time)
  assert.equal(farm.inventory.wheat, 20)
  assert.equal(farm.lastCycleAt, 120)
})

test('SQLite: upgrade settles elapsed cycles at the old level', async t => {
  const sql = new DatabaseSync(':memory:')
  t.after(() => sql.close())
  sql.exec(`CREATE TABLE players(id INTEGER PRIMARY KEY, telegram_id INTEGER UNIQUE,
    university_id INTEGER, farm TEXT, points INTEGER DEFAULT 0)`)
  const db = {
    get: (query, params) => sql.prepare(query).get(params),
    run: (query, params) => sql.prepare(query).run(params)
  }
  const initial = await handle(db, 42, 0, '/api/profile', { universityId: 1 })
  const { farm } = await handle(db, 42, 125, '/api/farm/upgrade', { id: idOf(initial.farm, 'field'), version: 0 })
  assert.equal(farm.inventory.wheat, 20)
  assert.equal(farm.lastCycleAt, 120)
  assert.equal(farm.coins, 350)
  const next = await handle(db, 42, 180, '/api/state', {})
  assert.equal(next.farm.inventory.wheat, 38)
})

function expectRejected(farm, path, input, error) {
  const snapshot = structuredClone(farm)
  assert.equal(action(farm, path, input), error)
  assert.deepEqual(farm, snapshot)
}

test('one coin short of the building price', () => {
  const farm = newFarm(0)
  farm.coins = 99
  expectRejected(farm, 'farm/build', { kind: 'field', x: 13, y: 12 }, 'NO_FUNDS')
})

test('an occupied footprint blocks construction', () => {
  const farm = newFarm(0)
  const { x, y } = farm.buildings.find(b => b.kind === 'office')
  expectRejected(farm, 'farm/build', { kind: 'field', x, y }, 'OCCUPIED')
})

test('maximum land adds 25 cells on every side', () => {
  const farm = newFarm(0)
  farm.xp = threshold(40)
  farm.coins = 5000
  const id = idOf(farm, 'office')
  for (const size of [62, 74, 86, 100]) {
    assert.equal(action(farm, 'farm/upgrade', { id }), undefined)
    assert.equal(farm.landSize, size)
  }
  for (const [x, y] of [[-14, 4], [4, -47], [86, 34], [34, 53]]) {
    expectRejected(farm, 'farm/build', { kind: 'field', x, y }, 'OUTSIDE_LAND')
  }
  for (const [x, y] of [[-13, -46], [85, 52]]) {
    assert.equal(action(farm, 'farm/build', { kind: 'field', x, y }), undefined)
  }
})

test('field cannot be upgraded past level five', () => {
  const farm = newFarm(0)
  farm.buildings.find(b => b.kind === 'field').level = 5
  expectRejected(farm, 'farm/upgrade', { id: idOf(farm, 'field') }, 'INVALID_UPGRADE')
})

for (const [name, patch] of [
  ['negative quantity', { quantity: -1 }],
  ['unknown product', { product: 'rice' }],
  ['insufficient stock', { quantity: 11 }]
]) {
  test('sale rejected: ' + name, () => {
    const farm = newFarm(0)
    advance(farm, 60)
    expectRejected(farm, 'market/sell', { ...sale, ...patch }, 'INVALID_SALE')
  })
}

test('replaying a sale cannot credit coins twice', () => {
  const farm = newFarm(0)
  advance(farm, 120)
  const input = { ...sale, version: farm.version }
  assert.equal(action(farm, 'market/sell', input), undefined)
  assert.equal(farm.coins, 550)
  assert.equal(farm.inventory.wheat, 10)
  expectRejected(farm, 'market/sell', input, 'STALE_VERSION')
})

test('sale from a previous market period is rejected', () => {
  const farm = newFarm(0)
  advance(farm, 60)
  expectRejected(farm, 'market/sell', { ...sale, period: -1 }, 'STALE_MARKET')
})

test('invalid actions leave all farm state intact', () => {
  const farm = newFarm(0)
  advance(farm, 60)
  expectRejected(farm, 'farm/toggle', { id: idOf(farm, 'field'), enabled: false }, 'INVALID_TOGGLE')
  expectRejected(farm, 'farm/upgrade', { id: farm.nextId }, 'INVALID_UPGRADE')
})

test('fixed river and road reject partial footprints, expansion opens the far bank',()=>{
  const farm=newFarm(0)
  farm.xp=threshold(40)
  farm.coins=5000
  const id=idOf(farm,'office')
  expectRejected(farm,'farm/build',{kind:'field',x:7,y:16},'OUTSIDE_LAND')
  action(farm,'farm/upgrade',{id})
  assert.equal(action(farm,'farm/build',{kind:'field',x:7,y:16}),undefined)
  const field=farm.buildings.at(-1).id
  for(const [x,y,reason] of [[9,14,'RIVER'],[11,14,'RIVER'],[8,28,'ROAD'],[10,29,'BRIDGE']]){
    expectRejected(farm,'farm/move',{id:field,x,y},reason)
    expectRejected(farm,'farm/build',{kind:'field',x,y},reason)
  }
  assert.equal(action(farm,'farm/move',{id:field,x:7,y:20}),undefined)
  action(farm,'farm/upgrade',{id})
  assert.equal(action(farm,'farm/build',{kind:'dairy',x:5,y:12}),undefined)
})

test('roadside and river margins block purchases and moves but allow the corner',()=>{
  const farm=newFarm(0)
  const id=idOf(farm,'field')
  for(const [x,y,reason] of [[12,26,'BANK'],[13,27,'ROADSIDE'],[14,28,'ROADSIDE']]){
    expectRejected(farm,'farm/build',{kind:'tree',x,y},reason)
  }
  expectRejected(farm,'farm/move',{id,x:13,y:26},'ROADSIDE')
  expectRejected(farm,'farm/build',{kind:'mill',x:13,y:25},'ROADSIDE')
  assert.equal(action(farm,'farm/move',{id,x:13,y:25}),undefined)
  farm.xp=threshold(40)
  farm.coins=5000
  assert.equal(action(farm,'farm/upgrade',{id:idOf(farm,'office')}),undefined)
  expectRejected(farm,'farm/build',{kind:'field',x:8,y:20},'BANK')
  expectRejected(farm,'farm/build',{kind:'tree',x:8,y:32},'ROADSIDE')
  assert.equal(action(farm,'farm/build',{kind:'field',x:7,y:33}),undefined)
})
