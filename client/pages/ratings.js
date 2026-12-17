function championshipPage(c){
 const {me,rules,season}=c
 const date=t=>new Date(t*1000).toLocaleDateString('ru-RU',{timeZone:'Europe/Moscow'})
 info.textContent=season.active?'До '+date(season.ends-1)+' включительно':'Межсезонье · новый старт '+date(season.next)
 const panelScore=block(season.title+' · '+(me.qualified?'Отбор пройден':season.active?'Идёт отбор':'Итоги'))
 row(panelScore,'Сезонные RP',me.total+' / '+rules.threshold,true)
 const bar=document.createElement('progress')
 bar.max=rules.threshold;bar.value=me.total;bar.setAttribute('aria-label','Отбор на чемпионат')
 panelScore.append(bar)
 row(panelScore,'Кейсы',me.caseRP+' RP')
 row(panelScore,'Лучшие квизы',me.quizRP+' RP')
 row(panelScore,'Место',me.rank?'№ '+me.rank:'Пока нет результата')
 if(!me.qualified && season.active)note(panelScore,'До прохода ещё '+(rules.threshold-me.total)+' RP.')
 note(panelScore,'Один личный кейс в месяц до '+rules.case.max+' RP и лучшие '+rules.best+' квиза сезона до '+rules.quiz.max+' RP каждый. Учитываются только отмеченные задания. Общий рейтинг считается отдельно.')
 const detail=block('Мои результаты')
 for(const e of me.cases)row(detail,e.title+' · '+e.passed+'/'+e.total,e.rp+' RP')
 me.quizzes.forEach((q,i)=>row(detail,q.title+' · '+q.correct+'/'+q.total,q.rp+' RP'+(i>=rules.best?' · вне зачёта':'')))
 if(!me.rank)note(detail,'Здесь появятся сданные кейсы и завершённые квизы отбора.')
 const top=block('Топ сезона · прошли '+c.qualified+' из '+c.participants)
 for(const x of c.table)row(top,x.rank+'. Игрок '+x.id+(x.qualified?' ✓':''),x.total+' RP',x.id===me.id)
}
function ratings(data,index=0){
 rememberView('ratings',()=>tournament('leaderboard',{index}))
 const schools=index===1, teams=index===2
 panel.replaceChildren()
 info.textContent='Моё место — '+data.rank+' · '+data.points+' RP'
 const buttons=document.createElement('div')
 buttons.className='switch'
 for(const [i,title] of ['Игроки','Вузы','Команды','Отбор'].entries()){
  const b=document.createElement('button')
  b.textContent=title
  b.className=i===index?'selected':''
  b.onclick=()=>ratings(data,i)
  buttons.append(b)
 }
 panel.append(buttons)
 if(index===3)return championshipPage(data.championship)
 const card=block(teams?'Зачёт команд':schools?'Зачёт вузов':'Личный зачёт · топ 50')
 if(schools)note(card,'Сумма RP всех студентов вуза. Категория «Другой вуз» не участвует.')
 if(teams){
  note(card,'Очки командных кейсов учитываются отдельно от личного рейтинга.')
  line('Моя команда',()=>teamPage())
 line('Развитие и награды',()=>show('state',{},5))
 }
 const entries=teams?data.teams:schools?data.schools:data.personal
 if(!entries.length)row(card,'Пока нет участников','')
 for(const p of entries){
  const title=teams?p.name:schools?p.name+' · '+p.students+' уч.':p.nickname
  row(card,p.rank+'. '+title,p.points+' RP',p.me)
  if(p.rank<=3)graphics.icon(card.lastChild.firstChild,'items','medal-'+p.rank)
 }
}
