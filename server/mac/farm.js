import {object,placeError,decor} from '../tgcloud/lib/map.js'
import {productionCycle,recipes} from './production.js'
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
  f.lastCycleAt+=count*f.cycleSeconds
  for(let i=0;i<count;i++){
    if(!cycle(f.inventory)) break
  }
}

export function act(f,path,input,market){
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
    f.buildings.push(item)
    if(!Object.hasOwn(decor,kind)) f.xp+=20
  }else if(path==='/api/farm/move'){
    if(!b) return 'UNKNOWN_OBJECT'
    const error=placeError(f,{...b,x,y})
    if(error) return error
    Object.assign(b,{x,y})
  }else if(path==='/api/farm/upgrade'){
    if(!b||upgradeCost(b)===null) return 'INVALID_UPGRADE'
    const cost=upgradeCost(b)
    if(f.coins<cost) return 'NO_FUNDS'
    f.coins-=cost
    if(b.kind==='warehouse') f.capacity+=100
    if(b.kind==='office') f.landSize+=4
    b.level++
    f.xp+=20
  }else if(path==='/api/farm/toggle'){
    if(!b||!recipes[b.kind]||typeof input.enabled!=='boolean') return 'INVALID_TOGGLE'
    b.enabled=input.enabled
  }else if(path==='/api/market/sell'){
    if(input.period!==market.period) return 'STALE_MARKET'
    if(typeof product!=='string'||!Object.hasOwn(market.prices,product)||
      !Number.isSafeInteger(quantity)||quantity<=0||quantity>f.inventory[product]) return 'INVALID_SALE'
    f.inventory[product]-=quantity
    f.coins+=quantity*market.prices[product]
  }else return 'UNKNOWN_ACTION'
  f.version++
}
