import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {handle} from '../mac/actions.js'

test('build, offline production, sale, replay and storage limit',async t=>{
  const sql=new DatabaseSync(':memory:')
  t.after(()=>sql.close())
  sql.exec('CREATE TABLE players(id INTEGER PRIMARY KEY, telegram_id INTEGER UNIQUE, university_id INTEGER, farm TEXT, points INTEGER DEFAULT 0)')
  const db={get:(q,p)=>sql.prepare(q).get(p),run:(q,p)=>sql.prepare(q).run(p)}
  const call=(time,path='state',input={})=>handle(db,42,time,'/api/'+path,input)
  await call(0,'profile',{universityId:1})
  const buy={x:13,y:18,kind:'mill',version:0}
  const pair=await Promise.all([call(0,'farm/build',buy),call(0,'farm/build',buy)])
  assert.equal(pair.filter(x=>x.error==='STALE_VERSION').length,1)
  const {farm}=await call(120)
  assert.equal(farm.coins,250)
  assert.deepEqual(farm.inventory,{wheat:10,milk:0,flour:5,cheese:0})
  const sale={product:'flour',period:0,quantity:5,version:1}
  assert.equal((await call(120,'market/sell',sale)).farm.coins,310)
  assert.equal((await call(120,'market/sell',sale)).error,'STALE_VERSION')
  assert.deepEqual(await call(120,'farm/upgrade',{id:5,version:2}),{error:'LEVEL_REQUIRED'})
  sql.exec("UPDATE players SET farm=json_set(farm,'$.xp',1100)")
  assert.equal((await call(120,'farm/upgrade',{id:5,version:2})).farm.landSize,20)
  assert.equal((await call(120,'farm/toggle',{id:16,version:3,enabled:false})).farm.buildings.at(-1).enabled,false)
  assert.equal((await call(10000000)).farm.inventory.wheat,100)
  assert.equal((await call(10000000,'market/sell',{...sale,version:4})).error,'STALE_MARKET')
})
