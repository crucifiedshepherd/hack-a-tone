function createMapBuilding({s,f,version,menu,canvas,state,bounds,iso,title,validate,controls,draw}){
 const {left,top,right,bottom}=bounds
 const {westEnd,eastStart}=terrainRules
 const {world,bound,locate}=controls
 function btn(title,fn,disabled=false,icon){
  const el=document.createElement('button')
  el.textContent=title;el.onclick=fn;el.disabled=disabled;menu.append(el)
  if(icon)graphics.icon(el,'icons',icon)
 }
 function home(){
  state.proposal=null;state.selected=null;menu.replaceChildren()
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
 function place(b,farBank){
  state.selected=null
  state.proposal={level:1,...b}
  if(!b.id || farBank!==undefined){
   locate(canvas.clientWidth/2,canvas.clientHeight/2)
   // Prefer a free, visible position near the camera centre.
   const [cx,cy]=world(canvas.clientWidth/2,canvas.clientHeight/2)
   let distance=Infinity
   for(let x=left;x<=right-b.width;x++)for(let y=top;y<=bottom-b.height;y++){
    if(farBank===true && x+b.width>westEnd)continue
    if(farBank===false && x<eastStart)continue
    const choice={...state.proposal,x,y}
    const d=Math.hypot(x+b.width/2-cx,y+b.height/2-cy)
    if(d<distance&&!validate(choice)){state.proposal=choice;distance=d}
   }
  }
  confirmPlace()
 }
 function confirmPlace(){
  menu.className='tools placing'
  const b=state.proposal, reason=validate(b)
  const desc=document.createElement('p')
  desc.className='description';desc.textContent=title(b)+' · '+b.width+'×'+b.height+' · Выбери место на карте'
  menu.replaceChildren(desc)
  btn(reason||(b.id?'Перенести':'Купить за '+s.buildPrices[b.kind]),()=>show(b.id?'farm/move':'farm/build',{version,id:b.id,x:b.x,y:b.y,kind:b.kind}),!!reason)
  if(westEnd-left>=b.width){
   const far=b.x+b.width<=westEnd
   btn(far?'К ферме':'За реку',()=>{
    const [u,v]=iso(far?20:westEnd-b.width/2,20)
    camera.x=-u*camera.z;camera.y=-v*camera.z
    bound()
    place(b,!far)
   })
  }
  btn('Отмена',()=>{
   state.proposal=null
   const original=f.buildings.find(item=>item.id===b.id)
   if(original)select(original)
   else catalog(b.width===1)
   draw()
  });draw()
 }
 function select(b){
  menu.className='tools'
  menu.replaceChildren()
  state.selected=b
  const desc=document.createElement('p')
  desc.className='description';desc.textContent=title(b)
  menu.append(desc)
  const cost=s.upgradePrices[b.id]
  const required=(b.kind==='office'?s.progression.officeAt:s.progression.upgradeAt)[b.level]
  const locked=s.progression.level<required
  const office=b.kind==='office'
  if(office){
   const next=terrainRules.landSizes[b.level]
   desc.textContent='Главный дом · участок '+f.landSize+'×'+f.landSize
   desc.textContent+=next?' → '+next+'×'+next+' · '+cost+' монет':' · Максимальный размер'
   if(locked)desc.textContent+=' · нужен уровень игрока '+required
  }
  if(cost!=null)btn(office?'Расширить участок':locked?'С уровня '+required:labels[b.kind]+' ↑ '+cost,()=>show('farm/upgrade',{version,id:b.id}),locked||cost>f.coins)
  btn('Переместить',()=>place(b))
  if(['mill','cheese_factory'].includes(b.kind))btn(b.enabled?'Остановить':'Запустить',()=>show('farm/toggle',{version,id:b.id,enabled:!b.enabled}))
  btn('Закрыть',home)
 }
 return {home,catalog,select,confirmPlace}
}
