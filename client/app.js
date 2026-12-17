const labels={tree:'Дерево',flowers:'Клумба',office:'🏡 Главный дом',field:'🌾 Поле',warehouse:'📦 Склад',dairy:'🐄 Ферма',mill:'⚙️ Мельница',cheese_factory:'🧀 Сыроварня'}
const products={wheat:'Пшеница',milk:'Молоко',flour:'Мука',cheese:'Сыр'}
let terrainRules,reports,preview=()=>new Map()
function rememberFarm(s){
 if(!reports)return null
 const key='farm-progress-v1.'+s.player.id
 let previous
 try { previous=JSON.parse(localStorage.getItem(key)) } catch {}
 try { localStorage.setItem(key,JSON.stringify(reports.snapshot(s))) } catch {}
 return reports.productionReport(previous,s)
}
function renderProduction(report,inventory){
 const card=document.createElement('article')
 card.className='summary'
 panel.append(card)
 const toggle=document.createElement('button')
 toggle.textContent='Отчёт за '+Math.floor(report.seconds/60)+' мин'
 graphics.icon(toggle,'extras','clock')
 toggle.setAttribute('aria-label','Отчёт за '+Math.floor(report.seconds/60)+' мин')
 toggle.setAttribute('aria-expanded','false')
 toggle.onclick=()=>toggle.setAttribute('aria-expanded',String(card.classList.toggle('open')))
 card.append(toggle)
 const goods=document.createElement('div')
 goods.className='harvest'
 for(const [key,n] of Object.entries(report.delta)){
  if(!n && !inventory[key])continue
  const item=document.createElement('span')
  item.textContent=products[key]+' · '+inventory[key]
  if(!n && Object.keys(inventory).filter(k=>inventory[k]||report.delta[k]).length===1)item.textContent+=' (без изменений)'
  item.title=products[key]
  graphics.icon(item,'items',key)
  if(n){
   const change=document.createElement('small')
   change.textContent='('+(n>0?'+':'')+n+')'
   item.append(change)
  }
  goods.append(item)
 }
 if(goods.childElementCount)card.append(goods)
 const full=report.used===report.capacity
 row(card,full?'Склад полон':'На складе',report.used+' / '+report.capacity)
 graphics.icon(card.lastChild.firstChild,'extras','storage-box')
 row(card,'Стоимость запасов',report.stockValue.toLocaleString('ru-RU'))
 graphics.icon(card.lastChild.lastChild,'items','coins')
 if(report.valueChange>0)note(card,'Стоимость выросла на '+report.valueChange+'. Монеты получишь после продажи.')
 const actions=document.createElement('div')
 actions.className='report-actions'
 const close=document.createElement('button')
 close.textContent='Скрыть отчёт'
 close.onclick=()=>card.remove()
 actions.append(close)
 if(report.used){
  const market=document.createElement('button')
  market.textContent='На рынок'
  market.className='primary'
  market.onclick=()=>show('state',{},1)
  actions.append(market)
 }
 card.append(actions)
}
function resources(s){
 const f=s.farm
 info.replaceChildren()
 info.className='resources'
 for(const [key,value] of Object.entries({coins:f.coins,level:(s.progression?.level??1)+' ур.',xp:f.xp+' XP',rp:s.player.points+' RP'})){
  const item=document.createElement('span')
  item.textContent=value
  item.title={coins:'Монеты',level:'Уровень игрока',xp:'Опыт',rp:'Личные очки рейтинга'}[key]
  const symbol={level:'upgrade',rp:'podium'}[key]
  graphics.icon(item,symbol?'extras':'items',symbol||key)
  if(key==='level' && document.body.dataset.tab==='0' && s.progression){
   const button=document.createElement('button')
   button.className='level-menu'
   button.setAttribute('aria-label','Уровень '+s.progression.level+'. Задания и развитие')
   button.append(...item.childNodes)
   button.onclick=()=>show('state',{},5)
   item.append(button)
  }
  info.append(item)
 }
}
function rewardLink(s){
 const link=panel.querySelector('.rewards-link')
 if(!link)return
 const ready=rewardsAvailable(s)
 link.classList.toggle('primary',ready)
 const left=s.farm.progress.boostUntil-s.serverTime
 link.title=(ready?'Забрать награды':'Развитие и награды')+' · серия '+s.farm.progress.streak+' дн.'+(left>0?' · ×'+s.progression.boostFactor+' '+Math.ceil(left/60)+' мин':'')
 link.textContent=ready?'Забрать':'Награды'
 graphics.icon(link,'extras',ready?'gift':'chest-closed')
}
async function show(name='state',input={},tab=0){
 rememberView(tab,()=>show('state',{},tab))
 const ticket=++screen
 const title=tabs[tab]||'Развитие и награды'
 if(!demo&&!app?.initData){info.textContent='Открой мини-приложение через профиль @rshb_play_bot в Telegram.';return}
 panel.inert=true
 if(!panel.childElementCount)info.textContent='Загружаем ферму…'
 try{
  const s=await api(tab===4?'stats':name,input)
  if(ticket!==screen)return
  reset(title,ticket)
  const f=s.farm

  if(!s.player.universityId){
   line('Выбери вуз. После подтверждения изменить выбор нельзя.')
   for(const u of s.universities)line(u.name,()=>{
    if(confirm('Выступать за «'+u.name+'»? После подтверждения изменить вуз нельзя.'))show('profile',{universityId:u.id})
   })
   return
  }
  const report=rememberFarm(s)
  if(invite){const code=invite;invite=null;return teamPage("team",{code})}
  nav(tab===5?4:tab)
  if(tab===5)document.body.dataset.tab='rewards'
  if(tab!==4)resources(s)
  if(s.awardedRP)line('Достижение · +'+s.awardedRP+' RP')
  if(tab===5){renderRewards(s);window.scrollTo(0,0);return}
  if(tab===4){
   renderProfile(s)
  }else if(tab===1){
   renderMarket(s)
  }else{
   line('',()=>dailyGift(s))
   panel.lastChild.className='rewards-link'
   rewardLink(s)
   line(s.quiz?s.quiz.title+' · '+({live:'В игре',scheduled:'Скоро',finished:'Итоги'})[s.quiz.status]+' →':'Расписание турниров →',()=>tournament())
   panel.lastChild.className='banner'
   panel.lastChild.title=panel.lastChild.textContent
   panel.lastChild.textContent=s.quiz?({live:'В игре',scheduled:'Скоро',finished:'Итоги'})[s.quiz.status]:'Квизы'
   graphics.icon(panel.lastChild,'extras','quiz-cards')
   if(report && report.seconds>=60)renderProduction(report,f.inventory)
   farmMap(s,ticket,name==='farm/build' && s.sizes[input.kind]===1)
   if(name==='profile'){
    guide()
    document.querySelector('dialog[open]')?.addEventListener('close',()=>{if(ticket===screen)dailyGift(s,true)},{once:true})
   }else if(name==='state')dailyGift(s,true)
   if(document.hidden)document.addEventListener('visibilitychange',()=>{
    if(ticket===screen)dailyGift(s,true)
   },{once:true})
  }
 }catch(e){
  if(ticket!==screen)return
  reset(title,ticket)
  line(({LEVEL_REQUIRED:'Повысь уровень игрока для улучшения здания.',STORAGE_FULL:'Освободи место на складе. Подарок сохранён.',NO_BOOST:'Нет ускорителей.',NOTHING_TO_COLLECT:'Награды уже получены.',PRESTIGE_LOCKED:'Престиж пока недоступен.',UNAUTHORIZED:'Открой приложение заново через Telegram.',STALE_MARKET:'Период рынка сменился. Проверь цену и подтверди продажу заново.',STALE_VERSION:'Ферма изменилась. Обнови данные и проверь результат.',RIVER:'На воде строить нельзя',ROAD:'На дороге строить нельзя',BRIDGE:'На мосту строить нельзя',BANK:'Слишком близко к реке',ROADSIDE:'Слишком близко к дороге',OCCUPIED:'Место уже занято.',NO_FUNDS:'Не хватает монет.',OUTSIDE_LAND:'Выбери место внутри владений.'})[e.message]||'Обнови ферму, чтобы проверить результат действия.')
  line(tab===1?'Обновить рынок':'Загрузить ферму',()=>show('state',{},tab))
 }
}
