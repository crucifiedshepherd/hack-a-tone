function tournamentCard(title,icon,details,label,open){
 const card=block(title)
 card.className='tournament-card'
 if(icon)graphics.icon(card,'extras',icon)
 note(card,details)
 const button=document.createElement('button')
 button.textContent=label
 button.onclick=open
 card.append(button)
 return card
}
function tournaments(){
 rememberView('tournaments',tournaments)
 nav(2)
 const ticket=reset('Турниры')
 const quiz=tournamentCard('Личный квиз','quiz-cards','Отвечай на вопросы на время.','Открыть квиз',()=>tournament())
 const tasks=tournamentCard('Кейсы','team-case','Решай задачи один или с командой.','Смотреть кейсы',()=>cases())
 function status(card,path,describe){
  api(path,{}).then(data=>{
   if(ticket===screen)card.querySelector('small').textContent=describe(data)
  }).catch(()=>{if(ticket===screen)card.querySelector('small').textContent='Не удалось обновить расписание.'})
 }
 status(quiz,'quiz',q=>{
  if(!q)return 'Новый квиз пока не назначен'
  if(q.status==='live')return 'Идёт сейчас · '+q.title
  if(q.status==='finished')return 'Завершён · '+q.title
  return 'Старт '+new Date(q.startsAt*1000).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})+' МСК · '+q.title
 })
 status(tasks,'cases',({events})=>{
  const open=events.filter(e=>!e.closed&&!e.plan)
  return open.length?'Доступно задач: '+open.length+' · '+open[0].title:events.length?'Все кейсы · '+events.length:'Новых задач пока нет'
 })
 line('Обновить расписание',tournaments)
}
async function cases(path='cases',input={},selected=null){
 rememberView('cases',()=>cases())
 nav(2)
 const ticket=reset('Кейс-турниры')
 info.textContent='Загружаем задания…'
 try{
  const {events,team}=await api(path,input)
  if(ticket!==screen)return
  info.textContent=team?team.name+' · '+team.size+' уч.':'Личные и командные задачи'
  const event=events.find(e=>e.id===selected)
  if(event){renderCase(event,team,ticket);return}
  if(!events.length)line('Организатор пока не опубликовал кейсы.')
  for(const e of events){
   const mode=e.mode==='team'?'Командный':'Личный'
   const status=e.plan?'+'+e.plan.points+' RP':e.closed?'Завершён':'до '+e.maxRP+' RP'
   tournamentCard(e.title,null,[mode,e.qualifying?'Отбор':'',status].filter(Boolean).join(' · '),
    e.plan?'Посмотреть результат':e.closed?'Посмотреть кейс':'Открыть кейс',()=>{
     const next=reset(e.title)
     renderCase(e,team,next)
    })
  }
 }catch(e){
  if(ticket!==screen)return
  info.textContent=({CASE_CLOSED:'Приём закрыт',TEAM_REQUIRED:'Нужно 2–5 участников',CAPTAIN_ONLY:'Сдаёт только капитан',ALREADY_SUBMITTED:'Решение уже принято',BAD_RULES:'Проверьте правила'})[e.message]||'Проверьте статус решения'
  line('Обновить список кейсов',()=>cases())
 }
 line('Моя команда',()=>teamPage())
 line('Все турниры',tournaments)
}
function renderCase(e,team,ticket){
 rememberView('case',()=>cases('cases',{},e.id))
 const t=e.task
 heading.textContent=(e.qualifying?'Отбор · ':'')+e.title
 info.textContent=(e.mode==='team'?'Командный':'Личный')+' · '+(e.closed?'Завершён':'До '+new Date(e.ends*1000).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})+' МСК')
 const card=block('Задание · до '+e.maxRP+' RP')
 const prompt=document.createElement('p');prompt.textContent=t.description;card.append(prompt)
 note(card,'Примеры · '+t.fields.join(' / '))
 for(const [x,y,label] of t.examples)row(card,x+' / '+y,t.labels[label])
 if(e.plan){
  const summary=block('Результат · +'+e.plan.points+' RP')
  row(summary,'Пройдено тестов',e.plan.passed+' из '+e.plan.total)
  note(summary,e.mode==='team'?'Очки начислены команде.':'Очки начислены в личный и вузовский зачёт.')
 }else if(!e.closed){
  const form=block('Правила обработки')
  note(form,'Сервер применит первое подходящее правило. Если ни одно не сработает, используется последний вариант.')
  const controls=document.createElement('div')
  form.append(controls)
  const select=(values,parent)=>{
   const el=document.createElement('select')
   values.forEach((v,i)=>el.add(new Option(v,i)))
   parent.append(el);return el
  }
  const ops=['>=','<=','=','>','<']
  const add=()=>{
   if(controls.children.length>=8)return
   const box=document.createElement('div')
   box.className='rule';controls.append(box)
   select(t.fields,box);select(ops,box)
   const number=document.createElement('input')
   number.type='number';number.value=0;number.step=1;box.append(number)
   select(t.labels,box)
   const del=document.createElement('button');del.textContent='Убрать';del.onclick=()=>box.remove();box.append(del)
  }
  add()
  const more=document.createElement('button');more.textContent='+ Правило';more.onclick=add;form.append(more)
  note(form,'Иначе')
  const fallback=select(t.labels,form)
  const result=document.createElement('div')
  const allowed=e.mode==='solo'||(team?.captain&&team.size>=2)
  let busy=false
  async function send(final){
   if(busy)return
   const rules=[...controls.children].map(box=>{
    const [field,op,value,label]=box.children
    return {field:+field.value,op:ops[op.value],value:value.valueAsNumber,label:+label.value}
   })
   const body={id:e.id,rules,fallback:+fallback.value}
   if(!rules.length||rules.some(r=>!Number.isSafeInteger(r.value))){result.textContent='Нужно хотя бы одно правило с целым числом.';return}
   if(final&&!confirm('Отправить решение? Попытка одна.'))return
   busy=true
   result.textContent='Проверяем…'
   try{
    if(final)return await cases('cases/submit',body,e.id)
    const {tests}=await api('cases/try',body)
    if(ticket!==screen)return
    result.replaceChildren()
    for(const a of tests)row(result,a.x+' / '+a.y+' → '+t.labels[a.actual],a.pass?'Верно':'Ждали: '+t.labels[a.expected])
   }catch{result.textContent='Проверьте условия и срок турнира.'}
   finally{busy=false}
  }
  line('Проверить примеры',()=>send(false));panel.append(result)
  line('Пробные проверки бесплатны. Итоговые RP зависят от доли пройденных открытых и скрытых тестов.')
  if(allowed)line('Сдать решение',()=>send(true))
  else line('Сдаёт капитан команды из 2–5 человек. Обсудите правила в чате.',()=>teamPage())
 }
 if(e.results.length){
  const board=block('Рейтинг кейса')
  for(const r of e.results)row(board,r.rank+'. '+(r.name||'Игрок '+r.author),r.points+' RP')
 }
 line('Все кейсы',()=>cases())
}
async function tournament(path='quiz',input={}){
 if(path==='leaderboard')rememberView('ratings',()=>tournament('leaderboard'))
 else rememberView('quiz',()=>tournament())
 nav(path==='leaderboard'?3:2)
 const ticket=reset(path==='leaderboard'?'Рейтинг':'Личный квиз')
 info.textContent='Подключаемся…'
 const start=Date.now()
 try{
  const q=await api(path==='leaderboard'?'ratings':path,path==='leaderboard'?{}:input)
  if(ticket!==screen)return
  if(path==='leaderboard'){
   ratings(q,input.index??0)
   return
  }else if(!q||q.status==='finished'){
   const r=q?.result
   heading.textContent=q?.title??'Личный квиз'
   info.textContent=r?'Место '+r.rank+' · +'+r.points+' RP':q?'Квиз завершён':'Ближайший квиз пока не назначен'
   if(q?.qualifying)line('Квиз отбора на чемпионат')
   if(r)line('Верных ответов: '+r.correct+' из '+q.total+'. Бонус за место: '+r.bonus+' RP.')
   if(!q){
    const quiz=block('Личный квиз')
    graphics.icon(quiz,'extras','quiz-cards')
    note(quiz,'Вопросы на время. Зарабатывай RP для себя и своего вуза.')
   }
   line('Обновить расписание',()=>tournament())
  }else{
   heading.textContent=(q.qualifying?'Отбор · ':'')+q.title
   const item=q.question
   if(item){
    line(item.prompt)
    item.options.forEach((text,choice)=>{
     if(item.choice===null)line(text,()=>tournament('quiz/answer',{id:q.id,pos:item.pos,choice}))
     else if(item.choice===choice)line('Ответ принят · '+text)
    })
   }else line(q.total+' вопр. по '+q.seconds+' с. За участие '+q.participation+' RP, за верный ответ '+q.perHit+' RP. Бонусы за места: '+q.bonuses.join(' / ')+' RP.')
   const deadline=Date.now()+(item?.closesAt??q.startsAt)*1000-q.serverTime*1000-(Date.now()-start)/2
   timer=setInterval(()=>{
    const left=Math.max(0,Math.ceil((deadline-Date.now())/1000))
    info.textContent=(item?'Вопрос '+(item.pos+1)+' из '+q.total:'До старта')+' · '+left+' с'
    if(!left)tournament('quiz/result',{id:q.id})
   },250)
  }
 }catch(e){
  if(ticket!==screen)return
  info.textContent=e.message==='STALE_QUESTION'?'Время ответа истекло':'Проверь состояние раунда'
  line('Продолжить',()=>tournament())
 }
 line('Все турниры',tournaments)
 line('На ферму',()=>show())
 panel.lastChild.classList.add('desktop-return')
}
