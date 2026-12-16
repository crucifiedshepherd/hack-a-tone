export const topics=['Базы данных','Алгоритмы','Веб-технологии','Тестирование','Архитектура ПО','Производство','Управление запасами','Экономика','Управление рисками','Финансовая грамотность']

// Only settled rounds can affect personal statistics. Never expose the answer key.
export function statistics(sql,player){
  const rows=sql.prepare(`SELECT w.round,w.correct,w.rank,w.points,w.bonus,r.ends,c.config,
    group_concat(a.pos) positions FROM rewards w
    JOIN rounds r ON r.id=w.round AND r.settled=1
    JOIN responses a ON a.round=w.round AND a.player=w.player
    LEFT JOIN round_config c ON c.id=w.round
    WHERE w.player=? GROUP BY w.round ORDER BY r.ends DESC,w.round DESC`).all(player)
  const skills=new Map()
  const answers=sql.prepare('SELECT pos,correct FROM responses WHERE player=? AND round=?')
  let answered=0,correct=0,completed=0,wins=0
  const history=rows.map(({round,correct:hits,rank,points,bonus,ends,config,positions})=>{
    const cfg=config?JSON.parse(config):null
    const total=cfg?.questions.length??5
    const count=positions.split(',').length
    answered+=count
    correct+=hits
    if(count===total)completed++
    if(rank===1&&hits>0)wins++
    if(cfg)for(const a of answers.all(player,round)){
      const topic=cfg.questions[a.pos]?.[3]
      if(!topics.includes(topic))continue
      const item=skills.get(topic)??{topic,correct:0,answered:0}
      item.answered++
      item.correct+=a.correct
      skills.set(topic,item)
    }
    return {round,title:cfg?.title??'Экономика фермы',ends,total,answered:count,correct:hits,rank,points,bonus}
  })
  return {played:history.length,completed,wins,answered,correct,
    accuracy:answered?Math.round(correct*100/answered):null,
    skills:[...skills.values()].map(s=>({...s,score:Math.round(s.correct*100/s.answered)})),history}
}

export function schoolBoard(sql,universities,mine){
  const totals=sql.prepare('SELECT university_id id,count(*) students,sum(points) points FROM players GROUP BY university_id').all()
  const rows=universities.filter(u=>u.id!==4).map(u=>{
    const t=totals.find(row=>row.id===u.id)
    return {...u,students:t?.students??0,points:t?.points??0,me:u.id===mine}
  }).filter(r=>r.students>0).sort((a,b)=>b.points-a.points||a.id-b.id)
  let rank=0
  return rows.map((r,i)=>{
    if(!i||r.points!==rows[i-1].points)rank=i+1
    return {...r,rank}
  })
}
