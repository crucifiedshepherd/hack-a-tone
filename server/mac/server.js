import {prepareQuiz} from '../mac/quiz.js'
import {handle,routes} from '../mac/actions.js'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {identity} from './auth.js'
import {universities} from '../tgcloud/lib/profile.js'

const botId = '9254790419'
const mapScript=readFileSync(new URL('./map.js',import.meta.url))
const page = readFileSync(new URL('./index.html',import.meta.url))
const sql = new DatabaseSync(new URL('../players.sqlite',import.meta.url))
sql.exec('CREATE TABLE IF NOT EXISTS players(id INTEGER PRIMARY KEY AUTOINCREMENT, telegram_id INTEGER UNIQUE NOT NULL, university_id INTEGER, farm TEXT NOT NULL, points INTEGER NOT NULL DEFAULT 0)')
prepareQuiz(sql)
const db = {
  sql,
  get:(query,args)=>sql.prepare(query).get(args),
  run:(query,args)=>sql.prepare(query).run(args)
}
createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  if(req.method==='GET' && req.url==='/map.js'){
    res.setHeader('Content-Type','text/javascript; charset=utf-8')
    return res.end(mapScript)
  }
  if(req.method==='GET' && req.url.split('?')[0]==='/'){
    res.setHeader('Content-Type','text/html; charset=utf-8')
    return res.end(page)
  }
  const reply=(status,data)=>{
    res.writeHead(status,{'Content-Type':'application/json'})
    res.end(JSON.stringify(data))
  }
  if(req.method!=='POST'||!routes.includes(req.url))
    return reply(404,{error:'NOT_FOUND'})
  const now=Math.floor(Date.now()/1000)
  const id=identity(req.headers['x-telegram-init-data'],botId,now)
  if(!id) return reply(401,{error:'UNAUTHORIZED'})
  if(req.url==='/api/universities') return reply(200,universities)
  try {
    let body=''
    req.setEncoding('utf8')
    for await(const part of req){
      body+=part
      if(body.length>4096) return reply(413,{error:'TOO_LARGE'})
    }
    const state=await handle(db,id,Math.floor(Date.now()/1000),req.url,JSON.parse(body||'{}'))
    reply(state.error?.startsWith('STALE_') ? 409 : state.error ? 400 : 200,state)
  } catch (e) {
    reply(e instanceof SyntaxError ? 400 : 500,{error:'REQUEST_FAILED'})
  }
}).listen(38764,'127.0.0.1',()=>console.log('Mini App on 127.0.0.1:38764'))
