import {openDatabase} from '../src/database.js'
import {databaseFile, demoPort} from '../src/config.js'
import {gameFiles} from '../src/static.js'
import {handle,routes,responseStatus} from '../src/api.js'
// Local test accounts only.
import { createServer } from 'node:http'
import {universities} from '../src/game/profile.js'

const serve = gameFiles({ demo: true })
const db = openDatabase(databaseFile(true))
createServer(async (req, res) => {
  res.setHeader('Content-Type','application/json')
  const send = (status, obj) => { res.writeHead(status); res.end(JSON.stringify(obj)) }
  if (req.headers.host !== '127.0.0.1:'+demoPort) return send(403,{error:'HOST'})
  if (req.method === 'GET') return serve(req, res)
  const origin = req.headers.origin
  if (origin && !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) return send(403,{error:'ORIGIN'})
  if (origin) res.setHeader('Access-Control-Allow-Origin',origin)
  res.setHeader('Access-Control-Allow-Headers','Content-Type')
  if (req.method === 'OPTIONS') return res.writeHead(204).end()
  if (req.method !== 'POST') return send(405,{error:'POST_ONLY'})
  const url = new URL(req.url,'http://127.0.0.1')
  if (url.pathname === '/api/universities') return send(200,universities)
  if (!routes.includes(url.pathname)) return send(404,{error:'UNKNOWN_ENDPOINT'})
  try {
    let body = ''
    req.setEncoding('utf8')
    for await (const chunk of req) {
      body += chunk
      if (body.length > 4096) return send(413,{error:'TOO_LARGE'})
    }
    const input = JSON.parse(body || '{}')
    const id = url.searchParams.get('demo') === '2' ? 2 : 1
    const state=await handle(db,id,Math.floor(Date.now()/1000),url.pathname,input)
    send(responseStatus(state),state)
  } catch (error) {
    send(error instanceof SyntaxError ? 400 : 500,{error:'LOCAL_ERROR'})
  }
}).listen(demoPort,'127.0.0.1',()=>console.log('Local demo http://127.0.0.1:'+demoPort+'/api/state'))
