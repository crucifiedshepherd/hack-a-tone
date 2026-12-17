import {checkSlot} from './championship.js'
import {prepareTeams,manage,membership} from './teams.js'

export function prepareCases(sql){
 prepareTeams(sql)
 sql.exec(`
 CREATE TABLE IF NOT EXISTS cases(id INTEGER PRIMARY KEY, title TEXT NOT NULL, mode TEXT NOT NULL,
   task TEXT NOT NULL, maxRP INTEGER NOT NULL, starts INTEGER NOT NULL, ends INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS plans(id INTEGER PRIMARY KEY,event INTEGER,team INTEGER,author INTEGER,
   data TEXT NOT NULL,points INTEGER,submitted INTEGER,UNIQUE(event,team));
 CREATE TABLE IF NOT EXISTS entrants(event INTEGER,player INTEGER,plan INTEGER,PRIMARY KEY(event,player));
 `)
}

export const example={
 title:'IT-поддержка · Приоритет заявок',
 description:'Помогите службе поддержки распределить заявки. Если затронуто не менее 100 пользователей, приоритет критический. Из остальных высокий приоритет получают заявки, ожидающие от 30 минут. Остальные — обычные.',
 fields:['Пользователи','Минуты ожидания'],labels:['Критический','Высокий','Обычный'],
 examples:[[150,5,0],[4,60,1],[9,3,2]],
 hidden:[[100,0,0],[99,30,1],[99,29,2],[101,45,0],[1,30,1],[7,0,2]]
}
function validTask(t){
 const text=(x,len)=>typeof x==='string'&&x.trim()&&x.length<=len
 const names=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(x=>text(x,45))&&new Set(a).size===n
 const tests=a=>Array.isArray(a)&&a.length>0&&a.length<=50&&a.every(r=>Array.isArray(r)&&r.length===3&&
    r.every(Number.isSafeInteger)&&[0,1,2].includes(r[2]))
 if(!text(t?.description,1800)||!names(t.fields,2)||!names(t.labels,3)||!tests(t.examples)||!tests(t.hidden))return false
 const all=[...t.examples,...t.hidden]
 return new Set(all.map(([x,y])=>x+','+y)).size===all.length
}
const ops={'>=':(x,y)=>x>=y,'<=':(x,y)=>x<=y,'=':(x,y)=>x===y,'>':(x,y)=>x>y,'<':(x,y)=>x<y}
export function evaluate(task,maxRP,{rules,fallback},preview=false){
 const label=v=>[0,1,2].includes(v)
 if(!label(fallback)||!Array.isArray(rules)||rules.length<1||rules.length>8||
   rules.some(r=>![0,1].includes(r?.field)||typeof r.op!=='string'||!Object.hasOwn(ops,r.op)||
     !Number.isSafeInteger(r.value)||!label(r.label)))return {error:'BAD_RULES'}
 const run=([x,y,expected])=>{
   const match=rules.find(r=>ops[r.op]([x,y][r.field],r.value))
   const actual=match?.label??fallback
   return {x,y,actual,expected,pass:actual===expected}
 }
 const tests=task.examples.map(run)
 if(preview)return {tests}
 const total=tests.length+task.hidden.length
 const passed=tests.filter(t=>t.pass).length+task.hidden.filter(t=>run(t).pass).length
 return {tests,total,passed,points:Math.floor(maxRP*passed/total)}
}
export function caseResults(sql,event){
 return sql.prepare(`SELECT p.points,t.name,p.author,p.data,rank() OVER(ORDER BY p.points DESC) rank
 FROM plans p LEFT JOIN teams t ON p.team=t.id WHERE p.event=? ORDER BY p.points DESC,p.id`).all(event)
 .map(({data,...r})=>({...r,plan:JSON.parse(data)}))
}
export function publishCase(sql,now,a){
 const {mode,task,maxRP,minutes}=a
 const title=typeof a.title==='string'?a.title.trim():''
 if(!title||title.length>80||!['solo','team'].includes(mode)||![maxRP,minutes].every(Number.isInteger)||
    !validTask(task)||maxRP<1||maxRP>1000||minutes<1||minutes>1440)return {error:'INVALID_CASE'}
 if(a.qualifying===true){
   if(mode!=='solo')return {error:'SOLO_ONLY'}
   const error=checkSlot(sql,'case',now,now+60*minutes)
   if(error)return {error}
 }
 return sql.prepare('INSERT INTO cases(title,mode,task,maxRP,starts,ends) VALUES(?,?,?,?,?,?) RETURNING id')
   .get(title,mode,JSON.stringify({...task,qualifying:a.qualifying===true}),maxRP,now,now+60*minutes)
}

function dispatch(sql,user,now,path,input){
 const p=sql.prepare('SELECT id,university_id FROM players WHERE telegram_id=?').get(user)
 if(!p?.university_id)return {error:'SELECT_UNIVERSITY'}
 const team=membership(sql,p.id)
 const locked=!!(team&&sql.prepare(`SELECT 1 FROM plans JOIN cases ON plans.event=cases.id
   WHERE plans.team=? AND cases.ends>?`).get(team.id,now))
 if(path.startsWith('/api/team'))return manage(sql,p.id,path,input,locked,now)
 if(path==='/api/cases/submit'||path==='/api/cases/try'){
   const event=Number.isSafeInteger(input?.id)&&sql.prepare('SELECT * FROM cases WHERE id=?').get(input.id)
   if(!event||now<event.starts||now>=event.ends)return {error:'CASE_CLOSED'}
   const task=JSON.parse(event.task)
   if(path==='/api/cases/try')return evaluate(task,event.maxRP,input,true)
   const group=event.mode==='team'
   if(group&&(!team||team.size<2))return {error:'TEAM_REQUIRED'}
   if(group&&team.captain!==p.id)return {error:'CAPTAIN_ONLY'}
   const roster=group?sql.prepare('SELECT player FROM members WHERE team=?').all(team.id).map(r=>r.player):[p.id]
   const exists=sql.prepare('SELECT 1 FROM entrants WHERE event=? AND player=?')
   if(roster.some(id=>exists.get(event.id,id)))return {error:'ALREADY_SUBMITTED'}
   const plan=evaluate(task,event.maxRP,input)
   if(plan.error)return plan
   const {id}=sql.prepare('INSERT INTO plans(event,team,author,data,points,submitted) VALUES(?,?,?,?,?,?) RETURNING id')
     .get(event.id,group?team.id:null,p.id,JSON.stringify(plan),plan.points,now)
   for(const member of roster)sql.prepare('INSERT INTO entrants VALUES(?,?,?)').run(event.id,member,id)
   if(group)sql.prepare('INSERT INTO team_rewards VALUES(?,?,?)').run(event.id,team.id,plan.points)
   else sql.prepare('UPDATE players SET points=points+? WHERE id=?').run(plan.points,p.id)
 }
 const events=sql.prepare('SELECT * FROM cases ORDER BY id DESC').all().map(e=>{
   const own=sql.prepare('SELECT data FROM entrants e JOIN plans p ON p.id=e.plan WHERE e.event=? AND e.player=?').get(e.id,p.id)
   const results=caseResults(sql,e.id).map(({plan,...entry})=>entry)
   const {description,fields,labels,examples,qualifying}=JSON.parse(e.task)
   return {...e,qualifying:qualifying===true,task:{description,fields,labels,examples},closed:now>=e.ends,plan:own?JSON.parse(own.data):null,results}
 })
 return {events,team:team?{name:team.name,size:team.size,captain:team.captain===p.id}:null}
}
export function competition(sql,...args){
 sql.exec('BEGIN IMMEDIATE')
 try{
  const result=dispatch(sql,...args)
  sql.exec('COMMIT')
  return result
 }catch(error){sql.exec('ROLLBACK');throw error}
}
