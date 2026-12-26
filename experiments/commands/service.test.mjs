import test from 'node:test'
import assert from 'node:assert/strict'
import {createService} from './service.mjs'
import {notes,travel} from './adapters.mjs'

const user={id:'a',apps:['notes','travel']}
const make={action:'draft',command:'笔记：学习：复习'}
const commit=d=>({action:'commit',request:'one',id:d.id,revision:d.revision,token:d.token,confirm:true})
const count=run=>run(user,{action:'list'}).length

test('adding travel requires registration only',()=>{
  const cmd={action:'draft',command:'生成老君山攻略'}
  assert.throws(()=>createService({notes})(user,cmd),{status:422})
  const run=createService({notes,travel})
  const d=run(user,cmd)
  assert.match(d.body,/不能导航/)
  assert.equal(count(run),0)
  assert.equal(run(user,commit(d)).app,'travel')
})
test('cancel prevents commit',()=>{
  const run=createService(), d=run(user,make)
  run(user,{...commit(d),action:'cancel'})
  assert.throws(()=>run(user,commit(d)),{status:409})
  assert.equal(count(run),0)
})
test('session and scopes checked again on reads, writes and replay',()=>{
  const run=createService(), d=run(user,make)
  assert.throws(()=>run(null,make),{status:401})
  for(const actor of [{...user,id:'b'},{...user,apps:['travel']}]){
    for(const action of ['read','commit','status','cancel','revise'])
      assert.throws(()=>run(actor,{...commit(d),action}),{status:403})
  }
  run(user,commit(d))
  assert.throws(()=>run({...user,apps:[]},commit(d)),{status:403})
})
test('lost reply, same request, different request and key conflict',()=>{
  const run=createService(), d=run(user,make), cmd=commit(d)
  const row=run(user,{...cmd,body:'ignore client override'})
  assert.equal(row.body,'复习')
  assert.equal(run(user,cmd).id,row.id)
  assert.equal(run(user,{action:'status',id:d.id}).record.id,row.id)
  assert.throws(()=>run(user,{...cmd,request:'two'}),{status:409})
  const other=run(user,make)
  assert.throws(()=>run(user,commit(other)),{status:409})
  assert.equal(run(user,{action:'read',id:other.id}).state,'preview')
  assert.equal(count(run),1)
})
test('confirmation, expiration and revision',()=>{
  let now=0
  const run=createService(undefined,()=>now), d=run(user,make)
  assert.throws(()=>run(user,{...commit(d),confirm:false}),{status:422})
  now+=600001
  assert.throws(()=>run(user,commit(d)),{status:409})
  const next=run(user,{...commit(d),action:'revise',title:'更新',body:'正文'})
  assert.throws(()=>run(user,commit(d)),{status:409})
  assert.equal(run(user,commit(next)).title,'更新')
})
