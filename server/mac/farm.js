import {object,placeError,decor} from '../tgcloud/lib/map.js'
// Temporary pure rules for the Mac integration. No Telegram or SQL dependencies.
export const prices = {field:100,dairy:500,mill:250,cheese_factory:400,...decor}
const recipes = {mill:['wheat','flour',5], cheese_factory:['milk','cheese',3]}
const output = [0,10,18,30,48,75]
export function upgradeCost({kind,level}) {
  if(Object.hasOwn(decor,kind)||level>=5) return null
  return kind==='field' ? [0,150,350,800,1800][level] :
    (prices[kind] ?? (kind==='office'?300:150))*level
}
export function advance(f,now) {
  const count=Math.floor((now-f.lastCycleAt)/f.cycleSeconds)
  if(count<=0) return
  const inv=f.inventory
  const active=f.buildings.filter(b=>b.enabled).sort((a,b)=>a.id-b.id)
  f.lastCycleAt+=count*f.cycleSeconds
  for(let i=0;i<count;i++){
    let changed=false
    for(const b of active){
      const recipe=recipes[b.kind]
      if(!recipe) continue
      const [input,product,limit]=recipe
      const n=Math.min(Math.floor(inv[input]/2),limit*b.level)
      inv[input]-=2*n
      inv[product]+=n
      if(n) changed=true
    }
    let space=f.capacity-Object.values(inv).reduce((a,b)=>a+b,0)
    for(const b of active){
      const wheat=b.kind==='field'
      if(!wheat && b.kind!=='dairy') continue
      const n=Math.min(space,wheat?output[b.level]:6*b.level)
      inv[wheat?'wheat':'milk']+=n
      space-=n
      if(n) changed=true
    }
    if(!changed) break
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
