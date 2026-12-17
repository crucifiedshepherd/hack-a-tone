import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {prepareQuiz} from '../src/tournaments/quiz.js'
import {handle} from '../src/api.js'
import {organize} from '../admin/service.js'
import {limit} from '../src/tournaments/teams.js'

function setup(t){
 const sql=new DatabaseSync(':memory:')
 t.after(()=>sql.close())
 sql.exec('CREATE TABLE players(id INTEGER PRIMARY KEY, telegram_id INTEGER UNIQUE,university_id INTEGER,points INTEGER DEFAULT 0,farm TEXT)')
 prepareQuiz(sql)
 for(let i=1;i<=10;i++)sql.prepare('INSERT INTO players(id,telegram_id,university_id) VALUES(?,?,1)').run(i,i*10)
 const db={sql,get:(q,p)=>sql.prepare(q).get(p),run:(q,p)=>sql.prepare(q).run(p)}
 const call=(i,path='team',input={},now=0)=>handle(db,i*10,now,'/api/'+path,input)
 return {call,sql}
}
test('invitations, capacity, captain change and revocation',async t=>{
 const {call}=setup(t)
 const create=(i,name)=>call(i,'team/create',{name})
 assert.equal((await create(1,'<script>')).error,'INVALID_NAME')
 const {team}=await create(1,'Колос')
 assert.equal((await create(2,'КОЛОС')).error,'NAME_TAKEN')
 assert.equal((await call(2,'team',{code:team.link})).preview.name,'Колос')
 const join=(i,code)=>call(i,'team/join',{code})
 assert.equal((await join(2,team.link)).team.link,undefined)
 assert.equal((await join(2,team.link)).team.size,2)
 assert.equal((await call(2,'team/rotate')).error,'CAPTAIN_ONLY')
 const fresh=(await call(1,'team/rotate')).team.link
 assert.equal((await join(3,team.link)).error,'BAD_INVITE')
 for(let i=3;i<=limit;i++)assert.equal((await join(i,fresh)).team.size,i)
 assert.equal((await join(6,fresh)).error,'TEAM_FULL')
 await call(1,'team/leave',{id:team.id})
 assert.equal((await call(2)).team.isCaptain,true)
 assert.equal((await join(1,fresh)).error,'BAD_INVITE')
})
test('cases run public and private tests, award solo or team once, quiz stays solo',async t=>{
 const {call,sql}=setup(t)
 const admin=(action,data={})=>organize(sql,0,{action,...data})
 const task=admin('overview').example
 const publish=mode=>admin('case',{mode,task,title:'Поддержка',minutes:1,maxRP:150})
 const {id}=publish('team')
 const {team}=await call(1,'team/create',{name:'Заря'})
 const body={id,rules:[{field:0,op:'>=',value:100,label:0},{field:1,op:'>=',value:30,label:1}],fallback:2}
 const submit=(user,change={},time=0)=>call(user,'cases/submit',{...body,...change},time)
 assert.equal((await submit(1)).error,'TEAM_REQUIRED')
 await call(2,'team/join',{code:team.link})
 assert.equal((await submit(2)).error,'CAPTAIN_ONLY')
 const testResult=await call(1,'cases/try',body)
 assert.equal(testResult.tests.length,3)
 assert(!JSON.stringify(await call(1,'cases')).includes('hidden'))
 assert.equal((await submit(1,{rules:[]})).error,'BAD_RULES')
 assert.equal((await submit(1)).events[0].plan.points,150)
 assert.equal((await submit(1)).error,'ALREADY_SUBMITTED')
 assert.equal((await call(2,'team/leave',{id:team.id})).error,'ROSTER_LOCKED')
 assert.equal((await call(3,'team/join',{code:team.link})).error,'ROSTER_LOCKED')
 const board=await call(2,'ratings')
 assert.equal(board.teams[0].points,150)
 assert.equal(board.schools[0].points,0)
 const solo=publish('solo')
 assert.equal((await submit(1,solo)).events[0].plan.points,150)
 assert.equal((await submit(1,solo)).error,'ALREADY_SUBMITTED')
 assert.equal((await submit(2,solo,60)).error,'CASE_CLOSED')
 assert.equal((await call(2,'ratings')).schools[0].points,150)
 assert.equal((await call(2,'ratings')).teams[0].points,150)
 assert.equal((await call(2,'team/leave',{id:team.id},60)).team,null)
 const draft=admin('save',{config:admin('overview').template})
 const r=admin('publish',draft)
 await call(1,'quiz/answer',{...r,pos:0,choice:1},10)
 assert.equal((await call(1,'ratings',{},110)).points,210)
 assert.equal((await call(1,'ratings',{},110)).teams[0].points,150)
})
