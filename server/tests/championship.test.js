import test from 'node:test'
import assert from 'node:assert/strict'
import { gameMemory } from '../scripts/game-memory.js'
import { rehearse } from '../scripts/championship.js'
import { championship, seasonAt, score } from '../src/tournaments/championship.js'
import { handle } from '../src/api.js'
import { example } from '../src/tournaments/cases.js'
import { template } from '../src/tournaments/quiz.js'
import { organize } from '../admin/service.js'

const date=d=>Date.parse(d+'T00:00:00+03:00')/1000
const start=date('2026-09-01')
function setup(t){
  const db=gameMemory()
  t.after(()=>db.sql.close())
  const admin=(now,action,options={})=>organize(db.sql,now,{action,...options})
  const publish=(now,options={})=>admin(now,'case',{title:'Кейс',task:example,mode:'solo',qualifying:true,maxRP:150,minutes:1,...options})
  const quiz=(now,qualifying=true)=>admin(now,'publish',admin(now,'save',{config:{...template,qualifying}}))
  return {db,admin,publish,quiz}
}

test('two seasons use Moscow boundaries and retain the last result through the break',()=>{
  assert.equal(seasonAt(start-1).title,'Весна 2026')
  assert.equal(seasonAt(start).active,true)
  assert.equal(seasonAt(date('2026-12-01')-1).active,true)
  assert.equal(seasonAt(date('2026-12-01')).active,false)
  assert.equal(seasonAt(date('2027-01-31')).title,'Осень 2026')
  assert.equal(seasonAt(date('2027-02-01')).title,'Весна 2027')
  assert.equal(seasonAt(date('2028-02-29')).ends,date('2028-05-01'))
})

test('normalizes different event lengths and rounds each event separately',()=>{
  assert.equal(score('quiz',4,5),64)
  assert.equal(score('quiz',10,20),25)
  assert.equal(score('case',7,10),586)
  assert.equal(score('case',8,10),716)
  assert.equal(score('case',9,9),1000)
})

test('real season: best four quizzes, skipped answers, two perfect cases and exactly 1800',async()=>{
  const {player,admin}=await rehearse()
  const c=player.championship
  assert.deepEqual(c.table,admin.championship.table)
  assert.deepEqual(c.me.quizzes.map(q=>q.rp),[100,49,49,16,1])
  assert.deepEqual(c.table.map(p=>[p.total,p.qualified]),[[2000,true],[1800,true],[400,false]])
  assert.equal(c.qualified,2)
  assert.equal(c.participants,3)
  assert.equal(c.me.rank,2)
  assert.ok(player.points!==c.me.total)
  assert.doesNotMatch(JSON.stringify(c),/hidden|fallback|questions|choice|ruleset/)
})

test('only one qualifying personal case per Moscow month, no cross-season submissions',t=>{
  const {publish}=setup(t)
  assert.equal(publish(start,{mode:'team'}).error,'SOLO_ONLY')
  assert.ok(publish(start).id)
  assert.equal(publish(start+100).error,'MONTH_FULL')
  assert.ok(publish(start+100,{qualifying:false}).id)
  assert.ok(publish(date('2026-10-01')).id)
  assert.equal(publish(date('2026-12-01')-59).error,'OUT_OF_SEASON')
  assert.ok(publish(date('2026-12-01')-60).id)
  assert.equal(publish(date('2026-12-01')).error,'OUT_OF_SEASON')
})

test('cancelled quiz frees its slot and a new week starts on Monday',t=>{
  const {quiz,admin}=setup(t)
  const first=quiz(start)
  assert.ok(admin(start,'cancel',first).id)
  assert.ok(quiz(start).id)
  assert.ok(quiz(start+200).id)
  assert.equal(quiz(start+400).error,'WEEK_FULL')
  assert.ok(quiz(start+400,false).id)
  assert.ok(quiz(date('2026-09-07')).id)
  assert.equal(quiz(date('2026-12-01')-20).error,'OUT_OF_SEASON')
})

test('normal RP, practice events and preview attempts never count, read is idempotent',async t=>{
  const {db,publish,quiz}=setup(t)
  const call=(path,input={},now=start)=>handle(db,1,now,'/api/'+path,input)
  await call('profile',{universityId:1})
  db.sql.exec('UPDATE players SET points=5000')
  const body={rules:[{field:0,op:'>=',value:100,label:0},{field:1,op:'>=',value:30,label:1}],fallback:2}
  const a=publish(start,{qualifying:false})
  await call('cases/submit',{...body,id:a.id})
  const b=publish(start)
  await call('cases/try',{...body,id:b.id})
  assert.equal((await call('ratings')).championship.me.total,0)
  await call('cases/submit',{...body,id:b.id})
  const {id}=quiz(start,false)
  await call('quiz/answer',{id,pos:0,choice:1},start+10)
  const result=await call('ratings',{},start+110)
  assert.equal(result.championship.me.total,1000)
  assert.equal(result.points,5360)
  assert.deepEqual(await call('ratings',{},start+110),result)
  assert.equal(championship(db.sql,date('2026-12-10'),1).me.total,1000)
  assert.equal(championship(db.sql,date('2027-02-01'),1).me.total,0)
})

test('shared places and a personal result outside the public top 50',async t=>{
  const {db,quiz}=setup(t)
  const {id}=quiz(start)
  for(let player=1;player<=52;player++){
    db.sql.prepare('INSERT INTO players(telegram_id,university_id,farm) VALUES(?,1,?)').run(player,'{}')
    await handle(db,player,start+10,'/api/quiz/answer',{id,pos:0,choice:player===52?0:1})
  }
  const {championship:c}=await handle(db,52,start+110,'/api/ratings',{})
  assert.equal(c.me.rank,52)
  assert.equal(c.table.length,50)
  assert.ok(c.table.every(r=>r.rank===1))
  assert.equal(c.participants,52)
  assert.equal(c.qualified,0)
})
