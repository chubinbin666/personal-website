import {test} from 'node:test'
import assert from 'node:assert/strict'
import {connectors} from './providers.mjs'
import {format} from '../console/output.mjs'
const env={LAB_MODEL:'one',LAB_MODELS:'one,two',LAB_MODEL_KEY:'fixture'}
const input={action:'stream',approved:true,history:[],command:'测试',model:'two'}
test('allowlist, authorization, split UTF-8, quota and usage',async()=>{
  const c=connectors(env,null,null,async(url,options)=>{
    assert.equal(JSON.parse(options.body).model,'two')
    const bytes=new TextEncoder().encode('data: {"type":"response.output_text.delta","delta":"好"}\r\n\r\ndata: {"type":"response.completed","response":{"status":"completed","usage":{"total_tokens":20}}}\n\n')
    return new Response(new ReadableStream({start(o){for(const b of bytes)o.enqueue(Uint8Array.of(b));o.close()}}))
  })
  const req={...input,accessCode:c.code}
  assert.deepEqual(await c.route({action:'modelList'}),{models:['one','two'],remaining:3})
  await assert.rejects(c.route(input))
  await assert.rejects(c.route({...req,model:'unknown'}))
  for(let i=0;i<3;i++)assert.deepEqual(await Array.fromAsync(await c.route(req,null,new AbortController().signal)),[{delta:'好'},{done:true,tokens:20}])
  await assert.rejects(c.route(req),{status:429})
})
test('premature EOF fails closed',async()=>{
  const c=connectors(env,null,null,async()=>new Response('data: {"type":"response.output_text.delta","delta":"partial"}\n'))
  await assert.rejects(Array.fromAsync(await c.route({...input,accessCode:c.code},null,new AbortController().signal)))
})
test('format escapes HTML before adding markup',()=>{
  assert.ok(!format('**<img>**',s=>s.replaceAll('<','&lt;')).includes('<img'))
})
