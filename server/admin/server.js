import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {prepareQuiz} from '../src/tournaments/quiz.js'
import {organize} from './service.js'
import {adminPort,databaseFile} from '../src/config.js'

const host='127.0.0.1:'+adminPort
const html=readFileSync(new URL('./index.html',import.meta.url))
const sql=new DatabaseSync(databaseFile(process.argv.includes('--dev')))
if(!sql.prepare("SELECT name FROM sqlite_master WHERE name='players'").get())throw Error('Сначала запустите игровой сервер')
prepareQuiz(sql)
createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Frame-Options','DENY')
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'")
  if(req.headers.host!==host)return res.writeHead(403).end()
  if(req.method==='GET' && req.url==='/')return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(html)
  if(req.method!=='POST'||req.url!=='/manage'||req.headers.origin!=='http://'+host||
    req.headers['content-type']!=='application/json')return res.writeHead(403).end()
  try{
    let body=''
    req.setEncoding('utf8')
    for await(const part of req){
      body+=part
      if(body.length>64000)return res.writeHead(413).end()
    }
    const result=organize(sql,Math.floor(Date.now()/1000),JSON.parse(body))
    res.writeHead(result.error?400:200,{'Content-Type':'application/json'}).end(JSON.stringify(result))
  }catch{res.writeHead(400).end('{"error":"INVALID_FORM"}')}
}).listen(adminPort,'127.0.0.1',()=>console.log('http://'+host))
