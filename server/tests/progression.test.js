import test from 'node:test'
import assert from 'node:assert/strict'
import { gameMemory } from '../scripts/game-memory.js'
import { handle } from '../src/api.js'
import { playSeason } from '../scripts/season.js'
import { advance } from '../src/game/farm.js'
import { threshold, earn, levelOf, visit } from '../src/game/progression.js'
import { balance as B } from '../../shared/balance.js'
import { newFarm } from '../src/game/profile.js'
import { readFarm, InvalidFarm } from '../src/game/saves.js'

const DAY=86400
const start=Date.parse('2026-09-01T00:00:00+03:00')/1000
async function game(t) {
  const db=gameMemory()
  t.after(()=>db.sql.close())
  const call=(path='state',data={},time=start)=>handle(db,1,time,'/api/'+path,data)
  const initial=await call('profile',{universityId:1})
  const save=f=>db.sql.prepare('UPDATE players SET farm=? WHERE telegram_id=1').run(JSON.stringify(f))
  return {call,initial,save}
}

test('first gift follows registration, concurrent visits cross midnight in Moscow only once',async t=>{
  const {call,initial}=await game(t)
  assert.equal(initial.farm.progress.pending.coins,50)
  assert.deepEqual(await call('state',{},start+1),{...initial,serverTime:start+1})
  const before=await call('state',{},start+DAY-1)
  assert.equal(before.farm.progress.streak,1)
  const visits=await Promise.all(Array.from({length:10},()=>call('state',{},start+DAY)))
  for(const s of visits){
    assert.equal(s.farm.progress.days,2)
    assert.equal(s.farm.progress.streak,2)
    assert.equal(s.farm.xp,30)
    assert.equal(s.player.points,0)
  }
})

test('a week earns a freeze, skipped dates never grant gifts, a second gap breaks the streak',()=>{
  const f=newFarm(start)
  for(let i=0;i<7;i++)visit(f,start+i*DAY)
  const p=f.progress
  assert.equal(p.freezes,1)
  assert.equal(p.today.gift.chest,'Фермерский')
  assert.equal(p.today.special.coins,204) // level 2 adds 2%, no streak bonus on seasonal gifts
  visit(f,start+8*DAY)
  assert.deepEqual([p.days,p.streak,p.freezes,p.today.used],[8,8,0,1])
  assert.ok(p.today.gift.coins>50)
  visit(f,start+10*DAY)
  assert.deepEqual([p.days,p.streak,p.visits],[9,1,9])
})

test('season progress resets in February, off-season absence preserves streak and inventory',()=>{
  const f=newFarm(start)
  const end=Date.parse('2026-11-30T12:00:00+03:00')/1000
  visit(f,end-DAY)
  visit(f,end)
  const coins=f.progress.pending.coins
  visit(f,Date.parse('2027-02-01T00:00:00+03:00')/1000)
  assert.deepEqual([f.progress.days,f.progress.streak,f.progress.season],[1,3,'Весна 2027'])
  assert.equal(f.progress.pending.coins,coins)
  visit(f,Date.parse('2027-05-01T00:00:00+03:00')/1000)
  assert.equal(f.progress.days,1)
  assert.equal(f.progress.streak,1)
})

test('75th visit and weekly rewards are independent, no leaderboard points for attendance',async t=>{
  const {call,save,initial}=await game(t)
  initial.farm.xp=threshold(15)-1
  save(initial.farm)
  for(let day=2;day<=76;day++){
    const s=await call('state',{},start+(day-1)*DAY)
    assert.equal(s.player.points,0)
    assert.equal(s.farm.progress.days,day)
    assert.ok(s.farm.progress.freezes<=B.maxFreezes)
    if(day===75){
      assert.equal(s.farm.progress.today.special.chest,'Золотой')
      assert.equal(s.farm.progress.today.giftXP,300)
      assert.equal(s.progression.streakBonus,25)
      assert.deepEqual(await call('state',{},s.serverTime),s)
    }
  }
})

test('resource overflow remains available and repeated claims pay once',async t=>{
  const {call}=await game(t)
  await call('state',{},start+DAY)
  const now=start+2*DAY
  const states=await Promise.all([1,2].map(()=>call('farm/collect',{version:0},now)))
  assert.equal(states.filter(s=>s.error==='STALE_VERSION').length,1)
  const s=states.find(s=>s.farm)
  assert.equal(s.farm.coins,550)
  assert.deepEqual(s.farm.progress.pending,{coins:0,wheat:15,milk:10})
  assert.equal((await call('farm/collect',{version:1},now)).error,'STORAGE_FULL')
  await call('market/sell',{version:1,period:s.market.period,product:'wheat',quantity:18},now)
  const partial=await call('farm/collect',{version:2},now)
  assert.deepEqual(partial.farm.progress.pending,{coins:0,wheat:0,milk:7})
  assert.equal(partial.farm.inventory.milk,3)
  assert.equal(partial.player.points,0)
})

test('regular XP capped until next day, major rewards bypass cap and max level is bounded',()=>{
  const f=newFarm(start)
  visit(f,start)
  assert.equal(earn(f,500),350)
  assert.equal(earn(f,20),0)
  assert.equal(earn(f,100,true),100)
  assert.equal(f.progress.today.xp,350)
  visit(f,start+DAY)
  assert.equal(earn(f,500),320)
  assert.equal(threshold(50),20090)
  f.xp=threshold(50)-1
  assert.equal(earn(f,200,true),1)
  assert.equal(levelOf(f.xp),50)
})

test('daily tasks count real output and sales, pay only once and reset with the day',async t=>{
  const {call}=await game(t)
  await call('farm/build',{version:0,kind:'mill',x:13,y:18})
  const now=start+600
  const s=await call('state',{},now)
  assert.equal(s.farm.progress.today.harvest,100)
  assert.equal(s.farm.progress.today.processed,45)
  await call('market/sell',{version:1,period:s.market.period,product:'wheat',quantity:10},now)
  await call('market/sell',{version:2,period:s.market.period,product:'flour',quantity:45},now)
  const claimed=await call('farm/collect',{version:3},now)
  assert.equal(claimed.farm.xp,320)
  assert.equal((await call('farm/collect',{version:4},now)).error,'NOTHING_TO_COLLECT')
  const next=await call('state',{},start+DAY)
  assert.equal(next.farm.progress.today.harvest,0)
  assert.deepEqual(next.farm.progress.today.claimed,[])
})

test('boost applies only to ticks inside its interval, including offline expiry',async t=>{
  const {call,initial,save}=await game(t)
  assert.equal((await call('farm/boost',{version:0})).error,'NO_BOOST')
  initial.farm.progress.boosts=2
  save(initial.farm)
  const active=await call('farm/boost',{version:0},start+60)
  assert.equal(active.farm.inventory.wheat,10)
  const again=await call('farm/boost',{version:1},start+80)
  assert.equal(again.farm.progress.boostUntil,start+60+3600)
  const f=structuredClone(again.farm)
  f.progress.boostUntil=start+180
  advance(f,start+240)
  assert.equal(f.inventory.wheat,60)
  assert.equal(f.progress.boosts,0)
})

test('when player reaches level ten office unlocks, normal upgrades have separate thresholds',async t=>{
  const {call,initial,save}=await game(t)
  const f=initial.farm
  const id=f.buildings.find(b=>b.kind==='office').id
  assert.equal((await call('farm/upgrade',{version:0,id})).error,'LEVEL_REQUIRED')
  f.xp=threshold(10)
  f.coins=5000
  save(f)
  const s=await call('farm/upgrade',{version:0,id})
  assert.equal(s.farm.landSize,62)
  assert.equal((await call('farm/upgrade',{version:1,id})).error,'LEVEL_REQUIRED')
  const field=f.buildings.find(b=>b.kind==='field').id
  await call('farm/upgrade',{version:1,id:field})
  assert.equal((await call('farm/upgrade',{version:2,id:field})).error,'LEVEL_REQUIRED')
})

test('rare RP are atomic, counted once in personal and school scores, never reissued after prestige',async t=>{
  const {call,initial,save}=await game(t)
  const f=initial.farm
  assert.equal((await call('farm/prestige',{version:0})).error,'PRESTIGE_LOCKED')
  let current=f, points=0
  for(const [index,lvl] of [15,30,50].entries()){
    current.xp=threshold(lvl)-20
    current.coins=1000
    save(current)
    const upgrade=()=>call('farm/upgrade',{version:index,id:2})
    const results=await Promise.all([upgrade(),upgrade()])
    const s=results.find(r=>r.farm)
    points+=B.trophies[lvl]
    assert.equal(s.awardedRP,B.trophies[lvl])
    assert.equal(s.player.points,points)
    assert.equal(results.filter(r=>r.error==='STALE_VERSION').length,1)
    current=s.farm
  }
  const scores=await call('ratings')
  assert.equal(scores.points,10)
  assert.equal(scores.schools.find(s=>s.me).points,10)
  const reset=await call('farm/prestige',{version:3})
  assert.equal(reset.player.points,10)
  assert.deepEqual([reset.farm.coins,reset.farm.xp,reset.farm.landSize,reset.farm.version],[500,0,50,4])
  assert.equal(reset.farm.progress.prestige,1)
  assert.deepEqual(reset.farm.progress.trophies,[15,30,50])
  assert.equal(reset.farm.progress.today.xp,60)
  assert.equal(reset.farm.progress.visits,1)
  assert.equal((await call('farm/prestige',{version:3})).error,'STALE_VERSION')
  reset.farm.xp=threshold(50)
  save(reset.farm)
  const again=await call('farm/upgrade',{version:4,id:2})
  assert.equal(again.player.points,10)
  again.farm.progress.prestige=5
  save(again.farm)
  assert.equal((await call('farm/prestige',{version:5})).error,'PRESTIGE_LOCKED')
})

test('fractional prestige boost is independent of refresh frequency',()=>{
  const f=newFarm(start)
  visit(f,start)
  f.progress.prestige=1
  const copy=structuredClone(f)
  advance(f,start+8*60)
  for(let i=1;i<=8;i++)advance(copy,start+i*60)
  assert.deepEqual(copy,f)
  assert.equal(f.inventory.wheat,84)
})

test('old saves keep XP and malformed progress cannot be silently replaced',()=>{
  const f=newFarm(start)
  f.xp=3000
  const old=readFarm(JSON.stringify(f))
  visit(old,start)
  assert.equal(old.xp,3000)
  old.progress.pending.milk=-1
  assert.throws(()=>readFarm(JSON.stringify(old)),InvalidFarm)
})

test('simulated active season reaches prestige in 8–10 weeks and gold on visit 75',async()=>{
  for(const [date,days] of [['2026-09-01',91],['2027-02-01',89]]){
    const summary=await playSeason(date,days)
    assert.ok(summary.maxDay>=56 && summary.maxDay<=70)
    assert.equal(summary.goldDay,75)
    assert.equal(summary.rp,10)
  }
})

test('level coin bonuses are granted on crossing the level and remain collectible exactly once', async t=>{
  const {call,initial,save}=await game(t)
  initial.farm.xp=threshold(20)-10
  save(initial.farm)
  const result=await call('farm/build',{version:0,kind:'mill',x:13,y:18})
  assert.equal(result.farm.progress.pending.coins,1050)
  const claimed=await call('farm/collect',{version:1})
  assert.equal(claimed.farm.coins,1300)
  assert.equal((await call('farm/collect',{version:2})).error,'NOTHING_TO_COLLECT')
})

test('old farm registered before a new season keeps account rewards across visits and prestige',async t=>{
  const {call,initial,save}=await game(t)
  const f=initial.farm
  f.xp=threshold(50)
  f.progress.boosts=2
  f.progress.freezes=1
  f.inventory.wheat=75
  save(f)
  const reward=await call('farm/prestige',{version:0})
  assert.equal(reward.player.points,0)
  assert.equal(reward.farm.inventory.wheat,0)
  assert.equal(reward.farm.progress.boosts,2)
  assert.equal(reward.farm.progress.freezes,1)
  assert.equal(reward.farm.progress.pending.coins,50)
  assert.equal((await call('state',{},start+DAY)).farm.progress.prestige,1)
})

test('registered player progression matches the documented response fragment',async t=>{
  const {initial}=await game(t)
  const {readFileSync}=await import('node:fs')
  const fixture=JSON.parse(readFileSync(new URL('./fixtures/progression.json',import.meta.url)))
  assert.deepEqual({farm:{progress:initial.farm.progress},progression:initial.progression},fixture)
})
