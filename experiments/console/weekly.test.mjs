import test from 'node:test'
import assert from 'node:assert/strict'
import {initial} from './dist/state.mjs'
import {plan,pickTool,addWeekly,weeklyIntent,localReport,week} from './dist/weekly.mjs'
const t={agent:'auto',tool:'auto',skill:''}
const q='根据上周工作记录生成示例周报'
test('weekly routing respects questions and unrelated requests',()=>{
  assert.ok(weeklyIntent(q))
  for(const s of ['如何根据工作记录写周报','创建周报笔记技能','不要生成飞书周报','查询飞书'])assert.ok(!weeklyIntent(s))
})
test('Monday in Shanghai selects completed prior week across year boundary',()=>{
  const now=new Date('2026-01-04T16:01:00Z')
  assert.equal(week(q,now),'2025-12-29 至 2026-01-04')
  assert.equal(week('本周',now),'2026-01-05 至 2026-01-11')
})
test('no demo substitution for Feishu or unbound/disabled connections',()=>{
  const s=initial()
  const real='查询飞书上周工作记录，生成周报'
  assert.throws(()=>plan(s,t,real))
  s.tools.push({id:'f',name:'飞书',url:'https://example.org/mcp',allow:true,on:true,tools:''})
  assert.equal(plan(s,t,real).sources[0].id,'f')
  assert.throws(()=>plan(s,{...t,agent:'writer'},real))
  s.agents[1].connections=['f']
  assert.equal(plan(s,{...t,agent:'writer'},real).sources.length,1)
  s.tools.at(-1).allow=false
  assert.throws(()=>plan(s,t,real))
})
test('revoked skill, disabled tools and read-only agent block plan',()=>{
  const s=initial()
  const p=plan(s,t,q)
  assert.match(localReport(p.skill,'标题','一条记录'),/本周记录/)
  assert.throws(()=>plan(s,{...t,tool:'none'},q))
  s.skills[0].on=false
  assert.throws(()=>plan(s,t,q))
  s.skills[0].on=true
  s.agents[1].access='read'
  assert.throws(()=>plan(s,t,q))
})
test('exclude writes, unfamiliar schemas and filtered tools',()=>{
  const tool={mode:'read',name:'search_work_logs',schema:{properties:{query:{type:'string'}}}}
  const list=[tool,{...tool,mode:'write'},{...tool,schema:{...tool.schema,required:['token']}}]
  assert.equal(pickTool(list,{tools:''}).length,1)
  assert.equal(pickTool(list,{tools:'lookup'}).length,0)
})
test('identical submission cannot save twice',()=>{
  const s=initial(),r={id:'a',title:'周报',body:'进展'}
  addWeekly(s,r)
  assert.throws(()=>addWeekly(s,r))
  assert.equal(s.records.length,1)
})
test('a request for simulated Feishu data cannot trigger a real query',()=>{
  const s=initial()
  s.tools.push({id:'f',name:'飞书',url:'https://example.org/mcp',allow:true,on:true,tools:''})
  assert.throws(()=>plan(s,t,'查询模拟飞书工作记录生成周报'))
})
