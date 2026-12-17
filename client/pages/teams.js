let invite=(app?.initDataUnsafe?.start_param||new URLSearchParams(location.search).get('tgWebAppStartParam')||'').match(/^team_([a-f0-9]{32})$/)?.[1]
async function teamPage(action='team',input={}){
 rememberView('team',()=>teamPage())
 nav(4)
 document.body.dataset.tab='team'
 const ticket=reset('Моя команда')
 info.textContent='Загружаем состав…'
 try{
  const {team,members,limit,locked,preview}=await api(action,input)
  if(ticket!==screen)return
  info.textContent=locked?'Состав зафиксирован до окончания кейса':'Команда для кейсов · 2–'+limit+' человек'
  if(action==='team'&&input.code){
   if(preview){
    const card=block('Приглашение · '+preview.name)
    note(card,'В команде '+preview.size+' из '+limit)
    if(!team&&!locked&&preview.size<limit)line('Вступить в команду',()=>teamPage('team/join',input))
    else if(team)note(card,team.id===preview.id?'Вы уже в этой команде.':'Сначала выйдите из своей команды.')
    else if(preview.size>=limit)note(card,'Свободных мест нет.')
   }else line('Приглашение недействительно. Попросите капитана прислать новую ссылку.')
  }
  if(team){
   const card=block(team.name)
   row(card,'Командный счёт',team.points+' RP')
   for(const p of members)row(card,'Игрок '+p.id,p.id===team.captain?'Капитан':'Участник')
   if(team.link){
    const field=document.createElement('input')
    field.value=team.link;field.readOnly=true;field.onclick=()=>field.select()
    field.setAttribute('aria-label','Ссылка команды')
    panel.append(field)
    line('Пригласить в Telegram',()=>{
     const url='https://t.me/share/url?url='+encodeURIComponent(team.link)+'&text='+encodeURIComponent('Вступай в команду «'+team.name+'»')
     if(app?.openTelegramLink)app.openTelegramLink(url)
     else window.open(url,'_blank','noopener')
    })
    line('Заменить ссылку',()=>{if(confirm('Старая ссылка перестанет работать. Заменить?'))teamPage('team/rotate')})
   }
   line('Обновить состав',()=>teamPage())
   if(!locked)line('Выйти из команды',()=>{if(confirm(team.size===1?'Команда будет закрыта. Выйти?':'Выйти из команды?'))teamPage('team/leave',{id:team.id})})
  }else if(!locked){
   const field=document.createElement('input')
   field.placeholder='Название команды';field.maxLength=32
   const create=block('Новая команда')
   field.setAttribute('aria-label',field.placeholder)
   create.append(field)
   line('Создать команду',()=>teamPage('team/create',{name:field.value}))
   create.append(panel.lastChild)
   const join=block('Вступить по приглашению')
   const link=document.createElement('input')
   link.placeholder='Ссылка от капитана'
   link.setAttribute('aria-label',link.placeholder)
   join.append(link)
   line('Проверить приглашение',()=>teamPage('team',{code:link.value.trim()}))
   join.append(panel.lastChild)
  }
 }catch(e){
  if(ticket!==screen)return
  info.textContent=({INVALID_NAME:'Введите от 2 до 32 букв, цифр, пробелов или дефисов',NAME_TAKEN:'Это название уже занято',ROSTER_LOCKED:'Раунд уже начался',TEAM_FULL:'Команда заполнена',BAD_INVITE:'Ссылка устарела'})[e.message]||'Проверьте состав команды'
  line('Вернуться к команде',()=>teamPage())
 }
 line('Открыть турниры',tournaments)
}
