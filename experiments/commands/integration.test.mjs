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
