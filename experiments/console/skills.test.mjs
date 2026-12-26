import test from 'node:test'
import assert from 'node:assert/strict'
import {parseSkill,compose,eligible,pack,unpack,revise} from './dist/skill-kit.mjs'
import {initial,run,validate} from './dist/state.mjs'
const prompt={name:'摘要',source:'---\nname: summary\ndescription: 提炼摘要\n---\n列出三个要点',id:'summary',on:true}
test('text instructions and packages are data only',()=>{
  assert.equal(parseSkill(prompt.source).target,'prompt')
  const [row]=unpack(pack([prompt]),[])
  assert.equal(row.on,false)
  assert.notEqual(row.id,prompt.id)
  assert.throws(()=>unpack(pack([prompt,prompt]),[]))
  assert.throws(()=>unpack(JSON.stringify({schema:'cbb-skills/1',skills:[prompt]}),[]))
  for(const bad of ['<script>','password: test','{{wrong}}'])assert.throws(()=>parseSkill(prompt.source+bad))
})
test('bounded rollback keeps latest activation state',()=>{
  let x=prompt
  for(let i=0;i<11;i++)x=revise({...x,name:'new'+i},x)
  assert.equal(x.history.length,8)
  assert.equal(revise(x.history[0],{...x,on:false}).on,false)
  assert.equal(x.history[0].name,'new9')
})
test('scope and opt-in are checked before composing',()=>{
  const s=initial(), t={agent:'writer',skill:'*'}
  s.skills.push({...prompt})
  assert.doesNotMatch(compose(s,t,'q').text,/三个要点/)
  s.agents[1].extra=['summary']
  validate(s,'agents',s.agents[1])
  assert.match(compose(s,t,'q').text,/三个要点/)
  assert.equal(eligible(s,'writer',false).length,1)
  assert.deepEqual(compose(s,{skill:''},'q'),{text:'q',review:''})
  s.skills.at(-1).on=false
  assert.throws(()=>compose(s,{...t,skill:'summary'},'q'))
  assert.throws(()=>validate(s,'agents',{...s.agents[1],extra:['trip']}))
})
test('secondary template can be selected by exact name',()=>{
  const s=initial()
  s.skills.push({...s.skills[0],name:'日报',id:'daily',source:s.skills[0].source.replace('本周记录','今天记录')})
  s.agents[1].extra=['daily']
  assert.match(run(s,'writer','笔记：日报：整理资料').body,/今天记录/)
})
