// The server owns XP, daily cutoffs, rewards and all unlocks.
function rewardsAvailable(s) {
  const p=s.farm.progress, d=p.today, g=s.progression
  const space=s.farm.capacity-Object.values(s.farm.inventory).reduce((a,b)=>a+b,0)
  return p.pending.coins>0 || (space>0 && p.pending.wheat+p.pending.milk>0) ||
    g.tasks.some(t=>d[t.key]>=t.target && !d.claimed.includes(t.key) &&
      (g.level===g.maxLevel || d.xp<g.dailyLimit))
}

function rewardText(gift) {
  const units={coins:'монет',xp:'XP',wheat:'пшеницы',milk:'молока',boosts:'ускор.',freeze:'замор.'}
  return [gift.chest && gift.chest+' сундук',...Object.entries(units)
    .filter(([key])=>gift[key]).map(([key,title])=>gift[key]+' '+title)].filter(Boolean).join(' · ')
}

function renderRewards(s) {
  const f=s.farm,p=f.progress,g=s.progression,d=p.today
  const action=path=>show('farm/'+path,{version:f.version},5)
  const bar=(card,value,max,title)=>{
    const meter=document.createElement('progress')
    meter.max=max;meter.value=value;meter.setAttribute('aria-label',title);card.append(meter)
  }
  heading.textContent='Развитие и награды'
  const head=block(g.title+' · Уровень '+g.level)
  head.className='reward-head'
  row(head,'До следующего уровня',g.nextXP?g.nextXP-f.xp+' XP':'Максимум')
  bar(head,g.nextXP?f.xp-g.startXP:1,g.nextXP?g.nextXP-g.startXP:1,'Прогресс уровня')
  row(head,'Опыт сегодня',d.xp+' / '+g.dailyLimit+' XP')
  row(head,'Серия · '+p.streak+' дн.','+'+g.streakBonus+'% монет')
  row(head,'Заморозки серии',p.freezes+(d.used?' · потрачено '+d.used:''))
  note(head,'Новый день в 00:00 МСК. Заморозка сохраняет серию за пропущенный день без награды.')
  const help=block('Как повысить уровень')
  note(help,'Строй и улучшай здания. Выполняй задания ниже и нажимай «Забрать награды», чтобы получить опыт. В некоторые дни XP начисляется сразу за вход.')
  note(help,'Чтобы расширить участок, нажми на главный дом с зелёной крышей и купи улучшение за монеты.')
  const card=block('Сегодня · день '+g.weekDay+' из '+g.week.length)
  note(card,[rewardText(d.gift),d.special && rewardText(d.special)].filter(Boolean).join(' + '))
  const week=document.createElement('div')
  week.className='week'
  g.week.forEach((item,i)=>{
    const el=document.createElement('button')
    el.textContent=i+1<g.weekDay?'✓':i+1
    el.className=i+1===g.weekDay?'primary':''
    el.setAttribute('aria-label','День '+(i+1))
    el.onclick=()=>hint.textContent='День '+(i+1)+' · '+rewardText(i+1===g.weekDay?d.gift:item)
    week.append(el)
  })
  card.append(week)
  note(card,'Нажми на день для просмотра. Размер монет зависит от уровня и серии.')
  const hint=card.lastChild
  if(d.giftXP)note(card,'За вход уже начислено '+d.giftXP+' XP.')
  row(card,'В запасе',rewardText(p.pending)||'Нет отложенных подарков')
  if(p.pending.wheat+p.pending.milk)note(card,'Если склад заполнен, остаток можно забрать позже.')
  const ready=rewardsAvailable(s)
  line(ready?'Забрать награды':'Пока нечего забирать',()=>action('collect'))
  panel.lastChild.disabled=!ready
  if(ready){
    panel.lastChild.className='primary'
    card.before(panel.lastChild)
  }
  const tasks=block('Задания на сегодня')
  for(const t of g.tasks){
    const done=d.claimed.includes(t.key),value=d[t.key]
    row(tasks,t.title+' · '+Math.min(value,t.target)+'/'+t.target,done?'Получено':'+'+t.xp+' XP',!done&&value>=t.target)
  }
  note(tasks,'Готовые задания входят в «Забрать награды». XP ограничен дневным лимитом. Сезонные вехи идут сверх него.')
  help.after(tasks)
  const boost=block('Ускорение ×'+g.boostFactor)
  row(boost,'Запас · по '+g.boostMinutes+' мин',p.boosts+' шт.')
  const active=p.boostUntil>s.serverTime
  if(active)row(boost,'Действует до',new Date(p.boostUntil*1000).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})+' МСК')
  note(boost,'Увеличивает добычу и мощность переработки. Пока склад полон, время всё равно идёт.')
  if(p.boosts)line((active?'Продлить':'Ускорить')+' на '+g.boostMinutes+' мин',()=>action('boost'))
  const calendar=block(g.season||'Межсезонье')
  const last=Number(Object.keys(g.milestones).at(-1))
  const days=g.season?p.days:0
  row(calendar,'Дни посещения',days+' · цель '+last)
  bar(calendar,days,last,'Сезонные посещения')
  if(!g.season)note(calendar,'Сезоны идут с февраля по апрель и с сентября по ноябрь. Недельные подарки доступны круглый год.')
  for(const [day,gift] of Object.entries(g.milestones))row(calendar,(days>=day?'✓ ':'')+'День '+day,rewardText(gift),days>=day)
  const levels=block('Улучшения и достижения')
  for(const [i,n] of g.officeAt.entries())if(i){
    const size=terrainRules.landSizes[i]
    row(levels,'Главный дом '+(i+1)+' · '+size+'×'+size,'с ур. '+n)
    row(levels,'Другие здания · ступень '+(i+1),'с ур. '+g.upgradeAt[i])
  }
  for(const [lvl,coins] of Object.entries(g.levelCoins))row(levels,'Уровень '+lvl,'+'+coins+' монет')
  for(const [lvl,rp] of Object.entries(g.trophies))row(levels,'Уровень '+lvl,'+'+rp+' RP'+(p.trophies.includes(+lvl)?' ✓':''))
  note(levels,'RP один раз за уровень при постройке предприятия, улучшении или получении награды за задание. За вход RP нет.')
  const prestigeCard=block('Престиж '+p.prestige+' / '+g.maxPrestige)
  row(prestigeCard,'Бонус к производству','+'+p.prestige*g.prestigePercent+'%')
  if(p.prestige<g.maxPrestige){
    note(prestigeCard,'На уровне '+g.maxLevel+' можно начать новую ферму с постоянным бонусом ещё +'+g.prestigePercent+'%. Календарь, инвентарь наград и RP сохранятся.')
    if(g.level===g.maxLevel)line('Повысить престиж',()=>{
      if(confirm('Сбросить постройки, территорию, склад, монеты и XP до старта новой фермы? Отменить это действие нельзя.'))action('prestige')
    })
  }

}

// Use the server's Moscow day. Dismissing a reminder never collects anything.
const seenGifts=new Map()
function dailyGift(s,automatic=false){
  const f=s.farm,p=f.progress,d=p.today,g=s.progression
  const key='daily-gift.'+s.player.id
  let seen=seenGifts.get(key)
  try{seen=localStorage.getItem(key)??seen}catch{}
  if(document.querySelector('dialog[open]') || (automatic && (document.hidden || Number(seen)>=d.day)))return
  const dialog=document.createElement('dialog')
  dialog.className='farm-dialog daily-gift'
  dialog.setAttribute('aria-labelledby','gift-title')
  dialog.innerHTML='<small></small><h2 id="gift-title">Ежедневная награда</h2><div class="gift-items"></div>'
  dialog.querySelector('small').textContent='День '+g.weekDay+' из '+g.week.length
  graphics.icon(dialog,'extras','gift')
  const items=dialog.querySelector('.gift-items')
  const icons={coins:'coins',milk:'milk',wheat:'wheat',xp:'xp',boosts:'clock',freeze:'chest-closed'}
  for(const [name,icon] of Object.entries(icons)){
    const count=(d.gift[name]||0)+(d.special?.[name]||0)
    if(!count)continue
    const item=document.createElement('strong')
    item.textContent=rewardText({[name]:count})
    graphics.icon(item,['boosts','freeze'].includes(name)?'extras':'items',icon)
    items.append(item)
  }
  const ready=rewardsAvailable(s)
  const pending=rewardText(p.pending)
  const full=Object.values(f.inventory).reduce((a,b)=>a+b,0)>=f.capacity
  const waiting=full && p.pending.wheat+p.pending.milk>0
  function message(text){
    const el=document.createElement('p')
    el.textContent=text
    dialog.append(el)
  }
  if(!pending)message('Подарок за сегодня уже начислен.')
  else if(pending!==rewardText(d.gift))message('Всего к получению — '+pending)
  if(waiting)message('Склад полон. Освободи место на рынке, чтобы забрать продукты.')
  if(g.tasks.some(t=>d[t.key]>=t.target&&!d.claimed.includes(t.key)) && (g.level===g.maxLevel||d.xp<g.dailyLimit))
    message('Заодно заберёшь награды за выполненные задания.')
  function choice(text,action,primary=false){
    const button=document.createElement('button')
    button.textContent=text
    if(primary)button.className='primary'
    button.onclick=()=>{dialog.close();action?.()}
    dialog.append(button)
  }
  if(ready)choice('Забрать награды',()=>show('farm/collect',{version:f.version}),true)
  if(waiting)choice('На рынок',()=>show('state',{},1),!ready)
  choice(ready?'Позже':'Закрыть')
  dialog.onclose=()=>dialog.remove()
  document.body.append(dialog)
  dialog.showModal()
  seenGifts.set(key,d.day)
  try{localStorage.setItem(key,String(d.day))}catch{}
}
