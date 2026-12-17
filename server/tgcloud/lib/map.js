import {bounds,landSizes,obstruction,starter,clearsDecor} from './terrain.js'
export const sizes={office:4,field:2,warehouse:3,mill:3,dairy:4,cheese_factory:3,tree:1,flowers:1,fence:1}
export const decor={tree:10,flowers:15,fence:5}

export function object(id,kind,x,y){
  return {id,kind,x,y,width:sizes[kind],height:sizes[kind],level:1,enabled:true}
}
export function placeError(f,site){
  const {x,y,width,height,id}=site
  const {left,top,right,bottom}=bounds(f.landSize)
  if(!Number.isInteger(x)||!Number.isInteger(y)||x<left||y<top||
     x+width>right||y+height>bottom) return 'OUTSIDE_LAND'
  const blocked=obstruction(x,y,width,height)
  if(blocked)return blocked
  if(f.buildings.some(b=>b.id!==id && !clearsDecor(site,b) && x<b.x+b.width && b.x<x+width &&
      y<b.y+b.height && b.y<y+height)) return 'OCCUPIED'
}
export function migrate(f){
  if(f.mapVersion===1) return
  if(!Array.isArray(f.openSlots)) throw Error('Unsupported map format')
  f.landSize=landSizes[f.buildings.find(b=>b.kind==='office').level-1]
  f.buildings=f.buildings.map(({slot,kind,level,enabled})=>{
    const b=object(slot+1,kind,13+5*(slot%3),13+5*Math.floor(slot/3))
    return {...b,level,enabled}
  })
  starter.forEach(([kind,x,y],i)=>f.buildings.push(object(10+i,kind,x,y)))
  for(const b of f.buildings) if(placeError(f,b)) throw Error('Legacy layout conflict')
  f.mapVersion=1
  f.nextId=16
  delete f.openSlots
}
