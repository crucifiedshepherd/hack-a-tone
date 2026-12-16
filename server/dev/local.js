import {gameFiles} from '../mac/public.js'
import {prepareQuiz} from '../mac/quiz.js'
import {handle,routes,responseStatus} from '../mac/actions.js'
// Local test accounts only. This file is outside the deployed tgcloud directory.
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import {universities} from '../tgcloud/lib/profile.js'

const serve = gameFiles({ demo: true })
const sql = new DatabaseSync(new URL('../local.sqlite', import.meta.url))
sql.exec('CREATE TABLE IF NOT EXISTS players(id INTEGER PRIMARY KEY AUTOINCREMENT, telegram_id INTEGER UNIQUE NOT NULL, university_id INTEGER, farm TEXT NOT NULL, points INTEGER NOT NULL DEFAULT 0)')
prepareQuiz(sql)
const db = {
  sql,
  get: (query, params) => sql.prepare(query).get(params),
  run: (query, params) => sql.prepare(query).run(params)
}
createServer(async (req, res) => {
  res.setHeader('Content-Type','application/json')
  const send = (status, obj) => { res.writeHead(status); res.end(JSON.stringify(obj)) }
  if (req.headers.host !== '127.0.0.1:8787') return send(403,{error:'HOST'})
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
}).listen(8787,'127.0.0.1',()=>console.log('Local demo http://127.0.0.1:8787/api/state'))
