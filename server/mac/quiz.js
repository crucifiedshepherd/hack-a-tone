const questions = [
  ['Поле даёт 10 пшеницы в минуту. Сколько получится за 4 минуты?', ['14','40','30','50'],1],
  ['Сколько муки получится из 12 пшеницы при расходе 2 на партию?', ['6','8','12','24'],0],
  ['Склад вмещает 100 единиц, занято 85. Сколько ещё поместится?', ['5','10','15','25'],2],
  ['Что выгоднее продать при цене молока 8 и сыра 24?', ['2 молока','1 сыр','Одинаково','1 молоко'],1],
  ['Улучшение стоит 150 и приносит дополнительно 30 монет в минуту. Когда оно окупится?', ['2 минуты','3 минуты','4 минуты','5 минут'],3]
]
const seconds=20
export function prepareQuiz(sql){
  sql.exec(`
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
function settle(sql,round){
  const rows=sql.prepare(`SELECT player,sum(correct) AS hits FROM responses WHERE round=?
    GROUP BY player ORDER BY hits DESC`).all(round)
  let rank=0
  rows.forEach(({player,hits},i)=>{
    if(!i || rows[i-1].hits!==hits) rank=i+1
    const bonus=hits ? ([0,40,20,10][rank]??0) : 0
    const points=10+10*hits+bonus
    sql.prepare('INSERT INTO rewards VALUES(?,?,?,?,?,?)').run(round,player,hits,rank,bonus,points)
    sql.prepare('UPDATE players SET points=points+? WHERE id=?').run(points,player)
  })
  sql.prepare('UPDATE rounds SET settled=1 WHERE id=?').run(round)
}
function processQuiz(sql,id,now,path,input){
  let r=sql.prepare('SELECT * FROM rounds ORDER BY id DESC LIMIT 1').get()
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
  if(path==='/api/quiz/start' && (!r || r.settled)){
    if((input?.previousId??null)!==(r?.id??null)) return {error:'STALE_ROUND'}
    const starts=now+10
    r=sql.prepare('INSERT INTO rounds(starts,ends) VALUES(?,?) RETURNING *').get(starts,starts+seconds*questions.length)
  }
  if(path==='/api/quiz/result'){
    r=sql.prepare('SELECT * FROM rounds WHERE id=?').get(Number.isSafeInteger(input?.id)?input.id:-1)
    if(!r) return {error:'UNKNOWN_ROUND'}
  }
  if(!r) return path==='/api/quiz/answer'?{error:'STALE_ROUND'}:null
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
  const q={id:r.id,serverTime:now,startsAt:r.starts,endsAt:r.ends,status,total:questions.length}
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
