const app=window.Telegram?.WebApp, info=document.querySelector('#info'), panel=document.querySelector('section')
const demo=!!document.querySelector('meta[name="local-demo"]')
const demoQuery=demo&&new URLSearchParams(location.search).get('demo')==='2'?'?demo=2':''
if(demo)document.querySelector('header small').textContent+=' · ДЕМО '+(demoQuery?'2':'1')
app?.ready()
app?.expand?.()
async function api(name,input={}){
 const r=await fetch('/api/'+name+demoQuery,{method:'POST',headers:{'Content-Type':'application/json',...(demo?{}:{'X-Telegram-Init-Data':app.initData})},body:JSON.stringify(input)})
 if(!r.ok) throw Error((await r.json()).error)
 return r.json()
}
