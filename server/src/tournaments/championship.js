import { balance } from '../../../shared/balance.js'

// Season boundaries and event quotas use the same Moscow calendar as the farm.
const offset = 3 * 3600
const date = seconds => new Date((seconds + offset) * 1000)
const month = seconds => date(seconds).getUTCMonth() + 1
export function seasonAt(now) {
  const year = date(now).getUTCFullYear()
  const seasons = [year - 1, year, year + 1].flatMap(y =>
    balance.seasons.map(([first, last, name]) => ({
      title: name + ' ' + y,
      starts: Date.UTC(y, first - 1, 1) / 1000 - offset,
      ends: Date.UTC(y, last, 1) / 1000 - offset
    })))
  const current = seasons.findLast(s => s.starts <= now)
  return { ...current, active: now < current.ends, next: seasons.find(s => s.starts > now).starts }
}

export function checkSlot(sql, kind, starts, ends) {
  const season = seasonAt(starts)
  if (!season.active || ends > season.ends) return 'OUT_OF_SEASON'
  if (kind === 'case') {
    const taken = sql.prepare("SELECT starts FROM cases WHERE mode='solo' AND starts>=? AND starts<? AND json_extract(task,'$.qualifying')=1")
      .all(season.starts,season.ends).some(row => month(row.starts) === month(starts))
    return taken ? 'MONTH_FULL' : null
  }
  const midnight = Math.floor((starts + offset) / 86400) * 86400 - offset
  const monday = midnight - (date(starts).getUTCDay()+6)%7 * 86400
  const { n } = sql.prepare(`SELECT count(*) n FROM rounds r JOIN round_config c ON c.id=r.id
    WHERE r.ends>r.starts AND r.starts>=? AND r.starts<? AND json_extract(c.config,'$.qualifying')=1`)
    .get(monday, monday + 7*86400)
  return n >= balance.championship.perWeek ? 'WEEK_FULL' : null
}

export function score(kind, hits, total) {
  const rule = balance.championship[kind]
  return Math.round(rule.max * (hits / total) ** rule.power)
}

// A projection of immutable results. No awards or updates to players.points here.
export function championship(sql, now, player = null) {
  const season = seasonAt(now)
  const rules = balance.championship
  const players = new Map()
  function record(id) {
    if (!players.has(id)) players.set(id, { id, cases: [], quizzes: [] })
    return players.get(id)
  }
  const end = Math.min(now, season.ends)
  const quizzes = sql.prepare(`SELECT w.player, w.correct, r.id, r.starts,
      json_array_length(c.config,'$.questions') total, json_extract(c.config,'$.title') title
    FROM rounds r JOIN round_config c ON c.id=r.id JOIN rewards w ON w.round=r.id
    WHERE r.settled=1 AND r.ends>r.starts AND r.starts>=? AND r.ends<=?
      AND json_extract(c.config,'$.qualifying')=1`).all(season.starts,end)
  for(const {player,correct,total,id,title} of quizzes)
    record(player).quizzes.push({id,title,correct,total,rp:score('quiz',correct,total)})
  const cases = sql.prepare(`SELECT p.author, c.id, c.title, c.starts,
      json_extract(p.data,'$.passed') passed, json_extract(p.data,'$.total') total
    FROM cases c JOIN plans p ON c.id=p.event
    WHERE c.mode='solo' AND p.team IS NULL AND c.starts>=? AND c.ends<=?
      AND p.submitted>=c.starts AND p.submitted<c.ends AND p.submitted<=?
      AND json_extract(c.task,'$.qualifying')=1`).all(season.starts,season.ends,now)
  for(const {author,id,title,starts,passed,total} of cases)
    record(author).cases.push({id,title,month:month(starts),passed,total,rp:score('case',passed,total)})
  const sum = rows => rows.reduce((a,b)=>a+b.rp,0)
  const table = [...players.values()].map(p=>{
    p.quizzes.sort((a,b)=>b.rp-a.rp || a.id-b.id)
    p.cases.sort((a,b)=>a.month-b.month)
    const quizRP=sum(p.quizzes.slice(0,rules.best))
    const caseRP=sum(p.cases)
    const total=quizRP+caseRP
    return {id:p.id,quizRP,caseRP,total,qualified:total>=rules.threshold}
  }).sort((a,b)=>b.total-a.total || b.caseRP-a.caseRP || a.id-b.id)
  table.forEach((row,i)=>{
    const prev=table[i-1]
    row.rank=prev && prev.total===row.total && prev.caseRP===row.caseRP ? prev.rank : i+1
  })
  const summary={season,rules,participants:table.length,qualified:table.filter(r=>r.qualified).length}
  if(player===null) return {...summary,table}
  const own=table.find(r=>r.id===player) ?? {id:player,rank:null,caseRP:0,quizRP:0,total:0,qualified:false}
  return {...summary,me:{...record(player),...own},table:table.slice(0,50)}
}
