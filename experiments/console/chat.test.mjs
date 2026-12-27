import {test} from 'node:test'
import assert from 'node:assert/strict'
import {blank,create,activate,append,current,close,context,search,guideFor} from './chat-store.mjs'
import {connectors} from '../commands/providers.mjs'
test('session switching and close preserve drafts, preferences and messages',()=>{
 const db=blank(),a=create(db)
 a.draft='笔记内容';a.tool='none'
 append(a,'user','旅行计划')
 const b=create(db)
 b.draft='工作进度'
 close(db,a.id)
 assert.equal(current(db),b)
 assert.equal(search(db,'旅行')[0],a)
 activate(db,a.id)
 assert.equal(current(db).draft,'笔记内容')
 assert.equal(current(db).tool,'none')
 close(db,a.id,true)
 assert.equal(search(db,'旅行').length,0)
})
test('history context excludes local tool responses and other threads',()=>{
 const db=blank(),t=create(db)
 append(t,'user','同步吗',{general:true})
 append(t,'assistant','工具正文')
 append(create(db),'user','另一个会话',{general:true})
 assert.deepEqual(context(t),[{role:'user',content:'同步吗'}])
 for(let i=0;i<15;i++)append(t,'assistant','test',{general:true})
 assert.equal(context(t).length,12)
})
test('guide is per thread',()=>{
 const a=create(blank())
 append(a,'assistant','help',guideFor('如何创建 Skill',a))
 assert.equal(guideFor('下一步',a).topic,'skills')
 assert.equal(guideFor('下一步',create(blank())),undefined)
})
test('model chat accepts only bounded conversation data and never acts',async()=>{
 const fail=()=>assert.fail()
 const provider=connectors({LAB_MODEL:'fixture',LAB_MODEL_KEY:'fake'},fail,fail,async(url,options)=>{
   const data=JSON.parse(options.body)
   assert.equal(data.store,false)
   assert.deepEqual(data.input,[{role:'assistant',content:'上文'},{role:'user',content:'追问'}])
   return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:'回复'}]}]})
 })
 const input={action:'chat',history:[{role:'assistant',content:'上文',tools:[]}],command:'追问',approved:true,accessCode:provider.code}
 await assert.rejects(provider.route({...input,approved:false},fail),{status:403})
 await assert.rejects(provider.route({...input,history:[{role:'system',content:'x'}]},fail),{status:422})
 assert.equal((await provider.route(input,fail)).text,'回复')
})
