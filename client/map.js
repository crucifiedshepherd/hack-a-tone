function farmMap(s,ticket,reopenDecor=false){
 const f=s.farm, version=f.version
 const box=document.createElement('div')
 box.className='land landscape'
 box.innerHTML='<canvas aria-label="Карта фермы"></canvas><div class="zoom"><button aria-label="Приблизить">+</button><button aria-label="Отдалить">−</button><button aria-label="К центру"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="7"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/><circle cx="12" cy="12" r="2" fill="currentColor"/></svg></button></div>'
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
 const state={proposal:null,selected:null,pauses:null}
 let syncing=false, retry=0
 let clock=performance.now()
 const elapsed=()=>s.serverTime-f.lastCycleAt+(performance.now()-clock)/1000
 const ordered=[...f.buildings].sort((a,b)=>a.id-b.id)
 // Indicate pauses using the same processing priority as the server. No local credits.
 function updateStock(){
  bar.value=Object.values(f.inventory).reduce((a,b)=>a+b,0)
  amount.textContent=bar.value===f.capacity?'Склад полон':'Склад '+bar.value+'/'+f.capacity
  stock.setAttribute('aria-label',amount.textContent+' · '+bar.value+' из '+f.capacity+' · На рынок')
  stock.classList.toggle('full',bar.value===f.capacity)
  stock.title='Открыть рынок'
  state.pauses=preview(f)
  canvas.setAttribute('aria-label',['Карта фермы',...ordered.filter(b=>output[b.kind]).map(title)].join('. '))
 }
 function title(b){
  return labels[b.kind]+(b.width>1?' · ур. '+b.level:'')+(state.pauses.has(b.id)?' · '+state.pauses.get(b.id):'')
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
   if(report && report.seconds>=2*f.cycleSeconds && !state.proposal && !panel.querySelector('.summary')){
    renderProduction(report,next.farm.inventory)
    box.before(panel.lastChild)
   }
   Object.assign(f,next.farm)
   refreshBuildings()
   s.serverTime=next.serverTime
   clock=performance.now()
   s.progression=next.progression
   resources(next)
   rewardLink(next)
   if(!state.proposal&&!state.selected)dailyGift(s,true)
   updateStock()
   if(state.selected)select(state.selected)
   status.textContent=stock.classList.contains('full')?'На рынок →':'Цикл · '+(f.cycleSeconds-(s.serverTime-f.lastCycleAt))+' с'
   draw()
  }catch{
   retry=performance.now()+5000
   status.textContent='Нет связи'
  }finally{syncing=false}
 }
 const bounds=terrainRules.bounds(f.landSize)
 const {left,top,right,bottom}=bounds
 const iso=(x,y)=>[(x-y)*16,(x+y-40)*8]
 const center=b=>iso(b.x+b.width/2,b.y+b.height/2)
 function validate(b){
  const blocked=terrainRules.obstruction(b.x,b.y,b.width,b.height)
  if(blocked)return {RIVER:'На воде строить нельзя',ROAD:'На дороге строить нельзя',BRIDGE:'На мосту строить нельзя',BANK:'Слишком близко к реке',ROADSIDE:'Слишком близко к дороге'}[blocked]
  if(b.x<left||b.y<top||b.x+b.width>right||b.y+b.height>bottom)return 'Расширьте территорию'
  if(f.buildings.some(a=>a.id!==b.id&&!terrainRules.clearsDecor(b,a)&&a.x<b.x+b.width&&b.x<a.x+a.width&&a.y<b.y+b.height&&b.y<a.y+a.height))return 'Место занято'
 }

 const controls=createMapCamera({
  box,canvas,f,state,bounds,iso,center,output,draw:()=>draw(),
  actions:{select:b=>select(b),home:()=>home(),confirmPlace:()=>confirmPlace()}
 })
 const {draw,refreshBuildings}=createMapRenderer({
  s,f,ticket,box,canvas,c,state,bounds,iso,center,output,elapsed,validate,controls
 })
 const {home,catalog,select,confirmPlace}=createMapBuilding({
  s,f,version,menu,canvas,state,bounds,iso,title,validate,controls,draw
 })
 observer=new ResizeObserver(draw);observer.observe(canvas)
 updateStock()
 home()
 if(reopenDecor)catalog(true)
 tick()
 timer=setInterval(tick,1000)
}
