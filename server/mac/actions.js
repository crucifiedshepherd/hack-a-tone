import {competition} from './cases.js'
import {teamBoard} from './teams.js'
import {statistics,schoolBoard} from './stats.js'
import {migrate,sizes} from '../tgcloud/lib/map.js'
import {quiz} from './quiz.js'
import {loadState,universities} from '../tgcloud/lib/profile.js'
import {act,advance,prices,upgradeCost} from './farm.js'

export const routes=['/api/cases/try','/api/cases','/api/cases/submit','/api/team','/api/team/create','/api/team/join','/api/team/rotate','/api/team/leave','/api/ratings','/api/stats','/api/leaderboard','/api/quiz/answer','/api/quiz/result','/api/quiz','/api/state','/api/profile','/api/universities','/api/farm/build','/api/farm/move','/api/farm/upgrade','/api/farm/toggle','/api/market/sell']
// An empty quiz schedule is a successful JSON null response.
export function responseStatus(result) {
  const error = result?.error
  return error?.startsWith('STALE_') ? 409 : error ? 400 : 200
}

export async function handle(db,id,now,path,input){
  if(path.startsWith('/api/team')||path.startsWith('/api/cases'))return competition(db.sql,id,now,path,input)
  const current=db.sql ? quiz(db.sql,id,now,path==='/api/ratings'?'/api/leaderboard':path,input) : null
  if(path==='/api/ratings'||path==='/api/stats'){
    const player=db.sql.prepare('SELECT id,points,university_id FROM players WHERE telegram_id=?').get(id)
    if(!player?.university_id)return {error:'SELECT_UNIVERSITY'}
    if(path==='/api/ratings'){
      const {rank}=db.sql.prepare('SELECT count(*)+1 rank FROM players WHERE university_id IS NOT NULL AND points>?').get(player.points)
      return {teams:teamBoard(db.sql,player.id),personal:current,schools:schoolBoard(db.sql,universities,player.university_id),rank,points:player.points}
    }
  }
  if(path.startsWith('/api/quiz') || path==='/api/leaderboard') return current
  const choice=path==='/api/profile' ? (input?.universityId??null) : undefined
  const state=await loadState(db,{initData:{user:{id}}},now,choice)
  if(state.error) return state
  if(db.sql)db.sql.prepare('INSERT OR REPLACE INTO activity VALUES(?,?)').run(state.player.id,now)
  const f=state.farm
  const before=JSON.stringify(f)
  migrate(f)
  advance(f,now)
  if(!['/api/state','/api/profile','/api/stats'].includes(path)){
    if(!state.player.universityId) return {error:'SELECT_UNIVERSITY'}
    const error=act(f,path,input??{},state.market)
    if(error) return {error}
  }
  const after=JSON.stringify(f)
  if(after!==before){
    const result=db.run('UPDATE players SET farm=:after WHERE telegram_id=:id AND farm=:before',
      {':id':id,':before':before,':after':after})
    if(result.changes!==1) return {error:'STALE_VERSION'}
  }
  return {...state,stats:path==='/api/stats'?statistics(db.sql,state.player.id):undefined,quiz:current,universities,sizes,buildPrices:prices,upgradePrices:Object.fromEntries(f.buildings.map(b=>[b.id,upgradeCost(b)]))}
}
