import {championship} from './tournaments/championship.js'
import {progression,trophies,visit} from './game/progression.js'
import {competition} from './tournaments/cases.js'
import {teamBoard} from './tournaments/teams.js'
import {statistics,schoolBoard} from './tournaments/stats.js'
import {readFarm,validateFarm} from './game/saves.js'
import {sizes} from './game/placement.js'
import {quiz} from './tournaments/quiz.js'
import {loadSnapshot,universities} from './game/profile.js'
import {act,advance,prices,upgradeCost} from './game/farm.js'

export const routes=['/api/profile/details','/api/cases/try','/api/cases','/api/cases/submit','/api/team','/api/team/create','/api/team/join','/api/team/rotate','/api/team/leave','/api/ratings','/api/stats','/api/leaderboard','/api/quiz/answer','/api/quiz/result','/api/quiz','/api/state','/api/profile','/api/universities','/api/farm/build','/api/farm/move','/api/farm/upgrade','/api/farm/toggle','/api/market/sell','/api/farm/collect','/api/farm/boost','/api/farm/prestige']
// An empty quiz schedule is a successful JSON null response.
export function responseStatus(result) {
  const error = result?.error
  return error?.startsWith('STALE_') ? 409 : error ? 400 : 200
}

export async function handle(db,id,now,path,input){
  if(path==='/api/profile/details'){
    const player=db.sql.prepare('SELECT id FROM players WHERE telegram_id=? AND university_id IS NOT NULL').get(id)
    if(!player)return {error:'SELECT_UNIVERSITY'}
    const valid=(v,max)=>typeof v==='string' && v.length<=max && !/[\p{Cc}\p{Cf}]/u.test(v)
    if(!valid(input?.name,80)||!valid(input?.studyGroup,32))return {error:'INVALID_DETAILS'}
    const name=input.name.trim(),studyGroup=input.studyGroup.trim()
    db.sql.prepare('INSERT OR REPLACE INTO player_details(player,name,studyGroup) VALUES(?,?,?)').run(player.id,name,studyGroup)
    return {name,studyGroup}
  }
  if(path.startsWith('/api/team')||path.startsWith('/api/cases'))return competition(db.sql,id,now,path,input)
  const current=db.sql ? quiz(db.sql,id,now,path==='/api/ratings'?'/api/leaderboard':path,input) : null
  if(path==='/api/ratings'||path==='/api/stats'){
    const player=db.sql.prepare('SELECT id,points,university_id FROM players WHERE telegram_id=?').get(id)
    if(!player?.university_id)return {error:'SELECT_UNIVERSITY'}
    if(path==='/api/ratings'){
      const {rank}=db.sql.prepare('SELECT count(*)+1 rank FROM players WHERE university_id IS NOT NULL AND points>?').get(player.points)
      return {championship:championship(db.sql,now,player.id),teams:teamBoard(db.sql,player.id),personal:current,schools:schoolBoard(db.sql,universities,player.university_id),rank,points:player.points}
    }
  }
  if(path.startsWith('/api/quiz') || path==='/api/leaderboard') return current
  const choice=path==='/api/profile' ? (input?.universityId??null) : undefined
  const snapshot=await loadSnapshot(db,{initData:{user:{id}}},now,choice)
  if(snapshot.error) return snapshot
  const {state}=snapshot
  if(db.sql)db.sql.prepare('INSERT OR REPLACE INTO activity VALUES(?,?)').run(state.player.id,now)
  const error=settleFarm(db,id,now,path,input,state,snapshot.raw)
  if(error) return {error}
  if(path==='/api/stats')state.details=db.sql.prepare('SELECT name,studyGroup FROM player_details WHERE player=?').get(state.player.id)??{name:'',studyGroup:''}
  const f=state.farm
  return {...state,progression:f.progress ? progression(f) : undefined,stats:path==='/api/stats'?statistics(db.sql,state.player.id):undefined,quiz:current,universities,sizes,buildPrices:prices,upgradePrices:Object.fromEntries(f.buildings.map(b=>[b.id,upgradeCost(b)]))}
}

function settleFarm(db,id,now,path,input,state,before){
  const action=!['/api/state','/api/profile','/api/stats'].includes(path)
  if(action&&!state.player.universityId) return 'SELECT_UNIVERSITY'
  for(let attempt=0;attempt<2;attempt++){
    const f=state.farm
    if(state.player.universityId) visit(f,now)
    advance(f,now)
    let rp=0
    if(action){
      const claimed=f.progress.today.claimed.length
      const error=act(f,path,input??{},state.market,now)
      if(error) return error
      if(path==='/api/farm/upgrade'||(path==='/api/farm/build'&&sizes[input.kind]>1)||
          f.progress.today.claimed.length>claimed) rp=trophies(f)
    }
    const after=JSON.stringify(f)
    if(after===before) return
    validateFarm(f)
    const result=db.run('UPDATE players SET farm=:after, points=points+:rp WHERE telegram_id=:id AND farm=:before',
      {':id':id,':before':before,':after':after,':rp':rp})
    if(result.changes===1){
      if(rp){
        const {points,rank}=db.get('SELECT p.points,(SELECT count(*)+1 FROM players WHERE points>p.points) rank FROM players p WHERE p.telegram_id=:id',{':id':id})
        Object.assign(state.player,{points,rank})
        state.awardedRP=rp
      }
      return
    }
    if(attempt===1) return 'STALE_VERSION'

    // A concurrent tick can change the stored JSON without changing the version.
    // Retry from the exact stored text and let act validate the original version.
    const row=db.get('SELECT farm FROM players WHERE telegram_id=:id',{':id':id})
    if(!row) return 'STALE_VERSION'
    before=row.farm
    state.farm=readFarm(before)
  }
}
