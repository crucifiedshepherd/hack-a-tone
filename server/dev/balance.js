// Run from server/: node dev/balance.js [--json]
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'
import { handle } from '../mac/actions.js'
import { act, advance, prices, upgradeCost } from '../mac/farm.js'
import { newFarm } from '../tgcloud/lib/profile.js'
import { object, placeError, sizes } from '../tgcloud/lib/map.js'

const plans = {
  start: [],
  field: ['field'],
  upgrade: ['upgrade'],
  mill: ['mill'],
  dairy: ['dairy'],
  flour: ['field', 'mill'],
  grain: Array(5).fill('field'),
  storage: ['warehouse', 'field', 'field', 'field'],
  cheese: ['dairy', 'cheese_factory']
}

// Deterministic first fit, without moving existing buildings or decorations.
function* positions(farm, kind) {
  const edge = (40 - farm.landSize) / 2
  for (let y = edge; y < 40 - edge; y++) {
    for (let x = edge; x < 40 - edge; x++) {
      if (!placeError(farm, object(farm.nextId, kind, x, y))) yield { x, y }
    }
  }
}

// Only the copy advances. Sampling an offline run must not write player state.
function storedValue(state, minute) {
  const farm = structuredClone(state.farm)
  advance(farm, minute * 60)
  return Object.entries(farm.inventory)
    .reduce((sum, [key, count]) => sum + count * state.market.prices[key], farm.coins)
}

function fullAfterCycles(initial) {
  const farm = structuredClone(initial)
  for (let cycle = 1; cycle <= farm.capacity; cycle++) {
    advance(farm, farm.lastCycleAt + farm.cycleSeconds)
    const used = Object.values(farm.inventory).reduce((a, b) => a + b, 0)
    if (used === farm.capacity) return cycle
  }
  return null
}

export async function simulate(plan, interval) {
  if (!Object.hasOwn(plans, plan) || !Number.isInteger(interval) || interval < 1) {
    throw Error('Invalid plan or interval')
  }
  const sql = new DatabaseSync(':memory:')
  try {
    sql.exec(`CREATE TABLE players(id INTEGER PRIMARY KEY, telegram_id INTEGER UNIQUE,
      university_id INTEGER, farm TEXT, points INTEGER DEFAULT 0)`)
    const db = {
      get: (query, params) => sql.prepare(query).get(params),
      run: (query, params) => sql.prepare(query).run(params)
    }
    let state, minute = 0, sales = 0
    const purchases = []
    const pending = [...plans[plan]]
    const snapshots = {}
    let fullAfter
    async function request(path, input = {}) {
      const result = await handle(db, 1, minute * 60, '/api/' + path,
        { version: state?.farm.version, ...input })
      if (result.error) throw Error(plan + ' ' + path + ' ' + result.error)
      state = result
    }
    await request('profile', { universityId: 1 })
    for (; minute <= 60; minute++) {
      const visit = minute % interval === 0 || minute === 60
      if (!visit) {
        if ([5, 15, 30].includes(minute)) snapshots[minute] = storedValue(state, minute)
        continue
      }
      if (minute > 0) {
        await request('state')
        // Reserve one batch for each active level-one processor in these plans.
        const has = kind => state.farm.buildings.some(b => b.kind === kind && b.enabled)
        const keep = minute === 60 ? {} : {
          wheat: has('mill') ? 10 : 0, milk: has('cheese_factory') ? 6 : 0
        }
        for (const [product, units] of Object.entries(state.farm.inventory)) {
          const quantity = units - (keep[product] ?? 0)
          if (quantity <= 0) continue
          await request('market/sell', { product, quantity, period: state.market.period })
          sales++
        }
      }
      while (pending.length && minute < 60) {
        const kind = pending[0]
        const { farm, buildPrices, upgradePrices } = state
        if (kind === 'upgrade' || kind === 'warehouse') {
          const target = kind === 'upgrade' ? 'field' : kind
          const { id } = farm.buildings.find(b => b.kind === target)
          if (upgradePrices[id] > farm.coins) break
          await request('farm/upgrade', { id })
        } else {
          if (buildPrices[kind] > farm.coins) break
          const [position] = positions(farm, kind)
          if (!position) throw Error('No space for ' + kind)
          await request('farm/build', { kind, ...position })
        }
        purchases.push({ kind, minute })
        pending.shift()
      }
      if (minute === 0) fullAfter = fullAfterCycles(state.farm)
      if ([5, 15, 30, 60].includes(minute)) snapshots[minute] = storedValue(state, minute)
    }
    return { plan, interval, snapshots, sales, fullAfter, purchases, pending, market: state.market.prices }
  } finally {
    sql.close()
  }
}

// Measure incremental value at full supply, including the cost of consumed inputs.
export function margins(market) {
  const rows = []
  for (const kind of ['field', 'dairy', 'mill', 'cheese_factory']) {
    let previous = 0
    for (let level = 1; level <= 5; level++) {
      const farm = newFarm(0)
      farm.buildings = [{ ...object(1, kind, 12, 12), level }]
      if (kind === 'mill') farm.inventory.wheat = 50
      if (kind === 'cheese_factory') farm.inventory.milk = 30
      const before = { ...farm.inventory }
      advance(farm, farm.cycleSeconds)
      const value = Object.entries(farm.inventory)
        .reduce((sum, [key, n]) => sum + (n - before[key]) * market[key], 0)
      const cost = level === 1 ? prices[kind] : upgradeCost({ kind, level: level - 1 })
      const gain = value - previous
      rows.push({ kind, level, cost, value, perCell: +(value / sizes[kind] ** 2).toFixed(2),
        gain, paybackCycles: gain > 0 ? Math.ceil(cost / gain) : null })
      previous = value
    }
  }
  return rows
}

export function landReport() {
  const rows = []
  const farm = newFarm(0)
  const office = farm.buildings.find(b => b.kind === 'office')
  const warehouse = farm.buildings.find(b => b.kind === 'warehouse')
  // Counterfactual capacity benchmark with enough coins for every upgrade.
  farm.coins = 1_000_000
  const startingCoins = farm.coins
  for (;;) {
    const full = structuredClone(farm)
    for (let level = 1; level < 5; level++) {
      upgrade(full, warehouse.id)
    }
    for (const pos of positions(full, 'field')) {
      const error = act(full, '/api/farm/build', { ...pos, kind: 'field', version: full.version })
      if (error) throw Error(error)
    }
    const fields = full.buildings.filter(b => b.kind === 'field').length
    advance(full, full.cycleSeconds)
    rows.push({ size: farm.landSize, officeCost: startingCoins - farm.coins,
      fields, firstHarvest: full.inventory.wheat, capacity: full.capacity })
    if (upgradeCost(office) === null) break
    upgrade(farm, office.id)
  }
  return rows
}

function upgrade(farm, id) {
  const error = act(farm, '/api/farm/upgrade', { version: farm.version, id })
  if (error) throw Error(error)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const runs = []
  for (const interval of [1, 5, 60]) {
    for (const plan of Object.keys(plans)) runs.push(await simulate(plan, interval))
  }
  const report = { runs, margins: margins(runs[0].market), land: landReport() }
  if (process.argv.includes('--json')) console.log(JSON.stringify(report, null, 2))
  else {
    console.table(runs.map(({ plan, interval, snapshots, sales, fullAfter, pending }) =>
      ({ plan, interval, ...snapshots, sales, fullAfter, pending: pending.join(',') })))
    console.table(report.margins)
    console.table(report.land)
  }
}
