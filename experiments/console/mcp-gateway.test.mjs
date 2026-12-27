import test from 'node:test'
import assert from 'node:assert/strict'
import {mcpGateway} from '../commands/mcp-gateway.mjs'
import {importConfig} from './dist/state.mjs'
import {availableTools} from './dist/mcp-panel.mjs'
const url='https://example.org/mcp'
const env={LAB_MCP_SERVERS:JSON.stringify([{url,read:['search'],write:['add']}])}
const fake=async x=>x.name?'private result':[{name:'search'},{name:'add'},{name:'other'}]
test('no arbitrary endpoints, missing approvals or implicit tools',async()=>{
  const g=mcpGateway(env,fake)
  const x={action:'mcpList',url,accessCode:g.code,approved:true}
  await assert.rejects(g.route({...x,approved:false}))
  await assert.rejects(g.route({...x,url:url+'2'}))
  assert.deepEqual((await g.route(x)).tools.map(t=>t.name),['search','add'])
})
test('write requires matching confirmation, ticket cannot be replayed, log redacted',async()=>{
  const g=mcpGateway(env,fake)
  const auth={accessCode:g.code,approved:true,url}
  const {tools}=await g.route({...auth,action:'mcpList'})
  const req={...auth,...tools[1],args:{text:'private argument'},action:'mcpCall',write:true}
  await assert.rejects(g.route({...req,read:true,mode:'read'}))
  await assert.rejects(g.route(req))
  const confirmed={...req,confirmWrite:'add'}
  assert.equal((await g.route(confirmed)).text,'private result')
  await assert.rejects(g.route(confirmed))
  assert.ok(!JSON.stringify(await g.route({action:'mcpLog'})).includes('private'))
})
test('imports are off, read-only agents never inherit write, disabled bindings unavailable',()=>{
  const row=importConfig('tools',{mcpServers:{test:{url}}})
  assert.ok(!row.on&&!row.write&&!row.allow)
  const s={tools:[{...row,id:'x',on:true,write:true},{id:'other',on:true}],agents:[{on:true,id:'a',access:'read',connections:['x']}]}
  assert.deepEqual(availableTools(s,{agent:'a'}).map(x=>x.write),[false])
  s.agents[0].on=false
  assert.equal(availableTools(s,{agent:'a'}).length,0)
})
