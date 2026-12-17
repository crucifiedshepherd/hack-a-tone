import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { handle } from '../mac/actions.js'
import { newFarm } from '../tgcloud/lib/profile.js'
import { InvalidFarm, readFarm } from '../tgcloud/lib/save.js'
import { audit, makeBackup } from '../dev/farm-backup.js'
import { gameMemory } from '../dev/game-memory.js'

test('old saves keep progress and object IDs when retired decor is removed', () => {
  const farm = newFarm(0)
  const saved = structuredClone(farm)
  saved.buildings.push({...saved.buildings.find(b => b.kind === 'tree'), id:13, kind:'fence', x:13, y:22})
  assert.deepEqual(readFarm(JSON.stringify(saved)), farm)
})

function setup(t) {
  const db = gameMemory()
  t.after(() => db.sql.close())
  const insert = (raw, school = 2) => db.sql.prepare(
    'INSERT INTO players (telegram_id, farm, university_id, points) VALUES (1, ?, ?, 37)'
  ).run(raw, school)
  const stored = () => db.sql.prepare('SELECT * FROM players WHERE telegram_id=1').get()
  return { db, insert, stored }
}

function temporary(t) {
  const dir = mkdtempSync(join(tmpdir(), 'farm-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

function open(t, file) {
  const sql = new DatabaseSync(file)
  t.after(() => { if (sql.isOpen) sql.close() })
  return { sql, get: (q, p) => sql.prepare(q).get(p), run: (q, p) => sql.prepare(q).run(p) }
}

test('bad JSON cannot register a university or overwrite a farm, other players still work', async t => {
  const { db, insert, stored } = setup(t)
  insert('{"coins":', null)
  const before = stored()
  await assert.rejects(handle(db, 1, 120, '/api/profile', { universityId: 2 }), InvalidFarm)
  assert.deepEqual(stored(), before)
  assert.equal((await handle(db, 2, 120, '/api/state', {})).farm.coins, 500)
})

test('corrupt counters, inventory, unknown formats and impossible layouts are never persisted', async t => {
  const { db, insert, stored } = setup(t)
  insert('{}')
  for (const change of [
    f => { f.cycleSeconds = 0 }, f => { f.coins = -1 }, f => { f.version = 0.5 },
    f => { f.xp = '20' }, f => { f.lastCycleAt = null }, f => { f.inventory.milk = 101 },
    f => { delete f.inventory.flour }, f => { f.inventory.wheat = -1 },
    f => { f.capacity = 500 }, f => { f.landSize = 32 }, f => { f.nextId = 2 },
    f => { f.buildings[0].level = 6 }, f => { f.buildings[0].kind = 'other' },
    f => { f.buildings[0].width = 1 }, f => { f.buildings[0].x = 0 },
    f => { f.buildings[0].id = f.buildings[1].id },
    f => { Object.assign(f.buildings[0], { x: 18, y: 18 }) },
    f => { f.buildings.splice(1, 1) }, f => { f.mapVersion = 2; f.openSlots = [] }
  ]) {
    const farm = newFarm(0)
    change(farm)
    const raw = JSON.stringify(farm)
    db.sql.prepare('UPDATE players SET farm=?').run(raw)
    await assert.rejects(handle(db, 1, 120, '/api/state', {}), InvalidFarm, String(change))
    assert.equal(stored().farm, raw)
  }
})

test('a sale that would exceed safe integer precision leaves the original stock intact', async t => {
  const { db, insert, stored } = setup(t)
  const farm = newFarm(0)
  farm.coins = Number.MAX_SAFE_INTEGER
  farm.inventory.wheat = 1
  insert(JSON.stringify(farm))
  const before = stored()
  await assert.rejects(handle(db, 1, 0, '/api/market/sell',
    { version: 0, product: 'wheat', period: 0, quantity: 1 }), InvalidFarm)
  assert.deepEqual(stored(), before)
})

test('a corrupt concurrent write is detected on the conditional retry', async t => {
  const { db, insert, stored } = setup(t)
  insert(JSON.stringify(newFarm(0)))
  const run = db.run
  db.run = (q, p) => {
    db.sql.exec("UPDATE players SET farm='{}'")
    return run(q, p)
  }
  await assert.rejects(handle(db, 1, 60, '/api/state', {}), InvalidFarm)
  assert.equal(stored().farm, '{}')
})

test('legacy migration on a SQLite copy preserves progress and assigns decoration only once', async t => {
  const dir = temporary(t)
  const { db, insert, stored } = setup(t)
  const legacy = {
    openSlots: [1, 3, 4, 5, 7, 0], coins: 785, xp: 120, version: 9, capacity: 200,
    lastCycleAt: 60, cycleSeconds: 60, inventory: { wheat: 12, milk: 5, flour: 7, cheese: 2 },
    buildings: [[1, 'field'], [4, 'office'], [5, 'warehouse'], [3, 'mill']]
      .map(([slot, kind]) => ({ slot, kind, level: 2, enabled: kind !== 'mill' }))
  }
  const raw = JSON.stringify(legacy, null, 2)
  insert(raw)
  const path = join(dir, 'original.sqlite')
  db.sql.prepare('VACUUM INTO ?').run(path)
  const { file, invalid } = await makeBackup(path, dir)
  assert.equal(invalid, 0)
  const copy = open(t, file)
  const result = await handle(copy, 1, 60, '/api/state', {})
  assert.equal(Object.hasOwn(result, 'raw'), false)
  const { farm, player } = result
  assert.deepEqual([player.points, player.universityId], [37, 2])
  assert.deepEqual([farm.coins, farm.xp, farm.version, farm.capacity, farm.landSize], [785,120,9,200,62])
  assert.deepEqual(farm.inventory, legacy.inventory)
  assert.equal(farm.buildings.length, 7)
  assert.equal(farm.buildings.find(b => b.kind === 'mill').enabled, false)
  assert.equal(copy.sql.prepare('SELECT farm FROM players').get().farm, JSON.stringify(farm))
  copy.sql.close()
  const reopened = open(t, file)
  assert.deepEqual((await handle(reopened, 1, 119, '/api/state', {})).farm, farm)
  assert.equal((await handle(reopened, 1, 120, '/api/state', {})).farm.inventory.wheat, 30)
  assert.equal(open(t, path).sql.prepare('SELECT farm FROM players').get().farm, raw)
  assert.equal(stored().farm, raw)
})

test('backup of a live WAL database restores one sale and rejects replay after reopen', async t => {
  const dir = temporary(t)
  const { db } = setup(t)
  const path = join(dir, 'live.sqlite')
  db.sql.prepare('VACUUM INTO ?').run(path)
  const live = open(t, path)
  live.sql.exec('PRAGMA journal_mode=WAL')
  await handle(live, 1, 0, '/api/profile', { universityId: 1 })
  const sale = { version: 0, product: 'wheat', quantity: 8, period: 0 }
  const sold = await handle(live, 1, 65, '/api/market/sell', sale)
  const first = await makeBackup(path, dir)
  assert.equal(first.invalid, 0)
  assert.equal(first.players, 1)
  live.sql.exec("UPDATE players SET farm='{'")
  const second = await makeBackup(path, dir)
  assert.notEqual(first.file, second.file)
  assert.deepEqual(audit(second.file), { players: 1, invalid: 1, issues: { json: 1 } })
  const restored = open(t, first.file)
  assert.deepEqual((await handle(restored, 1, 119, '/api/state', {})).farm, sold.farm)
  assert.deepEqual(await handle(restored, 1, 120, '/api/market/sell', sale), { error: 'STALE_VERSION' })
  const { farm } = await handle(restored, 1, 120, '/api/state', {})
  assert.deepEqual([farm.coins, farm.inventory.wheat, farm.lastCycleAt], [540, 12, 120])
})

test('existing plots grow without moving buildings, negative coordinates round-trip',()=>{
  for(const [i,size] of [50,62,74,86,100].entries()){
    const farm=newFarm(0)
    farm.landSize=16+4*i
    farm.buildings.find(b=>b.kind==='office').level=i+1
    const upgraded=readFarm(JSON.stringify(farm))
    assert.equal(upgraded.landSize,size)
    assert.deepEqual(upgraded.buildings,farm.buildings)
    const field=upgraded.buildings.find(b=>b.kind==='field')
    field.x=12-(size-50)/2
    field.y=29-50-(size-50)/2
    assert.deepEqual(readFarm(JSON.stringify(upgraded)),upgraded)
    field.x--
    assert.throws(()=>readFarm(JSON.stringify(upgraded)),InvalidFarm)
  }
})
