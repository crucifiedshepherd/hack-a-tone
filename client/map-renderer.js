function createMapRenderer({s,f,ticket,box,canvas,c,state,bounds,iso,center,output,elapsed,validate,controls}){
 const {left,top,right,bottom}=bounds
 const {world,bound}=controls
 function poly(color,...points){
  c.fillStyle=color;c.beginPath()
  points.forEach(([x,y])=>c.lineTo(x,y))
  c.closePath();c.fill()
 }
 function oval(x,y,w,h,color){
  c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fill()
 }
 function tile(x,y,w,color){
  poly(color,iso(x,y),iso(x+w,y),iso(x+w,y+w),iso(x,y+w))
 }
 function tree(x,y){
  oval(x,y,13,5,'#52783d66')
  c.fillStyle='#885c3d';c.fillRect(x-2,y-14,4,14)
  oval(x,y-17,11,13,'#287650');oval(x-3,y-21,9,10,'#51a34c');oval(x-5,y-25,5,5,'#9bce51')
 }
 function redraw(){if(ticket===screen && box.isConnected)draw()}
 function picture(src,x,y,size){
  const img=graphics.image(src,redraw)
  if(!img)return false
  c.drawImage(img,x-size/2,y-size*255/384,size,size)
  return true
 }
 function paint(b){
  const [x,y]=center(b)
  const size=b.kind==='tree'?64:b.width===1?40:b.width*40
  if(!picture(graphics.sprite(b),x,y,size))fallback(b)
 }
 function badge(b){
  const product=output[b.kind]
  if(!product)return
  const [x,y]=center(b)
  const scale=1/Math.max(1,camera.z)
  const pause=state.pauses.has(b.id)
  c.save()
  c.translate(x,y-b.width*19-10*scale)
  c.scale(scale,scale)
  if(pause){
   const reason=state.pauses.get(b.id)
   const full=reason==='Нет места на складе'
   const icon=full?graphics.path('extras','storage-box'):graphics.path('items',b.kind==='mill'?'wheat':'milk')
   const img=reason==='Остановлено'?null:graphics.image(icon,redraw)
   c.fillStyle='#ffcf56';c.beginPath();c.roundRect(-14,-14,28,28,8);c.fill()
   if(img)c.drawImage(img,-12,-12,24,24)
   if(!img || !full){
    c.fillStyle='#52360e'
    if(img){c.translate(10,9);c.beginPath();c.arc(0,0,9,0,Math.PI*2);c.fill();c.scale(.65,.65);c.fillStyle='#fff9e7'}
    c.fillRect(-6,-6,4,12);c.fillRect(2,-6,4,12)
   }
  }else{
   c.fillStyle='#184737';c.beginPath();c.roundRect(-14,-14,28,30,9);c.fill()
   const img=graphics.image(graphics.path('items',product),redraw)
   if(img)c.drawImage(img,-11,-12,22,22)
   c.fillStyle='#89e159';c.fillRect(-10,10,20*Math.min(1,Math.max(0,elapsed()/f.cycleSeconds)),3)
  }
  c.restore()
 }
 function fallback(b){
  const [x,y]=center(b), k=b.kind
  c.save();c.translate(x,y)
  if(k==='tree')tree(0,0)
  else if(k==='flowers'){
   for(let i=-1;i<=1;i++){oval(i*6,0,5,4,'#529648');oval(i*6,-4,4,4,i?'#ff6484':'#fff9de')}
  }else if(k==='field'){
   poly('#ae743a',[0,-16],[32,0],[0,16],[-32,0])
   for(let i=0;i<5;i++)for(let j=0;j<5;j++){
    const u=(i-j)*6,v=(i+j-4)*3
    oval(u,v-4,3,7,'#e6a530');oval(u-1,v-8,2,5,'#ffe170')
   }
  }else{
   c.scale(b.width/3,b.width/3)
   const roof={office:'#e45b36',warehouse:'#397e90',dairy:'#b53836',cheese_factory:'#ec9d24',mill:'#518984'}[k]
   oval(2,5,39,14,'#54773e55')
   poly('#f9d99d',[-30,0],[0,15],[0,-9],[-30,-24])
   poly('#d09a68',[0,15],[30,0],[30,-24],[0,-9])
   poly('#fff0cb',[-30,-24],[0,-9],[-15,-34])
   poly(roof,[-15,-35],[15,-50],[34,-24],[0,-7])
   poly('#963f30',[-34,-23],[-15,-35],[15,-50],[-17,-36])
   poly('#824934',[-21,4],[-10,10],[-10,-7],[-21,-12])
   for(const a of [6,18])poly('#305764',[a,5-a/2],[a+7,2-a/2],[a+7,-7-a/2],[a,-4-a/2])
   if(k==='mill'){
    c.translate(-15,-21);c.rotate(.45)
    for(let i=0;i<4;i++){c.rotate(Math.PI/2);c.fillStyle='#fff9dc';c.fillRect(-2,0,5,25)}
    oval(0,0,4,4,'#5e3a23')
   }
  }
  c.restore()
 }
 // Landscape units span four building cells.
 const step=4, edge=2, props=[], planted=[]
 const {riverX,roadY,stripWidth,westEnd,eastStart,northEnd,southStart}=terrainRules
 const river=(riverX+stripWidth/2-20)/step, roadAxis=(roadY+stripWidth/2-20)/step
 const landscape=key=>graphics.image(graphics.path('landscape',key),redraw)
 let seed=381
 function random(){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0
  return seed/4294967296
 }
 function prop(key,x,y,size,group='landscape'){
  // Test final, jittered coordinates including the upper crown toward -X/-Y.
  const clearance=key.startsWith('fir-') ? size/145 : size/240
  if(key!=='bridge-x' && (Math.abs(x-river)<.26+clearance || Math.abs(y-roadAxis)<.26+clearance))return
  const [u,v]=iso(20+x*step,20+y*step)
  if(key.startsWith('fir-')){
   // Space crowns in screen projection, independently of zoom.
   if(planted.some(t=>(t.u-u)**2+(t.v-v)**2<((size+t.size)*.29)**2))return
   planted.push({u,v,size})
  }
  props.push({key,group,u,v,size,x:20+x*step,y:20+y*step})
 }
 prop('bridge-x',river,roadAxis,156)
 prop('hay',.96,edge+1.07,33,'decor')
 prop('well',edge+.42,-.75,39,'extras')

 for(let x=-25;x<34;x++)for(let y=-34;y<25;y++){
  const a=x+random(),b=y+random()
  if(Math.max(Math.abs(a),Math.abs(b))<edge+.3)continue
  if(Math.abs(b-roadAxis)<.46 || Math.abs(a-river)<.52)continue
  if(a>edge && a<edge+1 && b<0 && b>-2)continue
  if(random()<.63){
   for(let j=0;j<3;j++){
    const u=a+random()*.42-.21,v=b+random()*.42-.21
    if(Math.max(Math.abs(u),Math.abs(v))<edge+.75)continue
    prop('fir-'+(1+Math.floor(random()*6)),u,v,58+random()*55)
   }
  }
  prop(random()<.35?'stone-1':'shrub-2',a,b,28+random()*25)
 }
 for(let i=0;i<200;i++){
  const a=random()*14-7,b=random()*14-7
  if(Math.abs(b-roadAxis)<.35 || Math.abs(a-river)<.45)continue
  prop(i%4?'grass-2':'flowers-1',a,b,16+random()*18)
 }
 for(let i=props.length-1;i>=0;i--){
  const p=props[i]
  if(p.key!=="stone-1" && p.key!=="shrub-2")continue
  if(planted.some(t=>(t.u-p.u)**2+(t.v-p.v)**2<(t.size*.22+p.size*.38)**2))props.splice(i,1)
 }
 props.sort((a,b)=>a.v-b.v)
 const treeKey='hidden-firs-v1.'+s.player.id+'.'+f.landSize
 const hidden=new Set()
 try{
  for(const id of JSON.parse(localStorage.getItem(treeKey)||'[]'))hidden.add(id)
 }catch{}
 const firs=props.filter(p=>p.key.startsWith('fir-')).reverse()
 for(const tree of firs)tree.id=tree.u.toFixed(2)+','+tree.v.toFixed(2)
 // Building changes rebuild the map. Only the placement preview moves in this view.
 const scenery=props.filter(p=>p.key==='bridge-x'||(
  Math.abs(p.u)+2*Math.abs(p.v)>=edge*step*32 &&
  !(p.id && hidden.has(p.id)) && !f.buildings.some(b=>terrainRules.nearSite(b,p.x,p.y))))
 const sortedBuildings=()=>[...f.buildings].sort((a,b)=>center(a)[1]-center(b)[1])
 let paintOrder=sortedBuildings()
 // Repeat a world-aligned patch, including partial diamonds at every edge.
 // Cell centres are (16*i, 8*j) where i+j is odd, matching iso(x+.5,y+.5).
 let lawn
 function grassPattern(grass){
  const patch=document.createElement('canvas')
  const density=6
  patch.width=256*density;patch.height=128*density
  const ctx=patch.getContext('2d')
  ctx.scale(density,density)
  ctx.imageSmoothingQuality='high'
  ctx.fillStyle='#77ad45'
  ctx.fillRect(0,0,256,128)
  const face=new Path2D()
  face.moveTo(-14,-.8)
  face.lineTo(-2,-6.8);face.quadraticCurveTo(0,-7.8,2,-6.8)
  face.lineTo(14,-.8);face.quadraticCurveTo(16,0,14,.8)
  face.lineTo(2,6.8);face.quadraticCurveTo(0,7.8,-2,6.8)
  face.lineTo(-14,.8);face.quadraticCurveTo(-16,0,-14,-.8)
  const colors=['#9dcc60','#9acb59','#a0d062','#98c959']
  for(let j=0;j<=16;j++)for(let i=1-j%2;i<=16;i+=2){
   ctx.save()
   ctx.translate(i*16,j*8)
   ctx.fillStyle=colors[((i%16)*13+(j%16)*7+(i%16)*(j%16)*5)%11%4]
   ctx.fill(face)
   ctx.clip(face)
   ctx.globalAlpha=.32
   ctx.save()
   if((i+j*3)%4===1)ctx.scale(-1,1)
   ctx.drawImage(grass,-18,-22.3,36,33)
   ctx.restore()
   ctx.globalAlpha=1
   const light=ctx.createLinearGradient(0,-7,0,7)
   light.addColorStop(0,'#e1ff9055')
   light.addColorStop(.52,'#daff8300')
   light.addColorStop(1,'#407c1720')
   ctx.fillStyle=light
   ctx.fill(face)
   ctx.strokeStyle='#e2ff9133';ctx.lineWidth=.85;ctx.stroke(face)
   ctx.restore()
  }
  const pattern=c.createPattern(patch,'repeat')
  pattern.setTransform(new DOMMatrix().scale(1/density))
  return pattern
 }
 function terrain(w,h,preview){
  const grass=graphics.image(graphics.path('tiles','grass'),redraw)
  if(!lawn && grass)lawn=grassPattern(grass)
  const span=Math.ceil((Math.max(w/2+Math.abs(camera.x),h/2+Math.abs(camera.y))/camera.z+128)/128)
  c.save()
  c.fillStyle=lawn||'#96bc57'
  c.fillRect(-span*128,-span*128,span*256,span*256)
  c.transform(.25,.125,-.25,.125,0,0)
  const road=landscape('path-05'),water=landscape('stream-10')
  // Each strip advances by 64 horizontally and 32 vertically per tile.
  // Include pan and the fixed offset of the other isometric axis.
  const extent=Math.max((w/2+Math.abs(camera.x))/64,(h/2+Math.abs(camera.y))/32)
  const count=Math.ceil(extent/camera.z+Math.max(Math.abs(roadAxis),Math.abs(river)))+2
  for(let i=-count;i<count;i++){
   if(road)c.drawImage(road,256*i,(roadAxis-.5)*256,257,256)
  }
  for(let i=-count;i<count;i++){
   if(water)c.drawImage(water,(river-.5)*256,256*i,256,257)
  }
  c.restore()
  for(const {group,key,u,v,size,x,y} of scenery){
   if(Math.abs(camera.x+u*camera.z)>w/2+size*camera.z ||
      Math.abs(camera.y+v*camera.z)>h/2+size*camera.z)continue
   if(key!=='bridge-x' && preview && terrainRules.nearSite(preview,x,y))continue
   if(size>45 && key!=='bridge-x')oval(u,v,size*.24,size*.08,'#28451433')
   picture(graphics.path(group,key),u,v,size)
  }
 }
 // Coalesce pointer events, timer ticks and asset loads into a single frame.
 let pending=false
 function draw(){
  if(pending)return
  pending=true
  requestAnimationFrame(()=>{
   pending=false
   if(ticket===screen && box.isConnected)renderFrame()
  })
 }
 function renderFrame(){
  const w=canvas.clientWidth,h=canvas.clientHeight
  const d=Math.min(devicePixelRatio,2)
  if(canvas.width!==Math.floor(w*d)||canvas.height!==Math.floor(h*d)){
   canvas.width=w*d;canvas.height=h*d
  }
  bound()
  c.resetTransform()
  c.imageSmoothingEnabled=true
  c.imageSmoothingQuality=controls.isDragging()?'low':'high'
  c.clearRect(0,0,canvas.width,canvas.height)
  c.setTransform(d*camera.z,0,0,d*camera.z,d*(w/2+camera.x),d*(h/2+camera.y))
  const preview=state.proposal && !validate(state.proposal) &&
    !f.buildings.some(b=>b.id===state.proposal.id && b.x===state.proposal.x && b.y===state.proposal.y) ? state.proposal : null
  terrain(w,h,preview)
  if(state.proposal){
   c.save()
   c.strokeStyle='#fff9cd'
   for(const [x0,x1] of [[left,westEnd],[eastStart,right]]){
    for(const [y0,y1] of [[top,northEnd],[southStart,bottom]]){
     if(x0>=x1||y0>=y1)continue
     poly('#ffffff08',iso(x0,y0),iso(x1,y0),iso(x1,y1),iso(x0,y1))
     c.stroke()
    }
   }
   c.restore()
   const [cx,cy]=world(w/2,h/2)
   const range=Math.ceil((w+2*h)/(64*camera.z))+1
   for(let x=Math.max(left,Math.floor(cx-range));x<Math.min(right,cx+range);x++)
    for(let y=Math.max(top,Math.floor(cy-range));y<Math.min(bottom,cy+range);y++){
     const [u,v]=iso(x+.5,y+.5)
     if(Math.abs(u*camera.z+camera.x)>w/2+16*camera.z || Math.abs(v*camera.z+camera.y)>h/2+8*camera.z)continue
     if(!terrainRules.obstruction(x,y))tile(x,y,.94,'#ffffff2b')
    }
   tile(state.proposal.x,state.proposal.y,state.proposal.width,validate(state.proposal)?'#fb6156':'#27ad66')
  }
  for(const b of paintOrder)if(b.id!==state.proposal?.id && !(preview && terrainRules.clearsDecor(preview,b)))paint(b)
  if(state.proposal){c.globalAlpha=.6;paint(state.proposal);c.globalAlpha=1}
  else for(const b of f.buildings)badge(b)
 }
 return {draw,refreshBuildings(){paintOrder=sortedBuildings()}}
}
