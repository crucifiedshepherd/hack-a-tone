import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { loadState } from '../tgcloud/lib/profile.js'

const fixture = JSON.parse(readFileSync(new URL('../../docs/stage0/state.json', import.meta.url)))
const ctx = id => ({ initData: { user: { id } } })
function setup(t) {
  const sql = new DatabaseSync(':memory:')
  t.after(() => sql.close())
  sql.exec('CREATE TABLE players(id INTEGER PRIMARY KEY AUTOINCREMENT, telegram_id INTEGER UNIQUE NOT NULL, university_id INTEGER, farm TEXT NOT NULL, points INTEGER NOT NULL DEFAULT 0)')
  return {
    get: (query, params) => sql.prepare(query).get(params),
    run: (query, params) => sql.prepare(query).run(params)
  }
}

test('registration, concurrent retries and saved farm', async t => {
  const db = setup(t)
  const user = ctx(4500000001)
  const [a,b] = await Promise.all([1,2].map(() => loadState(db,user,fixture.serverTime)))
  assert.deepEqual(a,b)
  assert.deepEqual(a.farm,fixture.farm)
  assert.equal(a.player.universityId,null)
  db.run('UPDATE players SET farm=:farm, points=5', { ':farm': JSON.stringify({...a.farm,coins:42}) })
  const saved = await loadState(db,user,fixture.serverTime+60)
  assert.equal(saved.farm.coins,42)
  assert.equal(saved.farm.lastCycleAt,fixture.serverTime)
  const other = await loadState(db,ctx(2),100)
  assert.equal(other.player.rank,2)
  assert.equal(other.farm.coins,500)
  assert.equal(JSON.stringify(a).includes('4500000001'),false)
})

test('verified identity and university validation', async t => {
  const db = setup(t)
  assert.equal((await loadState(db,{},1)).error,'UNAUTHORIZED')
  for (const id of [null, 0, '1', 5]) {
    assert.equal((await loadState(db,ctx(1),1,id)).error,'UNKNOWN_UNIVERSITY')
  }
})

test('first university wins and same choice is idempotent', async t => {
  const db = setup(t)
  const results = await Promise.all([2,4].map(id=>loadState(db,ctx(1),1,id)))
  const winner = results.find(r=>r.player)
  assert.equal(results.filter(r=>r.error==='UNIVERSITY_ALREADY_SET').length,1)
  assert.deepEqual(await loadState(db,ctx(1),1,winner.player.universityId),winner)
})
