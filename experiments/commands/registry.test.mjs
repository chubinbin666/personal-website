import {test} from 'node:test'
import assert from 'node:assert/strict'
import {connectors} from './providers.mjs'
import {estimate} from '../console/model-center.mjs'
const env={LAB_DEEPSEEK_KEY:'secret-fixture',LAB_DEEPSEEK_MODELS:'test'}
test('discovery requires approval and sends no messages',async()=>{
  let calls=0
  const c=connectors(env,null,null,async(url,options)=>{
    calls++
    assert.equal(url,'https://api.deepseek.com/models')
    assert.equal(options.body,undefined)
    return Response.json({data:[{id:'test'},{id:'<bad>'}]})
  })
  const input={action:'discover',provider:'DeepSeek',accessCode:c.code}
  await assert.rejects(c.route(input))
  assert.deepEqual(await c.route({...input,approved:true}),{ids:['test']})
  assert.equal(calls,1)
})
test('DeepSeek-only streams, ignores reasoning and records input/output',async()=>{
  const c=connectors(env,null,null,async(url,o)=>{
    assert.equal(o.headers.Authorization,'Bearer secret-fixture')
    assert.equal(JSON.parse(o.body).model,'test')
    return new Response('data: {"choices":[{"delta":{"content":"hi","reasoning_content":"private"},"finish_reason":"stop"}],"usage":{"prompt_tokens":10,"completion_tokens":20,"total_tokens":30}}\n\ndata: [DONE]\n\n')
  })
  const stream=await c.route({action:'stream',approved:true,accessCode:c.code,model:'deepseek/test',history:[],command:'hey'},null,new AbortController().signal)
  const result=await Array.fromAsync(stream)
  assert.deepEqual(result[0],{delta:'hi'})
  const report=await c.route({action:'modelReport'})
  assert.ok(!JSON.stringify(report).includes('secret-fixture'))
  assert.equal(estimate(report.usage['deepseek/test'],{input:1,output:2}),'估算 ¥0.000050')
  assert.equal(report.remaining,2)
})
test('incomplete statistics never display zero as price',()=>{
  assert.equal(estimate({calls:1,unknown:1},{}),'暂无计费明细')
  assert.equal(estimate({calls:1,unknown:0},{}),'未设置单价')
})
