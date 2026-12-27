import assert from 'node:assert/strict'
import test from 'node:test'
import {gateway} from './gateway.mjs'
import {install,release} from './installation.mjs'

test('manifest cannot override entry, grant tools or replace the same version',()=>{
  const host='http://127.0.0.1:8456'
  const first=release(host,'1.0.0')
  const current=install(null,first,host)
  for(const patch of [{},{entry:'https://example.com'},{capabilities:['travel.commit']},
    {version:'2.0.0'},{schemaVersion:2},{id:'other'}]){
    assert.throws(()=>install(current,{...first,...patch},host))
  }
  assert.equal(install(current,release(host,'1.1.0'),host).version,'1.1.0')
})

const actor={id:'test',apps:['travel'],tools:['catalog.lookup']}
const input={action:'draft',command:'查询老君山'}
test('denied plans and revoked tools never contact MCP',async()=>{
  const fail=()=>assert.fail('unexpected call')
  await assert.rejects(gateway(fail,undefined,fail)({...actor,tools:[]},input),{status:403})
  await assert.rejects(gateway(fail,()=>({tool:'commit'}),fail)(actor,input),{status:403})
})
test('tool failure has no synthetic success',async()=>{
  const run=gateway(null,undefined,async()=>{throw Error('timeout')})
  await assert.rejects(run(actor,input),{status:503})
})
test('only return text from the authorized read tool',async()=>{
  const run=gateway(null,undefined,async destination=>destination)
  assert.equal((await run(actor,input)).text,'老君山')
})

import {parseSkill} from './skills.mjs'
import {createService} from './service.mjs'

const skillRequest={action:'draft',command:'生成老君山攻略',skill:'travel'}
test('template subset rejects missing or unknown instructions',()=>{
  const header='---\nname: trip\ndescription: 示例\n---\n'
  for(const body of ['{{route}}','{{route}}{{route}}{{checklist}}','{{checklist}}{{route}}{{exec}}'])
    assert.throws(()=>parseSkill(header+body),{status:422})
})
test('planner cannot turn a skill into a write or bypass tool permission',async()=>{
  const fail=()=>assert.fail('not authorized')
  const plan=()=>({tool:'commit'})
  await assert.rejects(gateway(fail,plan,fail)(actor,skillRequest),{status:403})
  await assert.rejects(gateway(fail,undefined,fail)({...actor,tools:[]},skillRequest),{status:403})
})
test('revocation during tool execution discards the response',async()=>{
  const user={...actor,grantVersion:1}
  const execute=gateway(()=>assert.fail(),undefined,async()=>{
    user.grantVersion++
    return 'obsolete'
  })
  await assert.rejects(execute(user,skillRequest),{status:403})
})
test('imported template changes actual draft, commit is separate',async()=>{
  const skill=parseSkill('---\nname: demo\ndescription: 旅行\n---\n资料卡 {{checklist}}\n{{route}}')
  const user={...actor,skill}
  const run=createService()
  const execute=gateway(run,undefined,async()=> '示例数据')
  const d=await execute(user,skillRequest)
  assert.match(d.body,/^资料卡 示例数据/)
  assert.match(d.body,/十里画屏/)
  assert.equal(run(user,{action:'list'}).length,0)
  const row=await execute(user,{action:'commit',id:d.id,token:d.token,revision:d.revision,request:'one',confirm:true})
  assert.equal(row.body,d.body)
})

import {createServer} from 'node:http'
import {httpPlanner} from './planner.mjs'
test('HTTP planner contract limits context and rejects writes and timeout',async t=>{
  const requests=[]
  const fixture=createServer(async(req,res)=>{
    let data=''
    for await(const chunk of req)data+=chunk
    requests.push(JSON.parse(data))
    if(requests.length===1)res.end('{"tool":"catalog.lookup","destination":"老君山"}')
    if(requests.length===2)res.end('{"tool":"draft","action":"commit"}')
  })
  await new Promise(resolve=>fixture.listen(0,'127.0.0.1',resolve))
  t.after(()=>{fixture.close();fixture.closeAllConnections()})
  const port=fixture.address().port
  const execute=gateway(null,httpPlanner(port),async()=> '授权资料')
  assert.equal((await execute(actor,input)).text,'授权资料')
  assert.deepEqual(requests[0],{command:input.command,skill:null})
  await assert.rejects(execute(actor,input),{status:502})
  await assert.rejects(httpPlanner(port,50)('timeout'),{status:502})
})
