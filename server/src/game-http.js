import {openDatabase} from './database.js'
import {handle,routes,responseStatus} from './api.js'
import {createServer} from 'node:http'
import {gameFiles} from './static.js'
import {identity} from './auth.js'
import {universities} from './game/profile.js'

export function gameServer({file, botId, publicKey, clock = () => Math.floor(Date.now()/1000)}) {
  const serve=gameFiles()
  const db = openDatabase(file)
  const server=createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    if(req.method==='GET') return serve(req,res)
    const reply=(status,data)=>{
      res.writeHead(status,{'Content-Type':'application/json'})
      res.end(JSON.stringify(data))
    }
    if(req.method!=='POST'||!routes.includes(req.url))
      return reply(404,{error:'NOT_FOUND'})
    const now=clock()
    const id=identity(req.headers['x-telegram-init-data'],botId,now,publicKey)
    if(!id) return reply(401,{error:'UNAUTHORIZED'})
    if(req.url==='/api/universities') return reply(200,universities)
    try {
      let body=''
      req.setEncoding('utf8')
      for await(const part of req){
        body+=part
        if(body.length>4096) return reply(413,{error:'TOO_LARGE'})
      }
      const state=await handle(db,id,clock(),req.url,JSON.parse(body||'{}'))
      reply(responseStatus(state),state)
    } catch (e) {
      reply(e instanceof SyntaxError ? 400 : 500,{error:'REQUEST_FAILED'})
    }
  })
  server.once('close', () => db.sql.close())
  return server
}
