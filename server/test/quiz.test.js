import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {quiz,prepareQuiz} from '../mac/quiz.js'

test('shared timer, boundaries, ties, atomic single settlement, history',t=>{
  const sql=new DatabaseSync(':memory:')
  t.after(()=>sql.close())
  sql.exec('CREATE TABLE players(id INTEGER PRIMARY KEY, telegram_id, university_id,points INTEGER DEFAULT 0); INSERT INTO players VALUES(1,11,1,0),(2,22,1,0),(3,33,1,0)')
  prepareQuiz(sql)
  const call=(user,time,path='',input={})=>quiz(sql,user,time,'/api/quiz'+path,input)
  assert.equal(call(44,0,'/start').error,'SELECT_UNIVERSITY')
  const {id}=call(11,0,'/start')
  assert.equal(call(22,5,'/start').id,id)
  const answer=(u,time,pos,choice)=>call(u,time,'/answer',{id,pos,choice})
  assert.equal(answer(11,9,0,1).error,'STALE_QUESTION')
  assert.equal(answer(11,10,0,1).question.choice,1)
  assert.equal(answer(11,11,0,2).error,'STALE_ANSWER')
  assert.equal(answer(22,29,0,1).question.choice,1)
  assert.equal(answer(33,29,0,2).question.choice,2)
  assert.equal(answer(33,30,0,1).error,'STALE_QUESTION')
  for(const u of [11,22]) [0,2,1,3].forEach((choice,i)=>answer(u,30+i*20,i+1,choice))
  assert.equal(answer(33,110,4,3).error,'STALE_QUESTION')
  assert.deepEqual({...call(11,111).result},{correct:5,rank:1,bonus:40,points:100})
  assert.equal(call(22,112).result.points,100)
  assert.equal(call(33,112).result.points,10)
  const board=quiz(sql,11,113,'/api/leaderboard',{})
  assert.deepEqual(board.map(p=>[p.rank,p.points]),[[1,100],[1,100],[3,10]])
  assert.equal(call(22,114,'/start',{previousId:id}).id,2)
  assert.equal(call(11,115,'/result',{id}).result.points,100)
})
