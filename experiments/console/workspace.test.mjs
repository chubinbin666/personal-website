import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,create,append} from './dist/chat-store.mjs'
import {initial} from './dist/state.mjs'
import {attachMemory,bytes,cloud,decode,limit,memory,payload} from './dist/workspace.mjs'
test('portable snapshot preserves text, strips credentials, actions and permissions',()=>{
 const db=blank(),t=create(db),s=initial()
 s.tools[1].write=true;s.tools[1].token='fixture-secret'
 append(t,'assistant','你好',{proposal:{raw:'fixture-secret'}})
 t.useMemory=true
 db.memories=[{id:'one',text:'中文优先'}]
 const raw=JSON.stringify(payload(db,s))
 assert.ok(!raw.includes('fixture-secret'))
 const {config,chat}=decode(raw)
 assert.equal(chat.threads[0].messages[0].text,'你好')
 assert.equal(chat.memories[0].text,'中文优先')
 assert.ok(!chat.threads[0].useMemory)
 assert.ok(config.tools.every(x=>!x.allow&&!x.write))
})
test('private state, invalid imports and sensitive preferences are rejected',()=>{
 const db=blank(),t=create(db)
 assert.throws(()=>memory('password: private'))
 assert.throws(()=>payload({...db,temporary:true},initial()))
 assert.throws(()=>decode('{}'))
 t.id='"><bad>'
 assert.throws(()=>payload(db,initial()))
})
test('memories require explicit consent and are blocked in temporary threads',()=>{
 const db={memories:[{text:'偏好'}]}
 assert.equal(attachMemory(db,{},'问题').command,'问题')
 assert.ok(attachMemory(db,{useMemory:true},'问题').command.includes('偏好'))
 assert.equal(attachMemory({...db,temporary:true},{useMemory:true},'问题').command,'问题')
})
test('UTF-8 capacity enforced before requesting network',async()=>{
 assert.equal(bytes('中'),3)
 await assert.rejects(cloud({},'x').push('中'.repeat(limit/2)),/MiB/)
})
