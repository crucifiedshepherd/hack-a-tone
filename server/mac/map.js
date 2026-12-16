function farmMap(s,ticket){
 const f=s.farm, version=f.version
 const box=document.createElement('div')
 box.className='land landscape'
 box.innerHTML='<canvas aria-label="Карта фермы"></canvas><div class="zoom"><button aria-label="Приблизить">+</button><button aria-label="Отдалить">−</button><button aria-label="К центру">◎</button></div>'
 panel.append(box)
 const canvas=box.querySelector('canvas'), c=canvas.getContext('2d')
 const menu=document.createElement('div')
 menu.className='tools'
 panel.append(menu)
 const stock=document.createElement('div')
 stock.className='stock'
 stock.setAttribute('role','button')
 stock.tabIndex=0
 stock.onclick=()=>show('state',{},1)
 stock.onkeydown=e=>{
  if(e.key==='Enter'||e.key===' '){e.preventDefault();stock.click()}
 }
 const bar=document.createElement('progress')
 bar.max=f.capacity
 bar.setAttribute('aria-label','Заполнение склада')
 const amount=document.createElement('span'), status=document.createElement('span')
 stock.append(amount,bar,status)
 graphics.icon(stock,'extras','storage-box')
 panel.append(stock)
 const output={field:'wheat',mill:'flour',dairy:'milk',cheese_factory:'cheese'}
 let proposal=null, syncing=false, selected=null, retry=0
 let clock=performance.now()
 const elapsed=()=>s.serverTime-f.lastCycleAt+(performance.now()-clock)/1000
 const ordered=[...f.buildings].sort((a,b)=>a.id-b.id)
 // Indicate pauses using the same processing priority as the server. No local credits.
 let pauses
 function updateStock(){
  bar.value=Object.values(f.inventory).reduce((a,b)=>a+b,0)
  amount.textContent=bar.value===f.capacity?'Склад полон':'Склад '+bar.value+'/'+f.capacity
  stock.setAttribute('aria-label',amount.textContent+' · '+bar.value+' из '+f.capacity+' · На рынок')
  stock.classList.toggle('full',bar.value===f.capacity)
  stock.title='Открыть рынок'
  pauses=preview(f)
  canvas.setAttribute('aria-label',['Карта фермы',...ordered.filter(b=>output[b.kind]).map(title)].join('. '))
 }
 function title(b){
  return labels[b.kind]+(b.width>1?' · ур. '+b.level:'')+(pauses.has(b.id)?' · '+pauses.get(b.id):'')
 }
 async function tick(){
  if(ticket!==screen||document.hidden||syncing)return
  const left=Math.max(0,Math.ceil(f.cycleSeconds-elapsed()))
  status.textContent=stock.classList.contains('full')?'На рынок →':left?'Цикл · '+left+' с':'Обновление…'
  if(performance.now()<retry){status.textContent='Нет связи';return}
  if(left){draw();return}
  syncing=true
  try{
   const next=await api('state')
   if(ticket!==screen)return
   if(next.farm.version!==version){show();return}
   const report=rememberFarm(next)
   if(report && report.seconds>=2*f.cycleSeconds && !proposal && !panel.querySelector('.summary')){
    renderProduction(report)
    box.before(panel.lastChild)
   }
   Object.assign(f,next.farm)
   s.serverTime=next.serverTime
   clock=performance.now()
   s.progression=next.progression
   resources(next)
   rewardLink(next)
   updateStock()
   if(selected)select(selected)
   status.textContent=stock.classList.contains('full')?'На рынок →':'Цикл · '+(f.cycleSeconds-(s.serverTime-f.lastCycleAt))+' с'
   draw()
  }catch{
   retry=performance.now()+5000
   status.textContent='Нет связи'
  }finally{syncing=false}
 }
 const min=(40-f.landSize)/2
 const iso=(x,y)=>[(x-y)*16,(x+y-40)*8]
 const center=b=>iso(b.x+b.width/2,b.y+b.height/2)
 function validate(b){
  if(b.x<min||b.y<min||b.x+b.width>40-min||b.y+b.height>40-min)return 'Расширьте территорию'
  if(f.buildings.some(a=>a.id!==b.id&&a.x<b.x+b.width&&b.x<a.x+a.width&&a.y<b.y+b.height&&b.y<a.y+a.height))return 'Место занято'
 }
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
 // Left, front and right foundation corners in the original 512px artwork.
 const foundations={
  office:[[116,388,265,420,402,378],[104,380,266,412,410,354]],
  warehouse:[[116,395,300,430,402,374],[108,388,289,424,406,361]],
  dairy:[[94,384,262,455,409,364]],
  cheese_factory:[[100,390,285,430,407,358]]
 }
 // Cache the fitted base once per sprite. The roof keeps its original pitch.
 const fitted=new Map()
 function fitWalls(img,corners){
  if(fitted.has(img))return fitted.get(img)
  const [left,ly,front,fy,right,ry]=corners
  const face=(right-left)/2
  const surface=document.createElement('canvas')
  surface.width=512;surface.height=512
  const ctx=surface.getContext('2d')
  const seam=300
  ctx.drawImage(img,0,0,512,seam,0,0,512,seam)
  for(let u=0;u<512;u++){
   const t=Math.min(1,Math.abs(u-front)/(u<front?front-left:right-front))
   const base=fy+t*((u<front?ly:ry)-fy)
   const height=(fy-t*face/2-seam)/(base-seam)
   ctx.drawImage(img,u,seam,1,512-seam,u,seam,1,(512-seam)*height)
  }
  fitted.set(img,surface)
  return surface
 }
 function paint(b){
  const [x,y]=center(b),src=graphics.sprite(b)
  const corners=foundations[b.kind]
  if(!corners){
   const size=b.width===1?(b.kind==='tree'?56:36):b.width*40
   if(!picture(src,x,y,size))fallback(b)
   return
  }
  const img=graphics.image(src,redraw)
  if(!img)return fallback(b)
  const points=corners[b.level-1]||corners.at(-1)
  const [left,,front,fy,right]=points
  const surface=fitWalls(img,points)
  const half=b.width*14
  const vertical=2*half/(right-left)
  const top=y+half/2-fy*vertical
  const start=x-front*half/(front-left)
  c.drawImage(surface,0,0,front,512,start,top,x-start,512*vertical)
  c.drawImage(surface,front,0,512-front,512,x,top,(512-front)*half/(right-front),512*vertical)
 }
 function meadow(){
  const grass=graphics.image(graphics.path('tiles','grass'),redraw)
  if(!grass)return
  const r=f.landSize*16
  c.save()
  tile(min,min,f.landSize,'#8dc94b33')
  c.clip()
  // Overscan just the grassy face, excluding the brown sides of the tile.
  const scale=r/145
  c.globalAlpha=.4
  c.drawImage(grass,-192*scale,-258*scale*.9,384*scale,384*scale*.9)
  c.restore()
 }
 function outskirts(){
  const far=40-min
  const props=[
   ['decor','tractor',min-1,20,45],['decor','hay',min-1,22,32],
   ['extras','well',18,min-1,34],['extras','scarecrow',min-1,24,32],
   ['extras','apple-tree',far+1,18,54],['extras','beehive',far+1,20,28],
   ['extras','wheelbarrow',24,far+1,30],['landscape','bed-1',17,far+1,34]
  ]
  for(let i=min-3;i<=far+3;i+=3){
   for(const [x,y] of [[min-5,i],[i,min-5],[far+5,i],[i,far+5]]){
    const seed=Math.abs(13*x*x+7*y+31*x*y)
    if(seed%7===0)continue
    const u=x+seed%5-2,v=y+Math.floor(seed/7)%5-2
    props.push(['landscape','fir-'+(1+seed%5),u,v,52+seed%34])
    if(seed%3)props.push(['landscape','shrub-2',u+1,v+1,36])
    if(seed%4<2)props.push(['landscape','fir-1',u-1.6,v+.3,48])
   }
  }
  for(const [group,key,x,y,size] of props.sort((a,b)=>a[2]+a[3]-b[2]-b[3])){
   const [u,v]=iso(x,y)
   if(Math.abs(camera.x+u*camera.z)>canvas.clientWidth/2+size*camera.z ||
      Math.abs(camera.y+v*camera.z)>canvas.clientHeight/2+size*camera.z)continue
   oval(u,v,size*.24,size*.08,'#35501b33')
   picture(graphics.path(group,key),u,v-size*.14,size)
  }
 }
 function badge(b){
  const product=output[b.kind]
  if(!product)return
  const [x,y]=center(b)
  const scale=1/Math.max(1,camera.z)
  const pause=pauses.has(b.id)
  c.save()
  c.translate(x,y-b.width*19-10*scale)
  c.scale(scale,scale)
  if(pause){
   const reason=pauses.get(b.id)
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
  }else if(k==='fence'){
   for(let i=-1;i<=1;i++){c.fillStyle='#ad6835';c.fillRect(i*6-2,i*3-11,4,12)}
   poly('#ffe1a5',[-9,-13],[9,-4],[9,0],[-9,-9])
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
 function draw(){
  const w=canvas.clientWidth,h=canvas.clientHeight
  const d=Math.min(devicePixelRatio,2)
  if(canvas.width!==Math.floor(w*d)||canvas.height!==Math.floor(h*d)){
   canvas.width=w*d;canvas.height=h*d
  }
  bound()
  c.resetTransform()
  c.clearRect(0,0,canvas.width,canvas.height)
  c.setTransform(d*camera.z,0,0,d*camera.z,d*(w/2+camera.x),d*(h/2+camera.y))
  const bg=graphics.image(graphics.path('scenes','valley'),redraw)
  if(bg){
   // Same world transform as the buildings. Mirror the valley at its edges.
   const width=1120
   const extent=(w/2+Math.abs(camera.x))/camera.z
   const copies=Math.floor(extent/width+.5)
   for(let i=-copies;i<=copies;i++){
    c.save()
    c.translate(i*width,0)
    if(i%2)c.scale(-1,1)
    c.drawImage(bg,-width/2-.25,-550,width+.5,1700)
    c.restore()
   }
  }else tile(0,0,40,'#8bc65f')
  meadow()
  outskirts()
  if(proposal){
   c.save();c.strokeStyle='#fff9cd';tile(min,min,f.landSize,'#ffffff08');c.stroke();c.restore()
   for(let x=min;x<40-min;x++)for(let y=min;y<40-min;y++)tile(x,y,.94,'#ffffff2b')
   tile(proposal.x,proposal.y,proposal.width,validate(proposal)?'#fb6156':'#27ad66')
  }
  for(const b of [...f.buildings].sort((a,b)=>center(a)[1]-center(b)[1]))if(b.id!==proposal?.id)paint(b)
  if(proposal){c.globalAlpha=.6;paint(proposal);c.globalAlpha=1}
  else for(const b of f.buildings)badge(b)
 }
 function btn(title,fn,disabled=false,icon){
  const el=document.createElement('button')
  el.textContent=title;el.onclick=fn;el.disabled=disabled;menu.append(el)
  if(icon)graphics.icon(el,'icons',icon)
 }
 function home(){
  proposal=null;selected=null;menu.replaceChildren()
  btn('Построить',()=>catalog(false),false);btn('Декор',()=>catalog(true))
  menu.className='tools home'
  graphics.icon(menu.firstChild,'extras','hammer')
  graphics.icon(menu.lastChild,'extras','flower-pot')
  draw()
 }
 function catalog(decor){
  menu.className='tools catalog'
  menu.replaceChildren()
  for(const [kind,cost] of Object.entries(s.buildPrices)){
   if(decor!==(s.sizes[kind]===1))continue
   btn(labels[kind].replace(/^.*? /u,'')+' · '+cost,()=>place({kind,width:s.sizes[kind],height:s.sizes[kind]}),cost>f.coins)
   const img=document.createElement('img')
   img.alt='';img.src=graphics.sprite({kind,level:1})||''
   menu.lastChild.prepend(img)
  }
  btn('Назад',home)
 }
 function place(b){
  selected=null
  proposal={level:1,...b}
  if(!b.id){
   locate(canvas.clientWidth/2,canvas.clientHeight/2)
   // Prefer a free, visible position near the camera centre.
   const [cx,cy]=world(canvas.clientWidth/2,canvas.clientHeight/2)
   let distance=Infinity
   for(let x=min;x<=40-min-b.width;x++)for(let y=min;y<=40-min-b.height;y++){
    const choice={...proposal,x,y}
    const d=Math.hypot(x+b.width/2-cx,y+b.height/2-cy)
    if(d<distance&&!validate(choice)){proposal=choice;distance=d}
   }
  }
  confirmPlace()
 }
 function confirmPlace(){
  menu.className='tools placing'
  const b=proposal, reason=validate(b)
  const desc=document.createElement('p')
  desc.className='description';desc.textContent=title(b)+' · '+b.width+'×'+b.height+' · Выбери место на карте'
  menu.replaceChildren(desc)
  btn(reason||(b.id?'Перенести':'Купить за '+s.buildPrices[b.kind]),()=>show(b.id?'farm/move':'farm/build',{version,id:b.id,x:b.x,y:b.y,kind:b.kind}),!!reason)
  btn('Отмена',()=>{
   proposal=null
   const original=f.buildings.find(item=>item.id===b.id)
   if(original)select(original)
   else catalog(b.width===1)
   draw()
  });draw()
 }
 function select(b){
  menu.className='tools'
  menu.replaceChildren()
  selected=b
  const desc=document.createElement('p')
  desc.className='description';desc.textContent=title(b)
  menu.append(desc)
  const cost=s.upgradePrices[b.id]
  const required=(b.kind==='office'?s.progression.officeAt:s.progression.upgradeAt)[b.level]
  const locked=s.progression.level<required
  if(cost!=null)btn(locked?'С уровня '+required:labels[b.kind]+' ↑ '+cost,()=>show('farm/upgrade',{version,id:b.id}),locked||cost>f.coins)
  btn('Переместить',()=>place(b))
  if(['mill','cheese_factory'].includes(b.kind))btn(b.enabled?'Остановить':'Запустить',()=>show('farm/toggle',{version,id:b.id,enabled:!b.enabled}))
  btn('Закрыть',home)
 }
 function world(x,y){
  const u=(x-canvas.clientWidth/2-camera.x)/camera.z/32
  const v=(y-canvas.clientHeight/2-camera.y)/camera.z/16
  return [20+v+u,20+v-u]
 }
 function locate(x,y){
  const [a,b]=world(x,y)
  proposal.x=Math.round(a-proposal.width/2);proposal.y=Math.round(b-proposal.height/2)
 }
 function minimumZoom(){
  return Math.max(.75,canvas.clientHeight/1100)
 }
 function zoom(factor,x=canvas.clientWidth/2,y=canvas.clientHeight/2){
  const next=Math.max(minimumZoom(),Math.min(2.4,camera.z*factor))
  const ratio=next/camera.z
  camera.x+=(x-canvas.clientWidth/2-camera.x)*(1-ratio)
  camera.y+=(y-canvas.clientHeight/2-camera.y)*(1-ratio)
  camera.z=next
  draw()
 }
 function bound(){
  camera.z=Math.max(minimumZoom(),camera.z)
  const z=camera.z,h=canvas.clientHeight/2
  camera.x=Math.max(-500*z,Math.min(500*z,camera.x))
  camera.y=Math.max(h-1150*z,-280*z,Math.min(550*z-h,280*z,camera.y))
 }
 const fingers=new Map()
 let dragged=false,dist=0
 canvas.onpointerdown=e=>{
  if(e.button!==0)return
  canvas.setPointerCapture(e.pointerId)
  fingers.set(e.pointerId,[e.offsetX,e.offsetY]);dragged=fingers.size>1;dist=0
 }
 canvas.onpointermove=e=>{
  if(!fingers.has(e.pointerId))return
  const [x,y]=fingers.get(e.pointerId)
  if(fingers.size>1){
   fingers.set(e.pointerId,[e.offsetX,e.offsetY])
   const [a,b]=fingers.values(),next=Math.hypot(a[0]-b[0],a[1]-b[1])
   if(dist)zoom(next/dist,(a[0]+b[0])/2,(a[1]+b[1])/2)
   dist=next;return
  }
  const dx=e.offsetX-x,dy=e.offsetY-y
  if(!dragged&&Math.hypot(dx,dy)<5)return
  dragged=true;fingers.set(e.pointerId,[e.offsetX,e.offsetY])
  if(proposal){locate(e.offsetX,e.offsetY);confirmPlace()}
  else{camera.x+=dx;camera.y+=dy;bound();draw()}
 }
 canvas.onpointercancel=e=>fingers.delete(e.pointerId)
 canvas.onpointerup=e=>{
  if(!fingers.has(e.pointerId))return
  fingers.delete(e.pointerId)
  if(dragged)return
  if(proposal){locate(e.offsetX,e.offsetY);confirmPlace();return}
  const [x,y]=world(e.offsetX,e.offsetY)
  const hit=f.buildings.find(b=>x>=b.x&&x<b.x+b.width&&y>=b.y&&y<b.y+b.height)
  if(hit)return select(hit)
  {
   const pointer=[...f.buildings].sort((a,b)=>center(b)[1]-center(a)[1]).find(b=>{
    const [x,y]=center(b)
    const dx=e.offsetX-canvas.clientWidth/2-camera.x-x*camera.z
    const dy=e.offsetY-canvas.clientHeight/2-camera.y-y*camera.z
    return (output[b.kind] && Math.abs(dx)<16 && Math.abs(dy+b.width*19*camera.z+10*Math.min(1,camera.z))<16) ||
      (Math.abs(dx)+2*Math.abs(dy)<b.width*16*camera.z) ||
      (Math.abs(dx)<b.width*11*camera.z && dy<0 && dy>-b.width*18*camera.z)
   })
   if(pointer)return select(pointer)
  }
  if(x<min||y<min||x>=40-min||y>=40-min){
   selected=null
   menu.className='tools'
   menu.replaceChildren();btn(f.landSize===32?'Граница фермы':'Расширение через офис',home)
  }else home()
 }
 canvas.onwheel=e=>{e.preventDefault();zoom(e.deltaY>0?.9:1.1,e.offsetX,e.offsetY)}
 const [plus,minus,reset]=box.querySelectorAll('button')
 plus.onclick=()=>zoom(1.2);minus.onclick=()=>zoom(1/1.2)
 reset.onclick=()=>{camera={x:0,y:0,z:Math.min(2.4,Math.max(1.15,innerWidth/300),innerHeight/320)};draw()}
 observer=new ResizeObserver(draw);observer.observe(canvas)
 updateStock()
 home()
 tick()
 timer=setInterval(tick,1000)
}
