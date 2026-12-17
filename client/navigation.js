const tabs=['Ферма','Рынок','Турниры','Рейтинг','Профиль']
const sections=document.querySelector('#sections')
function toggleSections(open){
 sections.setAttribute('aria-expanded',String(open))
 sections.textContent=open?'× Закрыть':'☰ Меню'
}
sections.onclick=()=>toggleSections(sections.getAttribute('aria-expanded')!=='true')
back.onclick=()=>{
 trail.pop()
 const previous=trail.at(-1)
 if(previous)previous.open()
 else show()
}
function nav(active){
 if(app?.isVersionAtLeast?.('7.7')){
  if(active===0)app.disableVerticalSwipes?.()
  else app.enableVerticalSwipes?.()
 }
 document.body.dataset.tab=active
 const bar=document.querySelector('nav')
 bar.replaceChildren()
 tabs.forEach((text,i)=>{
  const button=document.createElement('button')
  button.textContent=text
  graphics.icon(button,i===0?'buildings':'extras',['office-1','market-cart','trophy','podium','scarecrow'][i])
  if(i===active){button.className='active';button.setAttribute('aria-current','page')}
  button.onclick=()=>{trail.splice(1);return i===2?tournaments():i===3?tournament('leaderboard'):show('state',{},i)}
  bar.append(button)
 })
}
