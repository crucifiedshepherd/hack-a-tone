// Fixed Moscow morning sessions. No real accounts or real clock.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { gameMemory } from './game-memory.js'
import { handle } from '../mac/actions.js'

export async function playSeason(first, days, every = 1) {
  const db = gameMemory()
  const origin = Date.parse(first + 'T09:00:00+03:00') / 1000
  let state, now = origin, maxDay = null, goldDay = null
  const levels = {}
  async function play(path, data = {}) {
    state = await handle(db, 1, now, '/api/'+path, {version:state?.farm.version, ...data})
    assert.equal(state.error, undefined, path)
  }
  async function sellAll() {
    for(const [product,quantity] of Object.entries(state.farm.inventory)) {
      if(quantity) await play('market/sell',{product,quantity,period:state.market.period})
    }
  }
  try {
    await play('profile',{universityId:1})
    await play('farm/build',{kind:'mill',x:13,y:18})
    for(let i=0;i<days;i+=every){
      now=origin+i*86400
      await play('state')
      await sellAll()
      now+=600
      await play('state')
      await sellAll()
      const {pending,today}=state.farm.progress
      if(Object.values(pending).some(Boolean) ||
         state.progression.tasks.some(t=>today[t.key]>=t.target)) await play('farm/collect')
      const g=state.progression
      levels[g.level]??=i+1
      if(g.level===g.maxLevel)maxDay??=i+1
      if(today.special?.chest==='Золотой')goldDay=i+1
      assert.ok(state.farm.progress.today.xp<=g.dailyLimit)
    }
    return {first,days,every,visits:state.farm.progress.days,level:state.progression.level,
      maxDay,goldDay,rp:state.player.points,levels}
  }finally{db.sql.close()}
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  for(const [start,days] of [['2026-09-01',91],['2027-02-01',89]]){
    for(const interval of [1,2]){
      const {levels,...summary}=await playSeason(start,days,interval)
      console.log(JSON.stringify(summary))
    }
  }
}
