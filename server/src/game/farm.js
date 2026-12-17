import {clearsDecor,landSizes} from '../../../shared/terrain.js'
import { balance } from '../../../shared/balance.js'
import { activate, collect, earn, levelOf, moscowDay, prestige, upgradeAt } from './progression.js'
import {object,placeError,decor} from './placement.js'
import {productionCycle,recipes} from '../../../shared/production.js'
export const prices = {field:100,dairy:500,mill:250,cheese_factory:400,...decor}
export function upgradeCost({kind,level}) {
  if(Object.hasOwn(decor,kind)||level>=5) return null
  return kind==='field' ? [0,150,350,800,1800][level] :
    (prices[kind] ?? (kind==='office'?300:150))*level
}
export function advance(f,now) {
  const count=Math.floor((now-f.lastCycleAt)/f.cycleSeconds)
  if(count<=0) return
  const cycle=productionCycle(f)
  const today=f.progress?.today
  const inv=f.inventory
  const start=f.lastCycleAt
  f.lastCycleAt+=count*f.cycleSeconds
  for(let i=0;i<count;i++){
    const raw=inv.wheat+inv.milk, processed=inv.flour+inv.cheese
    if(!cycle(inv)) break
    if(today && moscowDay(start+(i+1)*f.cycleSeconds)===today.day){
      const batches=inv.flour+inv.cheese-processed
      today.processed+=batches
      today.harvest+=inv.wheat+inv.milk-raw+2*batches
    }
  }
}

function development(f){
  if(f.progress) earn(f,balance.developmentXP)
  else f.xp+=balance.developmentXP
}

export function act(f,path,input,market,now){
  if(input.version!==f.version) return 'STALE_VERSION'
  const {id,x,y,kind,product,quantity}=input
  const b=f.buildings.find(item=>item.id===id)
  if(path==='/api/farm/build'){
    if(typeof kind!=='string'||!Object.hasOwn(prices,kind)) return 'INVALID_BUILD'
    const item=object(f.nextId,kind,x,y)
    const error=placeError(f,item)
    if(error) return error
    if(f.coins<prices[kind]) return 'NO_FUNDS'
    f.coins-=prices[kind]
    f.nextId++
    f.buildings=f.buildings.filter(other=>!clearsDecor(item,other))
    f.buildings.push(item)
    if(!Object.hasOwn(decor,kind)) development(f)
  }else if(path==='/api/farm/move'){
    if(!b) return 'UNKNOWN_OBJECT'
    const error=placeError(f,{...b,x,y})
    if(error) return error
    if(b.x!==x || b.y!==y){
      Object.assign(b,{x,y})
      f.buildings=f.buildings.filter(other=>!clearsDecor(b,other))
    }
  }else if(path==='/api/farm/upgrade'){
    if(!b||upgradeCost(b)===null) return 'INVALID_UPGRADE'
    const cost=upgradeCost(b)
    if(f.coins<cost) return 'NO_FUNDS'
    if(levelOf(f.xp)<upgradeAt(b)) return 'LEVEL_REQUIRED'
    f.coins-=cost
    if(b.kind==='warehouse') f.capacity+=100
    if(b.kind==='office') f.landSize=landSizes[b.level]
    b.level++
    development(f)
  }else if(path==='/api/farm/toggle'){
    if(!b||!recipes[b.kind]||typeof input.enabled!=='boolean') return 'INVALID_TOGGLE'
    b.enabled=input.enabled
  }else if(path==='/api/farm/collect'){
    const error=collect(f)
    if(error) return error
  }else if(path==='/api/farm/boost'){
    const error=activate(f,now)
    if(error) return error
  }else if(path==='/api/farm/prestige'){
    const error=prestige(f,now)
    if(error) return error
  }else if(path==='/api/market/sell'){
    if(input.period!==market.period) return 'STALE_MARKET'
    if(typeof product!=='string'||!Object.hasOwn(market.prices,product)||
      !Number.isSafeInteger(quantity)||quantity<=0||quantity>f.inventory[product]) return 'INVALID_SALE'
    if(f.progress) f.progress.today.sold+=quantity
    f.inventory[product]-=quantity
    f.coins+=quantity*market.prices[product]
  }else return 'UNKNOWN_ACTION'
  f.version++
}
