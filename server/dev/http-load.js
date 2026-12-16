// Fixed local target only. The server and the load generator have separate event loops.
import assert from 'node:assert/strict'
import { generateKeyPairSync, sign } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'
import { Worker, parentPort, workerData, isMainThread } from 'node:worker_threads'
import { gameServer } from '../mac/game-http.js'
import { readFarm } from '../tgcloud/lib/save.js'

const botId = '123'
const startTime = 9000
function signedUser(id, key) {
  const user = JSON.stringify({ id })
  const data = botId + ':WebAppData\nauth_date=' + startTime + '\nuser=' + user
  const signature = sign(null, Buffer.from(data), key).toString('base64url')
  return new URLSearchParams({ user, auth_date: startTime, signature }).toString()
}

function checkFarm(f) {
  assert.deepEqual([f.coins, f.xp, f.version, f.lastCycleAt], [160, 40, 3, startTime + 120])
  assert.deepEqual(f.inventory, { wheat: 26, milk: 0, flour: 0, cheese: 0 })
  assert.equal(f.buildings.filter(b => b.kind === 'mill').length, 1)
  assert.equal(f.buildings.find(b => b.kind === 'field').level, 2)
}

function checkDatabase(file, players) {
  const sql = new DatabaseSync(file, { readOnly: true })
  try {
    assert.equal(sql.prepare('PRAGMA integrity_check').get().integrity_check, 'ok')
    let count = 0
    for (const row of sql.prepare('SELECT * FROM players ORDER BY telegram_id').iterate()) {
      assert.equal(row.telegram_id, ++count)
      assert.equal(row.university_id, 1 + count % 3)
      assert.equal(row.points, 0)
      checkFarm(readFarm(row.farm))
    }
    assert.equal(count, players)
  } finally {
    sql.close()
  }
}

export async function httpLoad(players = 1000, batchSize = 25) {
  assert.ok(Number.isSafeInteger(players) && players > 0)
  assert.ok(Number.isSafeInteger(batchSize) && batchSize > 0 && batchSize <= 100)
  const { privateKey, publicKey } = generateKeyPairSync('ed25519')
  const users = Array.from({ length: players }, (_, i) => signedUser(i + 1, privateKey))
  const dir = mkdtempSync(join(tmpdir(), 'farm-http-'))
  const file = join(dir, 'game.sqlite')
  const worker = new Worker(new URL(import.meta.url), { workerData: { file, publicKey } })
  try {
    const [port] = await once(worker, 'message')
    const base = 'http://127.0.0.1:' + port + '/api/'
    // Check access control before timing the authenticated workload.
    const anonymous = await fetch(base + 'state', { method: 'POST', signal: AbortSignal.timeout(5000) })
    assert.equal(anonymous.status, 401)
    assert.deepEqual(await anonymous.json(), { error: 'UNAUTHORIZED' })
    const ms = [], statuses = {}
    async function post(id, path, input = {}) {
      const start = performance.now()
      const response = await fetch(base + path, { method: 'POST', body: JSON.stringify(input),
        headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': users[id - 1] },
        signal: AbortSignal.timeout(15000) })
      const data = await response.json()
      ms.push(performance.now() - start)
      statuses[response.status] = (statuses[response.status] ?? 0) + 1
      assert.equal(response.status, data?.error === 'STALE_VERSION' ? 409 : 200, path)
      return data
    }
    async function phase(play) {
      for (let first = 1; first <= players; first += batchSize) {
        const size = Math.min(batchSize, players - first + 1)
        await Promise.all(Array.from({ length: size }, (_, i) => play(first + i)))
      }
    }

    const start = performance.now()
    await phase(async id => {
      const fresh = await post(id, 'profile', { universityId: 1 + id % 3 })
      assert.equal(fresh.farm.coins, 500)
      const built = await post(id, 'farm/build', { kind: 'mill', version: 0, x: 13, y: 18 })
      const field = built.farm.buildings.find(b => b.kind === 'field')
      const upgraded = await post(id, 'farm/upgrade', { id: field.id, version: 1 })
      assert.deepEqual([upgraded.farm.coins, upgraded.farm.xp], [100, 40])
    })
    worker.postMessage('advance')
    await once(worker, 'message')
    await phase(async id => {
      const state = await post(id, 'state')
      assert.equal(state.farm.inventory.flour, 5)
      const sell = () => post(id, 'market/sell', { version: 2, period: state.market.period,
        product: 'flour', quantity: 5 })
      const pair = await Promise.all([sell(), sell()])
      assert.equal(pair.filter(r => r.error === 'STALE_VERSION').length, 1)
      checkFarm(pair.find(r => !r.error).farm)
      checkFarm((await post(id, 'state')).farm)
    })
    const elapsed = performance.now() - start
    worker.postMessage('close')
    assert.equal((await once(worker, 'exit'))[0], 0)
    checkDatabase(file, players)
    assert.deepEqual(statuses, { 200: 6 * players, 409: players })
    ms.sort((a, b) => a - b)
    const percentile = p => +ms[Math.ceil(p * ms.length) - 1].toFixed(2)
    return { players, batchSize, requests: ms.length, statuses, elapsedMs: Math.round(elapsed),
      requestsPerSecond: Math.round(ms.length * 1000 / elapsed),
      p50Ms: percentile(.5), p95Ms: percentile(.95), p99Ms: percentile(.99) }
  } finally {
    await worker.terminate()
    rmSync(dir, { recursive: true, force: true })
  }
}

if (!isMainThread && workerData?.publicKey) {
  let now = startTime
  const server = gameServer({ ...workerData, botId, clock: () => now })
  server.listen(0, '127.0.0.1', () => parentPort.postMessage(server.address().port))
  parentPort.on('message', message => {
    if (message === 'advance') {
      now += 120
      parentPort.postMessage(now)
    } else if (message === 'close') {
      server.close(() => parentPort.close())
    }
  })
} else if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(await httpLoad(...process.argv.slice(2).map(Number)))
}
