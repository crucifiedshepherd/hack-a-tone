// Rehearse a season with the real organizer and game handlers, even in December.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { gameMemory } from './game-memory.js'
import { organize } from '../admin/service.js'
import { handle } from '../src/api.js'
import { template } from '../src/tournaments/quiz.js'
import { example } from '../src/tournaments/cases.js'

export async function rehearse() {
  const db=gameMemory()
  const start=Date.parse('2026-09-01T10:00:00+03:00')/1000
  let now=start
  function admin(action,options={}){
    const result=organize(db.sql,now,{action,...options})
    assert.equal(result.error,undefined)
    return result
  }
  async function call(id,path,data={}){
    const r=await handle(db,id,now,'/api/'+path,data)
    assert.equal(r.error,undefined)
    return r
  }
  try{
    for(const id of [1,2,3])await call(id,'profile',{universityId:id})
    const config={...template,qualifying:true,questions:[...template.questions,...template.questions]}
    // First quiz drops out. The last four contribute 100 + 49 + 49 + 16.
    for(const [i,hits] of [1,10,7,7,4].entries()){
      now=start+i*7*86400
      const {id}=admin('publish',admin('save',{config}))
      now+=10
      for(const [pos,q] of config.questions.entries()){
        if(pos<hits)await call(1,'quiz/answer',{id,pos,choice:q[2]})
        await call(3,'quiz/answer',{id,pos,choice:q[2]})
        now+=config.seconds
      }
      admin('overview')
    }
    const rules=[{field:0,op:'>=',value:100,label:0},{field:1,op:'>=',value:30,label:1}]
    const task={...example,hidden:[...example.hidden,[6,2,2]]}
    for(const month of ['09','10']){
      now=Date.parse('2026-'+month+'-30T10:00:00+03:00')/1000
      const {id}=admin('case',{title:'Поддержка · '+month,mode:'solo',qualifying:true,task,minutes:60,maxRP:150})
      await call(1,'cases/submit',{id,rules:month==='09'?rules:rules.slice(0,1),fallback:2})
      await call(2,'cases/submit',{id,rules,fallback:2})
    }
    return {player:await call(1,'ratings'),admin:admin('overview')}
  } finally {db.sql.close()}
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const {player}=await rehearse()
  console.table(player.championship.table)
}
