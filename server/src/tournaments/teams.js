import {randomBytes} from 'node:crypto'

export const limit=5
export function prepareTeams(sql){
 sql.exec(`
 CREATE TABLE IF NOT EXISTS teams(
   id INTEGER PRIMARY KEY,name TEXT NOT NULL,slug TEXT UNIQUE,invite TEXT UNIQUE,captain INTEGER, archived INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS members(player INTEGER PRIMARY KEY,team INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS members_team ON members(team);

 CREATE TABLE IF NOT EXISTS team_rewards(event INTEGER,team INTEGER,points INTEGER,PRIMARY KEY(event,team));
 `)
}
export function membership(sql,player){
 return sql.prepare(`SELECT t.id,t.name,t.captain,t.invite,
   (SELECT count(*) FROM members WHERE team=t.id) size FROM members m
   JOIN teams t ON t.id=m.team WHERE m.player=?`).get(player)
}
export function teamBoard(sql,player){
 const team=membership(sql,player)?.id
 return sql.prepare(`WITH scores AS (
   SELECT t.id,t.name,coalesce(sum(w.points),0) points,
   (SELECT count(*) FROM members WHERE team=t.id) size
   FROM teams t LEFT JOIN team_rewards w ON t.id=w.team
   WHERE archived=0 GROUP BY t.id)
   SELECT *,rank() OVER (ORDER BY points DESC) rank FROM scores ORDER BY points DESC,id`)
   .all().map(row=>({...row,me:row.id===team}))
}
const token=()=>randomBytes(16).toString('hex')
export function manage(sql,player,path,input,locked,now){
 const mine=membership(sql,player)
 const code=typeof input?.code==='string'?input.code.trim().split('startapp=team_').at(-1):''
 const target=/^[a-f0-9]{32}$/.test(code)?sql.prepare(`SELECT id,name,
   (SELECT count(*) FROM members WHERE team=t.id) size FROM teams t WHERE invite=? AND archived=0`).get(code):null
 if(locked && !['/api/team','/api/team/rotate'].includes(path))return {error:'ROSTER_LOCKED'}
 if(path==='/api/team/create'){
   if(mine)return {error:'ALREADY_MEMBER'}
   const name=typeof input?.name==='string'?input.name.normalize('NFKC').trim().replace(/\s+/gu,' '):''
   if(!/^[\p{L}\p{N} _-]{2,32}$/u.test(name))return {error:'INVALID_NAME'}
   const row=sql.prepare('INSERT OR IGNORE INTO teams(name,slug,invite,captain) VALUES(?,?,?,?) RETURNING id')
     .get(name,name.toLowerCase(),token(),player)
   if(!row)return {error:'NAME_TAKEN'}
   sql.prepare('INSERT INTO members VALUES(?,?)').run(player,row.id)
 }else if(path==='/api/team/join'){
   if(!target)return {error:'BAD_INVITE'}
   if(mine && mine.id!==target.id)return {error:'ALREADY_MEMBER'}
   if(!mine){
     if(sql.prepare('SELECT 1 FROM plans JOIN cases ON plans.event=cases.id WHERE plans.team=? AND cases.ends>?').get(target.id,now))return {error:'ROSTER_LOCKED'}
     if(target.size>=limit)return {error:'TEAM_FULL'}
     sql.prepare('INSERT INTO members VALUES(?,?)').run(player,target.id)
   }
 }else if(path==='/api/team/rotate'){
   if(mine?.captain!==player)return {error:'CAPTAIN_ONLY'}
   sql.prepare('UPDATE teams SET invite=? WHERE id=?').run(token(),mine.id)
 }else if(path==='/api/team/leave'){
   if(!mine||input?.id!==mine.id)return {error:'STALE_TEAM'}
   sql.prepare('DELETE FROM members WHERE player=?').run(player)
   if(mine.captain===player){
     const next=sql.prepare('SELECT player FROM members WHERE team=? ORDER BY player LIMIT 1').get(mine.id)
     if(next)sql.prepare('UPDATE teams SET captain=?,invite=? WHERE id=?').run(next.player,token(),mine.id)
     else sql.prepare('UPDATE teams SET archived=1,invite=NULL,slug=NULL WHERE id=?').run(mine.id)
   }
 }
 const team=membership(sql,player)
 const members=team?sql.prepare('SELECT player id FROM members WHERE team=? ORDER BY player').all(team.id):[]
 if(team){
   team.isCaptain=team.captain===player
   if(team.isCaptain)team.link='https://t.me/rshb_play_bot?startapp=team_'+team.invite
   delete team.invite
   team.points=sql.prepare('SELECT coalesce(sum(points),0) points FROM team_rewards WHERE team=?').get(team.id).points
 }
 return {team:team??null,members,limit,locked,preview:path==='/api/team'&&code?target??null:null}
}
