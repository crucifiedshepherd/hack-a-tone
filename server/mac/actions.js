import {loadState,universities} from '../tgcloud/lib/profile.js'
import {act,advance,prices,upgradeCost} from './farm.js'

export const routes=['/api/state','/api/profile','/api/universities','/api/farm/build','/api/farm/upgrade','/api/farm/toggle','/api/market/sell']
export async function handle(db,id,now,path,input){
  const choice=path==='/api/profile' ? (input?.universityId??null) : undefined
  const state=await loadState(db,{initData:{user:{id}}},now,choice)
  if(state.error) return state
  const f=state.farm
  const before=JSON.stringify(f)
  advance(f,now)
  if(path!=='/api/state' && path!=='/api/profile'){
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
  return {...state,universities,buildPrices:prices,upgradePrices:Object.fromEntries(f.buildings.map(b=>[b.slot,upgradeCost(b)]))}
}
