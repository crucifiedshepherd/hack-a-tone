// Local handler benchmark only. No listener, external requests or on-disk database.
import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
import { pathToFileURL } from 'node:url'
import { handle } from '../src/api.js'
import { productionReport, snapshot } from '../../client/offline.js'
import { gameMemory } from './game-memory.js'

export async function runLoad(players = 1000, batchSize = 25) {
  const db = gameMemory()
  const durations = []
  async function call(id, now, path, input = {}) {
    const start = performance.now()
    const result = await handle(db, id, now, '/api/' + path, input)
    JSON.stringify(result)
    durations.push(performance.now() - start)
    return result
  }

  async function play(id) {
    const fresh = await call(id, 0, 'profile', { universityId: 1 + id % 3 })
    assert.equal(fresh.farm.coins, 500)
    const built = await call(id, 0, 'farm/build', {
      version: fresh.farm.version, x: 13, y: 18, kind: 'mill'
    })
    const now = 86400
    const ready = await call(id, now, 'state')
    const report = productionReport(snapshot(built), ready)
    assert.equal(report.used, 100)
    assert.equal(report.cycles, 1440)
    assert.equal(report.valueChange, report.stockValue)
    assert.equal(productionReport(snapshot(ready), await call(id, now, 'state')), null)

    // Both requests target the same inventory and version.
    const sale = { version: ready.farm.version, period: ready.market.period, product: 'flour', quantity: 5 }
    const pair = await Promise.all([call(id, now, 'market/sell', sale), call(id, now, 'market/sell', sale)])
    assert.equal(pair.filter(r => r.error === 'STALE_VERSION').length, 1)
    assert.equal(pair.filter(r => !r.error).length, 1)
    const saved = await call(id, now, 'state')
    assert.equal(saved.farm.inventory.flour, ready.farm.inventory.flour - sale.quantity)
    assert.equal(saved.farm.coins, 310)
    assert.equal(saved.farm.version, 2)
    assert.equal(saved.player.points, 0)
  }

  try {
    assert.ok(Number.isSafeInteger(players) && players > 0)
    assert.ok(Number.isSafeInteger(batchSize) && batchSize > 0)
    const start = performance.now()
    for (let first = 1; first <= players; first += batchSize) {
      const length = Math.min(batchSize, players - first + 1)
      await Promise.all(Array.from({ length }, (_, i) => play(first + i)))
    }
    const elapsed = performance.now() - start
    assert.equal(db.sql.prepare('SELECT count(*) AS n FROM players').get().n, players)
    durations.sort((a, b) => a - b)
    const percentile = p => +durations[Math.ceil(p * durations.length) - 1].toFixed(2)
    return { players, batchSize, calls: durations.length, elapsedMs: Math.round(elapsed),
      callsPerSecond: Math.round(1000 * durations.length / elapsed),
      p50Ms: percentile(0.5), p95Ms: percentile(0.95), p99Ms: percentile(0.99) }
  } finally {
    db.sql.close()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(await runLoad())
}
