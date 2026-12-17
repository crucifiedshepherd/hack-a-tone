import {championship,checkSlot} from '../src/tournaments/championship.js'
import {publishCase,caseResults,example} from '../src/tournaments/cases.js'
import {schoolBoard} from '../src/tournaments/stats.js'
import {topics} from '../src/tournaments/stats.js'
import {template,settings,finishDue} from '../src/tournaments/quiz.js'
import {universities} from '../src/game/profile.js'

function valid(cfg){
  const text=(s,n)=>typeof s==='string' && !!s.trim() && s.length<=n
  const rp=n=>Number.isInteger(n)&&n>=0&&n<=1000
  return text(cfg?.title,80)&&Number.isInteger(cfg.seconds)&&cfg.seconds>=10&&cfg.seconds<=120&&
    rp(cfg.participation)&&rp(cfg.perHit)&&Array.isArray(cfg.bonuses)&&cfg.bonuses.length===3&&
    cfg.bonuses.every(rp)&&cfg.bonuses[0]>=cfg.bonuses[1]&&cfg.bonuses[1]>=cfg.bonuses[2]&&
    Array.isArray(cfg.questions)&&cfg.questions.length>0&&cfg.questions.length<=20&&
    cfg.questions.every(q=>Array.isArray(q)&&(q.length===3||(q.length===4&&(q[3]===''||topics.includes(q[3]))))&&text(q[0],250)&&
      Array.isArray(q[1])&&q[1].length===4&&q[1].every(v=>text(v,100))&&
      new Set(q[1].map(v=>v.trim().toLowerCase())).size===4&&
      Number.isInteger(q[2])&&q[2]>=0&&q[2]<=3)
}
function update(sql,now,a){
  if(a.action==='case')return publishCase(sql,now,a)
  if(a.action==='save'){
    if(!valid(a.config))return {error:'INVALID_FORM'}
    const data=JSON.stringify({...a.config,scheduledDate:typeof a.date==='string'?a.date.slice(0,16):''})
    if(a.id==null)return sql.prepare('INSERT INTO drafts(config,revision) VALUES(?,1) RETURNING id,revision').get(data)
    return sql.prepare('UPDATE drafts SET config=?,revision=revision+1 WHERE id=? AND revision=? RETURNING id,revision')
      .get(data,a.id,a.revision)??{error:'STALE'}
  }
  if(a.action==='publish'){
    const draft=sql.prepare('SELECT * FROM drafts WHERE id=? AND revision=?').get(a.id,a.revision)
    if(!draft)return {error:'STALE'}
    if(sql.prepare('SELECT id FROM rounds WHERE settled=0').get())return {error:'BUSY'}
    const starts=a.starts??now+10
    if(!Number.isSafeInteger(starts)||starts<=now||starts>now+31536000)return {error:'TIME'}
    const cfg=JSON.parse(draft.config)
    if(cfg.qualifying===true){
      const error=checkSlot(sql,'quiz',starts,starts+cfg.seconds*cfg.questions.length)
      if(error)return {error}
    }
    const {id}=sql.prepare('INSERT INTO rounds(starts,ends) VALUES(?,?) RETURNING id')
      .get(starts,starts+cfg.seconds*cfg.questions.length)
    sql.prepare('INSERT INTO round_config VALUES(?,?)').run(id,draft.config)
    sql.prepare('DELETE FROM drafts WHERE id=?').run(draft.id)
    return {id}
  }
  if(a.action==='cancel'){
    const r=sql.prepare('SELECT * FROM rounds WHERE id=? AND starts>?').get(a.id,now)
    if(!r)return {error:'STALE'}
    const cfg=settings(sql,r.id)
    sql.prepare('UPDATE rounds SET settled=1, ends=starts WHERE id=?').run(r.id)
    return sql.prepare('INSERT INTO drafts(config,revision) VALUES(?,1) RETURNING id').get(JSON.stringify(cfg))
  }
  if(a.action!=='overview')return {error:'UNKNOWN'}
  const rounds=sql.prepare('SELECT * FROM rounds WHERE ends>starts ORDER BY id DESC').all().map(r=>{
    const cfg=settings(sql,r.id)
    const rows=sql.prepare(`SELECT x.player,count(*) answered,sum(x.correct) hits,p.university_id university,
      w.points,w.rank FROM responses x JOIN players p ON p.id=x.player
      LEFT JOIN rewards w ON w.round=x.round AND w.player=x.player
      WHERE x.round=? GROUP BY x.player ORDER BY hits DESC,x.player`).all(r.id)
    return {...r,config:cfg,rows,completed:rows.filter(x=>x.answered===cfg.questions.length).length}
  })
  const stats=sql.prepare(`SELECT count(*) players,
    (SELECT count(*) FROM activity WHERE seen>=?) active,
    (SELECT count(DISTINCT player) FROM responses) participants FROM players`).get(now-86400)
  const schools=sql.prepare(`SELECT university_id id,count(*) players,
    sum(EXISTS(SELECT 1 FROM responses WHERE player=players.id)) participants
    FROM players WHERE university_id IS NOT NULL GROUP BY university_id`).all()
  const drafts=sql.prepare('SELECT * FROM drafts ORDER BY id DESC').all().map(d=>{const config=JSON.parse(d.config);return {...d,config,date:config.scheduledDate}})
  const events=sql.prepare("SELECT * FROM cases ORDER BY id DESC").all().map(e=>({...e,results:caseResults(sql,e.id)}))
  return {championship:championship(sql,now),example,events,now,topics,ranking:schoolBoard(sql,universities,null),stats,schools,universities,drafts,rounds,template}
}
export function organize(sql,now,input){
  sql.exec('BEGIN IMMEDIATE')
  try{
    finishDue(sql,now)
    const result=update(sql,now,input)
    sql.exec('COMMIT')
    return result
  }catch(error){
    sql.exec('ROLLBACK')
    throw error
  }
}
