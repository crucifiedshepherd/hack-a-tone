import {test} from 'node:test'
import assert from 'node:assert/strict'
import {newFarm} from '../tgcloud/lib/profile.js'
import {migrate,placeError} from '../tgcloud/lib/map.js'
import {act} from '../mac/farm.js'

test('migration handles every old slot and grants decor once',()=>{
 const f={openSlots:[0,1,2,3,4,5,6,7,8],coins:65,xp:7,buildings:Array.from({length:9},(_,slot)=>({slot,level:slot===4?5:1,kind:slot===4?'office':'dairy',enabled:true}))}
 migrate(f)
 const once=structuredClone(f)
 migrate(f)
 assert.deepEqual(f,once)
 assert.equal(f.landSize,100)
 assert.equal(f.buildings.length,15)
 for(const b of f.buildings)assert.equal(placeError(f,b),undefined)
})
test('server controls sizes, cost, coordinates and move rollback',()=>{
 const f=newFarm(0)
 const run=(action,data)=>act(f,'/api/farm/'+action,{version:f.version,...data})
 const build=(x,y)=>run('build',{kind:'mill',x,y,width:1,height:1})
 for(const x of [null,12.2,60,-1,'13',NaN]) assert.equal(build(x,12),'OUTSIDE_LAND')
 assert.equal(build(16,16),'OCCUPIED')
 assert.equal(build(25,25),undefined)
 const copy=structuredClone(f)
 assert.equal(run('move',{id:16,x:18,y:19}),'OCCUPIED')
 assert.deepEqual(f,copy)
 assert.equal(run('move',{id:16,x:24,y:25}),undefined)
 assert.equal(run('build',{kind:'tree',x:12,y:12}),undefined)
 assert.equal(run('upgrade',{id:17}),'INVALID_UPGRADE')
 assert.equal(f.coins,240)
 assert.equal(f.xp,20)
 assert.equal(run('build',{kind:'dairy',x:12,y:18}),'NO_FUNDS')
})

test('placement clears only untouched starter scenery, after validation',()=>{
 const f=newFarm(0)
 const run=(action,data)=>act(f,'/api/farm/'+action,{version:f.version,...data})
 const field={kind:'field',x:16,y:16}
 f.coins=0
 assert.equal(run('build',field),'NO_FUNDS')
 assert.ok(f.buildings.some(b=>b.id===10))
 f.coins=500
 assert.equal(run('build',field),undefined)
 assert.ok(!f.buildings.some(b=>b.id===10))
 assert.equal(run('build',{kind:'tree',x:13,y:14}),undefined)
 assert.equal(run('move',{id:16,x:12,y:14}),'OCCUPIED')
 assert.equal(run('move',{id:16,x:12,y:20}),undefined)
 assert.ok(!f.buildings.some(b=>b.id===13))
 assert.ok(!f.buildings.some(b=>b.id===14))
 assert.ok(f.buildings.some(b=>b.id===15))
 assert.ok(f.buildings.some(b=>b.id===17))
})
