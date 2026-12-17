function renderProfile(s){
 const {player:p,farm:f,stats:t}=s
 heading.textContent='Профиль'
 const user=demo?null:app?.initDataUnsafe?.user
 const identity=block(user?.username?'@'+user.username:user?.first_name||p.nickname)
 identity.className='identity'
 const avatar=document.createElement('span')
 avatar.className='avatar'
 avatar.textContent=(user?.first_name||p.nickname).slice(0,1).toUpperCase()
 if(user?.photo_url?.startsWith('https://')){
  const img=new Image()
  img.alt=''
  img.referrerPolicy='no-referrer'
  img.onload=()=>avatar.replaceChildren(img)
  img.src=user.photo_url
 }
 identity.prepend(avatar)
 const caption=document.createElement('small')
 const describe=()=>caption.textContent=[s.details.name,s.details.studyGroup].filter(Boolean).join(' · ')||'Имя и группа не указаны'
 describe()
 const editor=document.createElement('details')
 editor.innerHTML='<summary>Изменить профиль</summary><form><label>Имя и фамилия<input name="fullName" maxlength="80" autocomplete="name"></label><label>Учебная группа<input name="studyGroup" maxlength="32" placeholder="Например, ПИ-25"></label><small>Оба поля необязательны. В рейтинге останется игровой ник.</small><button class="primary">Сохранить</button></form>'
 const form=editor.querySelector('form'),save=form.querySelector('button')
 form.elements.fullName.value=s.details.name
 form.elements.studyGroup.value=s.details.studyGroup
 const message=document.createElement('small')
 message.setAttribute('role','status')
 form.onsubmit=async e=>{
  e.preventDefault()
  save.disabled=true
  message.textContent='Сохраняем…'
  try{
   s.details=await api('profile/details',{name:form.elements.fullName.value,studyGroup:form.elements.studyGroup.value})
   describe()
   editor.open=false
   message.textContent='Сохранено'
  }catch{message.textContent='Не удалось сохранить. Проверь данные и попробуй ещё раз.'}
  finally{save.disabled=false}
 }
 const points=document.createElement('strong')
 points.className='profile-points'
 points.textContent='Рейтинг · '+p.points+' RP'
 graphics.icon(points,'extras','podium')
 identity.append(caption,points,editor,message)
 const profile=block(s.universities.find(u=>u.id===p.universityId)?.name||'Профиль')
 row(profile,'Личное место','№ '+p.rank)
 row(profile,'Главный дом · ур. '+f.buildings.find(b=>b.kind==='office').level,'Земля '+f.landSize+'×'+f.landSize)
 line('Как играть',guide)
 line('Моя команда',()=>teamPage())
 line('Развитие и награды',()=>show('state',{},5))
 if(!t.played){
  note(block('Личные квизы'),'После первого квиза здесь появятся результаты и точность по темам.')
  return
 }
 const stats=block('Личные квизы')
 row(stats,'Участие / пройдены полностью',t.played+' / '+t.completed)
 row(stats,'Победы',t.wins)
 row(stats,'Точность',t.accuracy===null?'—':t.accuracy+'% · '+t.correct+' из '+t.answered)
 const skills=block('Точность по темам')
 note(skills,'Доля верных ответов по темам завершённых квизов. Пропуски не учитываются.')
 if(!t.skills.length)row(skills,'Пока нет ответов с указанной темой','')
 for(const a of t.skills){
  row(skills,a.topic,a.score+'% · '+a.correct+' из '+a.answered)
  const bar=document.createElement('progress')
  bar.max=100;bar.value=a.score;bar.setAttribute('aria-label',a.topic)
  skills.append(bar)
 }
 const history=block('История турниров')
 if(!t.played)note(history,'Результаты появятся после первого квиза.')
 for(const r of t.history){
  row(history,r.title,'+'+r.points+' RP')
  note(history,new Date(r.ends*1000).toLocaleDateString('ru-RU')+' · место '+r.rank+' · верно '+r.correct+' из '+r.total+' · пропущено '+(r.total-r.answered))
 }
}
