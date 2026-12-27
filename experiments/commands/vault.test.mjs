import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {vault} from './vault.mjs'
import {connectors} from './providers.mjs'
const env={LAB_VAULT_KEY:randomBytes(32).toString('hex'),LAB_COMPAT_URL:'https://example.org/v1/chat/completions'}
const cfg={provider:'Claude',model:'example',secret:'example-secret-only',input:1,output:2,action:'saveProfile'}
const limit=(v,cap)=>v.change({action:'limit',version:v.report().version,cap})
test('encrypted restart, second client, stale edits, rotation and delete',()=>{
  const dir=mkdtempSync(join(tmpdir(),'lab-')),file=join(dir,'test.sqlite')
  try{
    const a=vault(env,file)
    a.change(cfg)
    limit(a,1)
    a.close()
    assert.ok(!readFileSync(file).includes(cfg.secret))
    const b=vault(env,file),c=vault(env,file)
    const old=c.report().profiles[0]
    assert.ok(!JSON.stringify(old).includes(cfg.secret))
    b.change({...cfg,...old,secret:'rotated-key'})
    assert.throws(()=>c.change({...old,action:'removeProfile'}))
    assert.equal(c.reserve(old.id,[],'q').secret,'rotated-key')
    c.change({...c.report().profiles[0],action:'removeProfile'})
    assert.equal(b.report().profiles.length,0)
    b.close();c.close()
  }finally{rmSync(dir,{recursive:true,force:true})}
})
test('budget holds and settlement, no negative prices or unregistered destinations',()=>{
  const v=vault(env,':memory:')
  assert.throws(()=>v.change({...cfg,provider:'other'}))
  assert.throws(()=>v.change({...cfg,input:-1}))
  v.change(cfg)
  const use=()=>v.reserve('Claude/example',[],'q')
  assert.throws(use)
  limit(v,0.005)
  const first=use()
  assert.throws(use)
  first.settle({input:10,output:10})
  first.settle({input:10,output:10})
  assert.equal(v.report().spent,0.00003)
  use()
  assert.throws(use)
  v.close()
})
for(const provider of ['Claude','Gemini','Qwen','GLM','Compatible','OpenAI','DeepSeek']){
  test(provider+' authorized profile and streaming',async()=>{
    const v=vault(env,':memory:')
    const c=connectors(env,null,null,async(url,opts)=>{
      assert.ok(url.startsWith(v.report().targets[provider]))
      assert.ok(!opts.body.includes(cfg.secret))
      assert.ok(Object.values(opts.headers).some(h=>h.includes(cfg.secret)))
      const events={
        Claude:[{type:'message_start',message:{usage:{input_tokens:2}}},{type:'content_block_delta',delta:{type:'text_delta',text:'ok'}},{type:'message_delta',delta:{stop_reason:'end_turn'},usage:{output_tokens:3}},{type:'message_stop'}],
        Gemini:[{candidates:[{content:{parts:[{thought:true,text:'skip'},{text:'ok'}]},finishReason:'STOP'}],usageMetadata:{promptTokenCount:2,totalTokenCount:5}}],
        OpenAI:[{type:'response.output_text.delta',delta:'ok'},{type:'response.completed',response:{status:'completed',usage:{input_tokens:2,output_tokens:3}}}]
      }[provider]||[{choices:[{delta:{content:'ok'},finish_reason:'stop'}],usage:{prompt_tokens:2,completion_tokens:3}},'[DONE]']
      return new Response(events.map(x=>'data: '+(typeof x==='string'?x:JSON.stringify(x))+'\n\n').join(''))
    },v)
    await assert.rejects(c.route(cfg))
    const auth={approved:true,accessCode:c.code}
    await c.route({...cfg,provider,...auth})
    limit(v,1)
    const req={...auth,action:'stream',model:provider+'/example',command:'hi',history:[]}
    const parts=await Array.fromAsync(await c.route(req,null,new AbortController().signal))
    assert.equal(parts[0].delta,'ok')
    assert.equal(v.report().spent,0.000008)
    v.close()
  })
}

test('daily holds survive restart and settle once on the original Beijing day',t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-31T15:59:00Z')})
  const dir=mkdtempSync(join(tmpdir(),'daily-')),file=join(dir,'db')
  try{
    const a=vault(env,file)
    a.change(cfg)
    a.change({action:'limit',daily:0.006,cap:1,version:a.report().version})
    const id=a.report().profiles[0].id
    const r=a.reserve(id,[],'A')
    const b=vault(env,file)
    assert.throws(()=>b.reserve(id,[],'B'),/今日预算/)
    assert.equal(b.report().usage[0].unknown,1)
    r.settle({input:10,output:20})
    r.settle({input:999,output:999})
    assert.equal(b.report().today,0.00005)
    const last=b.reserve(id,[],'C')
    t.mock.timers.tick(120000)
    last.settle({input:10,output:10})
    assert.equal(a.report().today,0)
    assert.equal(a.report().spent,0)
    assert.equal(a.report().day,'2027-01-01')
    b.close();a.close()
  }finally{rmSync(dir,{recursive:true,force:true})}
})
test('approved probe sends only the fixed prompt and charges the selected model',async()=>{
  const store=vault(env,':memory:')
  store.change({...cfg,provider:'OpenAI'})
  const p=store.report().profiles[0]
  let calls=0
  const c=connectors(env,null,null,async(url,opts)=>{
    calls++
    assert.deepEqual(JSON.parse(opts.body).input,[{role:'user',content:'只回复 OK'}])
    if(calls===2)return new Response('private data',{status:401})
    return new Response('data: {"type":"response.output_text.delta","delta":"OK"}\n\ndata: {"type":"response.completed","response":{"status":"completed","usage":{"input_tokens":3,"output_tokens":1}}}\n\n')
  },store)
  const probe=x=>c.route({action:'probe',model:p.id,version:p.version,approved:true,accessCode:c.code,
    command:'private',history:[{role:'user',content:'private'}],...x},null,new AbortController().signal)
  await assert.rejects(probe({approved:false}),{status:403})
  await assert.rejects(probe({version:'old'}),{status:409})
  await assert.rejects(probe(),/月预算/)
  assert.equal(calls,0)
  limit(store,1)
  assert.deepEqual((await probe()).usage,{input:3,output:1})
  assert.equal(store.report().today,0.000005)
  await assert.rejects(probe(),/密钥未通过验证/)
  assert.equal(store.report().usage[0].unknown,1)
  assert.equal(store.report().usage[0].calls,2)
  store.close()
})
