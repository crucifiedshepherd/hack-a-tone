import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {prepareQuiz} from '../src/tournaments/quiz.js'
import {handle} from '../src/api.js'
import {organize} from '../admin/service.js'

function setup(t){
 const sql=new DatabaseSync(':memory:')
 t.after(()=>sql.close())
 sql.exec('CREATE TABLE players(id INTEGER PRIMARY KEY, telegram_id INTEGER UNIQUE,university_id INTEGER,points INTEGER DEFAULT 0,farm TEXT)')
 prepareQuiz(sql)
 const db={sql,get:(q,p)=>sql.prepare(q).get(p),run:(q,p)=>sql.prepare(q).run(p)}
 const call=(user,path,input={},time=0)=>handle(db,user,time,'/api/'+path,input)
 return {sql,call}
}
test('universities sum all students, share ties, exclude catch-all and keep own rank outside top 50',async t=>{
 const {sql,call}=setup(t)
 const add=sql.prepare('INSERT INTO players(telegram_id,university_id,points) VALUES(?,?,?)')
 for(const [id,school,rp] of [[11,1,25],[22,1,35],[33,2,60],[44,3,10],[55,4,500]])add.run(id,school,rp)
 const board=await call(11,'ratings')
 assert.deepEqual(board.schools.map(x=>[x.id,x.rank,x.points,x.students,x.me]),[[1,1,60,2,true],[2,1,60,1,false],[3,3,10,1,false]])
 assert.equal(board.personal[0].points,500)
 for(let i=100;i<160;i++)add.run(i,4,100)
 const outside=await call(44,'ratings')
 assert.equal(outside.rank,65)
 assert.equal(outside.personal.length,50)
 assert.equal((await call(1000,'stats')).error,'SELECT_UNIVERSITY')
})
test('stats isolate players, untagged questions, skips and live rounds',async t=>{
 const {sql,call}=setup(t)
 for(const id of [11,22])await call(id,'profile',{universityId:1})
 const admin=(action,data={})=>organize(sql,0,{action,...data})
 const config=admin('overview').template
 config.questions[0][3]=config.questions[1][3]='Алгоритмы'
 config.questions[2]=config.questions[2].slice(0,3)
 const {id}=admin('publish',admin('save',{config}))
 for(const [pos,choice] of [[0,1],[1,3],[2,2]])await call(11,'quiz/answer',{id,pos,choice},10+pos*20)
 const before=await call(11,'stats',{},60)
 assert.equal(before.stats.accuracy,null)
 assert.equal(before.stats.history.length,0)
 const result=await call(11,'stats',{player:22},110)
 assert.deepEqual(result.stats.skills,[{topic:'Алгоритмы',answered:2,correct:1,score:50}])
 assert.equal(result.stats.accuracy,67)
 assert.equal(result.stats.completed,0)
 assert.equal(result.stats.history[0].points,70)
 assert.equal(result.player.points,70)
 assert.equal((await call(22,'stats',{player:11},111)).stats.played,0)
 assert.equal((await call(22,'ratings',{},112)).schools[0].points,70)
 assert.equal(JSON.stringify(result).includes('questions'),false)
})

test('private details are scoped to the current player and can be cleared',async t=>{
 const {call}=setup(t)
 for(const id of [11,22])await call(id,'profile',{universityId:1})
 const fields={name:'Анна Иванова',studyGroup:'ПИ-25'}
 await call(11,'profile/details',{...fields,id:22})
 assert.deepEqual({...((await call(11,'stats')).details)},fields)
 assert.equal((await call(22,'stats')).details.name,'')
 assert.equal((await call(11,'profile/details',{...fields,name:'я'.repeat(81)})).error,'INVALID_DETAILS')
 assert.ok(!JSON.stringify(await call(22,'ratings')).includes(fields.name))
 await call(11,'profile/details',{name:'',studyGroup:''})
 assert.equal((await call(11,'stats')).details.studyGroup,'')
})
