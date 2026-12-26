import test from 'node:test'
import assert from 'node:assert/strict'
import {connectors,responsesPlanner} from './providers.mjs'
import {parseSkill} from './skills.mjs'
import {gateway} from './gateway.mjs'
import {createService} from './service.mjs'

const env={LAB_MODEL:'mock',LAB_MODEL_KEY:'fake',LAB_LARK_CLI:'test',
  LAB_LARK_APP_ID:'test',LAB_LARK_SECRET:'test',LAB_LARK_UAT:'test'}
const input={action:'draft',command:'/ai 整理笔记',approved:true}
const fail=()=>assert.fail('unexpected call')
const actor={id:'demo',apps:['notes','travel']}
function response(data){
  return Response.json({status:'completed',output:[{type:'message',
    content:[{type:'output_text',text:JSON.stringify(data)}]}]})
}

test('unconfigured, unapproved and incorrect code all deny external requests',async()=>{
  await assert.rejects(connectors({},fail,fail).route(input,fail),{status:403})
  const live=connectors(env,fail,fail)
  await assert.rejects(live.route(input,fail),{status:403})
  await assert.rejects(live.route({...input,approved:false,accessCode:live.code},fail),{status:403})
})
test('plan only creates editable preview and excludes terminal code',async()=>{
  const plan=responsesPlanner('mock','fake',async (url,options)=>{
    assert.equal(url,'https://api.openai.com/v1/responses')
    assert.equal(JSON.parse(options.body).input,'整理笔记')
    assert.equal(JSON.parse(options.body).store,false)
    return response({action:'note',title:'示例',body:'正文'})
  })
  const live=connectors(env,plan,fail)
  const run=createService()
  const d=await live.route({...input,accessCode:live.code},req=>run(actor,req))
  assert.equal(d.state,'preview')
  assert.equal(run(actor,{action:'list'}).length,0)
})
test('reject refusal, forged operation, non-200 and fourth attempt',async()=>{
  const results=[Response.json({status:'incomplete'}),response({action:'commit',title:'',body:''}),new Response('',{status:429})]
  const live=connectors(env,responsesPlanner('mock','fake',async()=>results.shift()),fail)
  for(const status of [502,502,502,429])
    await assert.rejects(live.route({...input,accessCode:live.code},fail),{status})
})
test('Feishu is separate from model and local writes; errors stay private',async()=>{
  const live=connectors(env,fail,async term=>{if(term!=='周末')throw Error('sensitive');return '周末计划'})
  const query={...input,command:'/飞书 周末',accessCode:live.code}
  assert.equal((await live.route(query,fail)).text,'周末计划')
  await assert.rejects(live.route({...query,command:'/飞书 其他'},fail),{status:502,message:'飞书查询失败，请检查用户令牌、文档权限及连接状态'})
})
test('notes template substitutes only note fields, no tool or model',async()=>{
  const skill=parseSkill('---\nname: daily\ndescription: 日记\n---\n# {{title}}\n今天 {{body}}')
  const run=gateway(createService(),fail,fail)
  const d=await run({...actor,skill},{action:'draft',command:'笔记：周末：散步',skill:'notes'})
  assert.equal(d.body,'# 周末\n今天 散步')
})
