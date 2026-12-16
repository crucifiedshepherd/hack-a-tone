import {topics} from './stats.js'
const questions = [
  ['Поле даёт 10 пшеницы в минуту. Сколько получится за 4 минуты?', ['14','40','30','50'],1],
  ['Сколько муки получится из 12 пшеницы при расходе 2 на партию?', ['6','8','12','24'],0],
  ['Склад вмещает 100 единиц, занято 85. Сколько ещё поместится?', ['5','10','15','25'],2],
  ['Что выгоднее продать при цене молока 8 и сыра 24?', ['2 молока','1 сыр','Одинаково','1 молоко'],1],
  ['Улучшение стоит 150 и приносит дополнительно 30 монет в минуту. Когда оно окупится?', ['2 минуты','3 минуты','4 минуты','5 минут'],3]
]
for(const [i,t] of [0,0,1,2,2].entries())questions[i].push(topics[t])
export const template={title:'Экономика фермы',questions,seconds:20,participation:10,perHit:10,bonuses:[40,20,10]}
export function settings(sql,id){
  const row=sql.prepare('SELECT config FROM round_config WHERE id=?').get(id)
  return row?JSON.parse(row.config):template
}
export function prepareQuiz(sql){
  sql.exec(`
    PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS round_config(id INTEGER PRIMARY KEY, config TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS drafts(id INTEGER PRIMARY KEY, config TEXT NOT NULL, revision INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS activity(player INTEGER PRIMARY KEY, seen INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS rounds(
      id INTEGER PRIMARY KEY, starts INTEGER NOT NULL, ends INTEGER NOT NULL, settled INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS responses(
      round INTEGER, player INTEGER, pos INTEGER, choice INTEGER, correct INTEGER,
      PRIMARY KEY(round,player,pos));
    CREATE TABLE IF NOT EXISTS rewards(
      round INTEGER, player INTEGER, correct INTEGER, rank INTEGER, bonus INTEGER, points INTEGER,
      PRIMARY KEY(round,player));
  `)
}
export function finishDue(sql,now){
  for(const row of sql.prepare('SELECT id FROM rounds WHERE settled=0 AND ends<=?').all(now))settle(sql,row.id)
}
function settle(sql,round){
  const cfg=settings(sql,round)
  const rows=sql.prepare(`SELECT player,sum(correct) AS hits FROM responses WHERE round=?
    GROUP BY player ORDER BY hits DESC`).all(round)
  let rank=0
  rows.forEach(({player,hits},i)=>{
    if(!i || rows[i-1].hits!==hits) rank=i+1
    const bonus=hits ? (cfg.bonuses[rank-1]??0) : 0
    const points=cfg.participation+cfg.perHit*hits+bonus
    sql.prepare('INSERT INTO rewards VALUES(?,?,?,?,?,?)').run(round,player,hits,rank,bonus,points)
    sql.prepare('UPDATE players SET points=points+? WHERE id=?').run(points,player)
  })
  sql.prepare('UPDATE rounds SET settled=1 WHERE id=?').run(round)
}
function processQuiz(sql,id,now,path,input){
  let r=sql.prepare('SELECT * FROM rounds WHERE ends>starts ORDER BY id DESC LIMIT 1').get()
  if(r && !r.settled && now>=r.ends){
    settle(sql,r.id)
    r.settled=1
  }
  const player=sql.prepare('SELECT id,university_id FROM players WHERE telegram_id=?').get(id)
  if(path==='/api/leaderboard'){
    const rows=sql.prepare(`SELECT id,points,rank() OVER (ORDER BY points DESC) AS rank
      FROM players WHERE university_id IS NOT NULL ORDER BY points DESC,id LIMIT 50`).all()
    return rows.map(row=>({...row,nickname:'Игрок '+row.id,me:row.id===player?.id}))
  }
  if(path.startsWith('/api/quiz') && !player?.university_id) return {error:'SELECT_UNIVERSITY'}
  if(path==='/api/quiz/start')return {error:'FORBIDDEN'}
  if(player && (path.startsWith('/api/quiz')||path==='/api/leaderboard'))sql.prepare('INSERT OR REPLACE INTO activity VALUES(?,?)').run(player.id,now)
  if(path==='/api/quiz/result'){
    r=sql.prepare('SELECT * FROM rounds WHERE id=?').get(Number.isSafeInteger(input?.id)?input.id:-1)
    if(!r) return {error:'UNKNOWN_ROUND'}
  }
  if(!r) return path==='/api/quiz/answer'?{error:'STALE_ROUND'}:null
  const {questions,seconds,title,participation,perHit,bonuses}=settings(sql,r.id)
  const pos=Math.floor((now-r.starts)/seconds)
  const status=r.settled?'finished':pos<0?'scheduled':'live'
  if(path==='/api/quiz/answer'){
    if(input?.id!==r.id || status!=='live' || input.pos!==pos) return {error:'STALE_QUESTION'}
    const choice=input.choice
    if(!Number.isInteger(choice)||choice<0||choice>3) return {error:'INVALID_CHOICE'}
    const saved=sql.prepare('INSERT OR IGNORE INTO responses VALUES(?,?,?,?,?)')
      .run(r.id,player.id,pos,choice,Number(choice===questions[pos][2]))
    if(!saved.changes) return {error:'STALE_ANSWER'}
  }
  const q={id:r.id,title,seconds,participation,perHit,bonuses,serverTime:now,startsAt:r.starts,endsAt:r.ends,status,total:questions.length}
  if(status==='live'){
    const [prompt,options]=questions[pos]
    const answer=sql.prepare('SELECT choice FROM responses WHERE round=? AND player=? AND pos=?').get(r.id,player?.id??0,pos)
    q.question={pos,prompt,options,choice:answer?.choice??null,closesAt:r.starts+(pos+1)*seconds}
  }
  if(r.settled) q.result=sql.prepare('SELECT correct,rank,bonus,points FROM rewards WHERE round=? AND player=?').get(r.id,player?.id??0)??null
  return q
}
export function quiz(sql,...args){
  sql.exec('BEGIN IMMEDIATE')
  try{
    const result=processQuiz(sql,...args)
    sql.exec('COMMIT')
    return result
  }catch(e){
    sql.exec('ROLLBACK')
    throw e
  }
}
