function farmMap(s){
 const f=s.farm, version=f.version
 const box=document.createElement('div')
 box.className='land'
 box.innerHTML='<canvas aria-label="Карта фермы"></canvas><div class="zoom"><button>+</button><button>−</button><button>◎</button></div>'
 panel.append(box)
 const canvas=box.querySelector('canvas'), c=canvas.getContext('2d')
 const menu=document.createElement('div')
 menu.className='tools'
 panel.append(menu)
 let proposal=null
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
 function paint(b){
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
  canvas.width=w*d;canvas.height=h*d
  c.setTransform(d*camera.z,0,0,d*camera.z,d*(w/2+camera.x),d*(h/2+camera.y))
  tile(0,0,40,'#8bc65f')
  tile(min,min,f.landSize,'#ebd992')
  tile(min+.12,min+.12,f.landSize-.24,'#b3dc71')
  for(let i=1;i<500;i++){
   const x=(i*17.363)%40,y=(i*i*3.71)%40,[u,v]=iso(x,y)
   if((x<min-2||x>42-min||y<min-2||y>42-min)&&i%3===0)tree(u,v)
   else oval(u,v,2,1,i%3?'#689b493e':'#f9ffb775')
  }
  if(proposal){
   for(let x=min;x<40-min;x++)for(let y=min;y<40-min;y++)tile(x,y,.94,'#ffffff2b')
   tile(proposal.x,proposal.y,proposal.width,validate(proposal)?'#fb6156':'#27ad66')
  }
  for(const b of [...f.buildings].sort((a,b)=>center(a)[1]-center(b)[1]))if(b.id!==proposal?.id)paint(b)
  if(proposal){c.globalAlpha=.6;paint(proposal);c.globalAlpha=1}
 }
 function btn(title,fn,disabled=false){
  const el=document.createElement('button')
  el.textContent=title;el.onclick=fn;el.disabled=disabled;menu.append(el)
 }
 function home(){
  proposal=null;menu.replaceChildren()
  btn('Построить',()=>catalog(false));btn('Декор',()=>catalog(true))
  btn('Обновить',()=>show());draw()
 }
 function catalog(decor){
  menu.replaceChildren()
  for(const [kind,cost] of Object.entries(s.buildPrices)){
   if(decor!==(s.sizes[kind]===1))continue
   btn(labels[kind]+' · '+cost,()=>place({kind,width:s.sizes[kind],height:s.sizes[kind]}),cost>f.coins)
  }
  btn('Назад',home)
 }
 function place(b){
  proposal={...b}
  if(!b.id)locate(canvas.clientWidth/2,canvas.clientHeight/2)
  confirmPlace()
 }
 function confirmPlace(){
  const b=proposal, reason=validate(b)
  menu.replaceChildren()
  btn(reason||(b.id?'Перенести':'Купить за '+s.buildPrices[b.kind]),()=>show(b.id?'farm/move':'farm/build',{version,id:b.id,x:b.x,y:b.y,kind:b.kind}),!!reason)
  btn('Отмена',home);draw()
 }
 function select(b){
  menu.replaceChildren()
  const cost=s.upgradePrices[b.id]
  if(cost!=null)btn(labels[b.kind]+' ↑ '+cost,()=>show('farm/upgrade',{version,id:b.id}),cost>f.coins)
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
 function zoom(factor){
  camera.z=Math.max(.45,Math.min(2.4,camera.z*factor));bound();draw()
 }
 function bound(){
  for(const axis of ['x','y']){
   const max=(axis==='x'?500:250)*camera.z
   camera[axis]=Math.min(max,Math.max(-max,camera[axis]))
  }
 }
 const fingers=new Map()
 let dragged=false,dist=0
 canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId)
  fingers.set(e.pointerId,[e.offsetX,e.offsetY]);dragged=fingers.size>1;dist=0
 }
 canvas.onpointermove=e=>{
  if(!fingers.has(e.pointerId))return
  const [x,y]=fingers.get(e.pointerId)
  if(fingers.size>1){
   fingers.set(e.pointerId,[e.offsetX,e.offsetY])
   const [a,b]=fingers.values(),next=Math.hypot(a[0]-b[0],a[1]-b[1])
   if(dist)zoom(next/dist)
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
  fingers.delete(e.pointerId)
  if(dragged)return
  if(proposal){locate(e.offsetX,e.offsetY);confirmPlace();return}
  const [x,y]=world(e.offsetX,e.offsetY)
  const hit=f.buildings.find(b=>x>=b.x&&x<b.x+b.width&&y>=b.y&&y<b.y+b.height)
  if(hit)select(hit)
  else if(x<min||y<min||x>=40-min||y>=40-min){
   menu.replaceChildren();btn(f.landSize===32?'Граница фермы':'Расширение через офис',home)
  }else home()
 }
 canvas.onwheel=e=>{e.preventDefault();zoom(e.deltaY>0?.9:1.1)}
 const [plus,minus,reset]=box.querySelectorAll('button')
 plus.onclick=()=>zoom(1.2);minus.onclick=()=>zoom(1/1.2)
 reset.onclick=()=>{camera={x:0,y:0,z:1};draw()}
 observer=new ResizeObserver(draw);observer.observe(canvas)
 home()
}
