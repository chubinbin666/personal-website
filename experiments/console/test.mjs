import test from 'node:test'
import assert from 'node:assert/strict'
import {initial,run,importConfig,safeUrl,validate} from './dist/state.mjs'
test('templates affect draft and query returns no write payload',()=>{
 const s=initial()
 assert.match(run(s,'writer','笔记：标题：摘要').body,/本周记录/)
 assert.match(run(s,'guide','生成老君山攻略').body,/保暖/)
 assert.equal(run(s,'guide','查询老君山').body,undefined)
})
test('revoked dependency or read permission blocks draft',()=>{
 for(const t of ['tools','models','skills','apps','agents']){
  const s=initial()
  s[t].forEach(x=>x.on=false)
  assert.throws(()=>run(s,'guide','生成老君山攻略'))
 }
 const s=initial()
 s.agents[0].access='read'
 assert.throws(()=>run(s,'guide','生成老君山攻略'))
 s.tools[0].allow=false
 assert.throws(()=>run(s,'guide','查询老君山'))
})
test('forbid credentials and executable imports',()=>{
 for(const raw of ['http://example.com','javascript:alert(1)','https://u:p@example.com','https://example.com/?key=t'])
  assert.throws(()=>safeUrl(raw))
 assert.throws(()=>importConfig('tools',{mcpServers:{foo:{command:'test'}}}))
 assert.throws(()=>importConfig('apps',{schemaVersion:1,id:'demo',display:'external',name:'test',version:'1.0.0',capabilities:['write'],entry:'https://example.com'}))
})
test('reject mismatched skill and duplicate config',()=>{
 const s=initial()
 assert.throws(()=>validate(s,'agents',{...s.agents[0],skill:'review'}))
 assert.throws(()=>validate(s,'models',{...s.models[0],id:'other'}))
})
