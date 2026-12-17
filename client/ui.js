function line(text,action){
 const el=document.createElement(action?'button':'p')
 el.textContent=text
 if(action)el.onclick=action
 const art={'Открыть турниры':'trophy','Моя команда':'team-case','Развитие и награды':'gift','Кейс-турниры':'team-case','Обновить расписание':'clock','На ферму':'signpost'}[text]
 if(art&&action){el.className='link';graphics.icon(el,'extras',art)}
 panel.append(el)
}
const heading=document.querySelector('h1')
let timer,screen=0,observer,camera={x:0,y:0,z:Math.min(2.4,Math.max(1.15,innerWidth/300),innerHeight/320)}
// Only replay read-only views. Never repeat a sale, reward or submission.
const trail=[]
const back=document.querySelector('#returnFarm')
function rememberView(key,open){
 const index=trail.findIndex(view=>view.key===key)
 if(index>=0)trail.length=index
 trail.push({key,open})
 document.body.classList.toggle('main-tab',[0,1,4,'tournaments','ratings'].includes(key))
 back.textContent=trail.length>2?'‹ Назад':'‹ На ферму'
}
function coinWord(value){
 return ({one:"монету",few:"монеты"})[new Intl.PluralRules("ru").select(value)]||"монет"
}
function promptPlayer(title,lines,action,accept){
 const dialog=document.createElement('dialog')
 dialog.className='farm-dialog'
 dialog.setAttribute('aria-labelledby','dialogTitle')
 dialog.innerHTML='<h2 id="dialogTitle"></h2>'
 dialog.firstChild.textContent=title
 for(const text of lines){
  const p=document.createElement('p')
  p.textContent=text
  dialog.append(p)
 }
 function choice(text,primary){
  const button=document.createElement('button')
  button.textContent=text
  if(primary)button.className='primary'
  button.onclick=()=>{
   dialog.close()
   if(primary)accept?.()
  }
  dialog.append(button)
 }
 if(accept)choice('Отмена',false)
 choice(action,true)
 dialog.onclose=()=>dialog.remove()
 document.body.append(dialog)
 dialog.showModal()
}
function guide(){
 promptPlayer('Первые шаги',[
  'Перетаскивай карту пальцем или мышью. Нажми на здание, чтобы узнать, что оно производит.',
  'Поле даёт пшеницу каждый цикл. Когда склад заполнится, нажми на ящик и продай часть урожая.',
  'Открой «Построить», выбери здание и укажи свободное место. «Отмена» вернёт тебя к списку.'
 ],'Понятно')
}
function reset(title,ticket=++screen){
 panel.inert=false
 info.replaceChildren()
 document.querySelector('.farm-dialog')?.close()
 window.scrollTo(0,0)
 document.querySelector("main").scrollTop=0
 observer?.disconnect()
 clearInterval(timer)
 info.className=''
 heading.textContent=title
 panel.replaceChildren()
 return ticket
}
function block(title){
 const card=document.createElement('article')
 const head=document.createElement('h2')
 head.textContent=title
 card.append(head)
 panel.append(card)
 return card
}
function row(card,label,value,me=false){
 const el=document.createElement('div')
 el.className='metric'+(me?' me':'')
 for(const v of [label,value]){
  const item=document.createElement('span')
  item.textContent=v
  el.append(item)
 }
 card.append(el)
}
function note(card,text){
 const p=document.createElement('small')
 p.textContent=text
 card.append(p)
}
