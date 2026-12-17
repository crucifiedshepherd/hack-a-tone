import test from 'node:test'
import assert from 'node:assert/strict'
import {Script} from 'node:vm'
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join, sep} from 'node:path'
import {pathToFileURL} from 'node:url'
import {databaseFile} from '../src/config.js'
import {gameFiles} from '../src/static.js'

test('existing and new installations keep the game and demo databases separate', t=>{
  const dir=mkdtempSync(join(tmpdir(),'farm-layout-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const root=pathToFileURL(dir+sep)
  for(const [demo,name] of [[true,'local.sqlite'],[false,'players.sqlite']]){
    const current=new URL('data/'+name,root)
    const legacy=new URL(name,root)
    assert.equal(databaseFile(demo,root).href,current.href)
    writeFileSync(legacy,'old')
    assert.equal(databaseFile(demo,root).href,legacy.href)
    writeFileSync(current,'new')
    assert.throws(()=>databaseFile(demo,root),/две базы/)
  }
})

test('all classic browser scripts are served and parse together',()=>{
  const serve=gameFiles()
  function get(url){
    let body
    serve({url},{setHeader(){},writeHead(status){assert.equal(status,200,url)},end(data){body=String(data)}})
    return body
  }
  const sources=[...get('/').matchAll(/<script src="(\/[^"]+)"/g)].map(m=>m[1])
  assert.ok(sources.includes('/app.js'))
  new Script(sources.map(get).join('\n;\n'))
})
