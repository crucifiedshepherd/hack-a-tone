import test from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPairSync,sign} from 'node:crypto'
import {identity} from '../mac/auth.js'

test('Telegram signature binds app, user and time',()=>{
  const {publicKey,privateKey}=generateKeyPairSync('ed25519')
  const user=JSON.stringify({id:42,first_name:'Аня'})
  const msg='123:WebAppData\nauth_date=10000\nuser='+user
  const signature=sign(null,Buffer.from(msg),privateKey).toString('base64url')
  const raw=new URLSearchParams({user,auth_date:'10000',signature,hash:'ignored'}).toString()
  assert.equal(identity(raw,'123',10000,publicKey),42)
  assert.equal(identity(raw,'124',10000,publicKey),null)
  assert.equal(identity(raw,'123',14000,publicKey),null)
  assert.equal(identity(raw.replace('42','43'),'123',10000,publicKey),null)
  assert.equal(identity(raw+'&user=x','123',10000,publicKey),null)
  assert.equal(identity(raw,'123',10000),null)
})
