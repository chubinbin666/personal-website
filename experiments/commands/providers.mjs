import {vault} from './vault.mjs'
import {available,discover,ledger} from './registry.mjs'
import {streamAnswer} from './stream.mjs'
// No automatic external calls. Only /ai and /feishu cross a trust boundary.
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {fileURLToPath} from 'node:url'
import {randomUUID} from 'node:crypto'

function reject(status,message){throw Object.assign(Error(message),{status})}

export function responsesPlanner(model,key,send=fetch){
  return async command=>{
    const schema={type:'object',properties:{
      action:{type:'string',enum:['note','travel','lookup','unsupported']},
      title:{type:'string'},body:{type:'string'}
    },required:['action','title','body'],additionalProperties:false}
    const response=await send('https://api.openai.com/v1/responses',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(25000),
      headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify({model,store:false,max_output_tokens:1000,
        instructions:'仅处理新增笔记、生成河南老君山攻略、查询老君山行前资料。笔记提取中文标题和正文。两种旅行意图分别返回 travel 或 lookup，标题和正文留空。其余请求包括写入、删除和跨应用查询均返回 unsupported。只返回计划，不能声称已完成。',
        input:command,text:{format:{type:'json_schema',name:'intent',strict:true,schema}}})
    })
    if(!response.ok)throw Error()
    const payload=await response.json()
    const parts=payload.output?.filter(x=>x.type==='message').flatMap(x=>x.content)
    if(payload.status!=='completed'||parts?.length!==1||parts[0].type!=='output_text')throw Error()
    const data=JSON.parse(parts[0].text)
    if(Object.keys(data).sort().join()!=='action,body,title'||typeof data.title!=='string'||typeof data.body!=='string')throw Error()
    if(data.action==='note' && /^[^：:\n\r]{1,40}$/.test(data.title)&&data.title.trim()&&data.body.trim()){
      return '笔记：'+data.title+'：'+data.body
    }
    if(command.includes('老君山') && data.action==='travel')return '生成老君山攻略'
    if(command.includes('老君山') && data.action==='lookup')return '查询老君山'
    throw Error()
  }
}

export async function feishuSearch(term){
  const {PATH,LAB_LARK_CLI,LAB_LARK_APP_ID,LAB_LARK_SECRET,LAB_LARK_UAT}=process.env
  const {stdout}=await promisify(execFile)('python3',[fileURLToPath(new URL('feishu.py',import.meta.url))],{
    env:{PATH,LAB_LARK_CLI,APP_ID:LAB_LARK_APP_ID,APP_SECRET:LAB_LARK_SECRET,
      USER_ACCESS_TOKEN:LAB_LARK_UAT,SEARCH_TERM:term,PYTHONDONTWRITEBYTECODE:'1'},
    timeout:22000,maxBuffer:32768
  })
  const rows=JSON.parse(stdout)
  if(!Array.isArray(rows))throw Error()
  return rows.map((row,i)=>[String(i+1)+'. '+row.title,row.url].filter(Boolean).join('\n')).join('\n\n')||'未找到匹配文档'
}

export function connectors(env=process.env,model=responsesPlanner(env.LAB_MODEL,env.LAB_MODEL_KEY),search=feishuSearch,send=fetch,store=vault(env)) {
  const enabled={ai:!store&&!!(env.LAB_MODEL && env.LAB_MODEL_KEY),
    feishu:!!(env.LAB_LARK_CLI&&env.LAB_LARK_APP_ID&&env.LAB_LARK_SECRET&&env.LAB_LARK_UAT)}
  const usage=ledger()
  const code=store||enabled.ai||enabled.feishu||env.LAB_DEEPSEEK_KEY?randomUUID():null
  const list=()=>store?store.report().profiles.map(p=>p.id):available(env)
  let remaining=3
  return {code,enabled,async route(input,local,signal){
    if(['limit','saveProfile','removeProfile'].includes(input?.action)){
      if(!store||input.approved!==true||input.accessCode!==code)reject(403,'需要启用加密存储并输入本机口令')
      return store.change(input)
    }
    if(input?.action==='modelReport')return {models:list(),remaining,usage:usage.report(),vault:store?.report(),
      providers:store?[]:[...(env.LAB_MODEL_KEY?['OpenAI']:[]),...(env.LAB_DEEPSEEK_KEY?['DeepSeek']:[])]}
    if(input?.action==='discover'){
      if(store)reject(403,'加密配置模式不使用环境变量连接测试')
      if(!code||input.accessCode!==code||input.approved!==true)reject(403,'未授权连接测试')
      try{return {ids:await discover(env,input.provider,send)}}catch{reject(502,'无法读取模型列表，请核对服务端密钥和网络')}
    }
    if(input?.action==='probe'){
      if(!store||input.accessCode!==code||input.approved!==true)reject(403,'未授权模型测试')
      const profile=store.report().profiles.find(p=>p.id===input.model)
      if(!profile||profile.version!==input.version)reject(409,'模型配置已变化，请刷新')
      const start=Date.now()
      const parts=await this.route({action:'stream',model:profile.id,approved:true,accessCode:code,
        history:[],command:'只回复 OK'},local,signal)
      let received=false
      try{
        for await(const part of parts){
          if(part.delta?.trim())received=true
          if(part.done&&received)return {elapsed:Date.now()-start,usage:part.usage||null}
        }
      }catch(error){
        if(error.status===502)throw error
      }
      reject(502,'未收到完整文本，请检查网络、模型 ID 或额度。无用量时保留预留金额。')
    }
    if(input?.action==='modelList')return {models:list(),remaining}
    if(input?.action==='chat'||input?.action==='stream'){
      if(input.action==='stream'&&!list().includes(input.model))reject(403,'模型未列入服务端许可清单')
      if((input.action==='chat'&&!enabled.ai) || !code || input.accessCode!==code || input.approved!==true)reject(403,'通用模型未配置或未授权')
      const {history,command}=input
      if(!Array.isArray(history)||history.length>12||typeof command!=='string'||!command.trim()||command.length>3000||
        history.some(m=>!m||!['user','assistant'].includes(m.role)||typeof m.content!=='string'||m.content.length>8000))
        reject(422,'请检查消息格式和长度')
      if(remaining<=0)reject(429,'本进程试用额度已用完')
      remaining--
      if(input.action==='stream'){
        let profile
        try{profile=store?.reserve(input.model,history,command)}catch(err){remaining++;throw err}
        const parts=streamAnswer(env,input,signal,send,profile)
        async function* settle(){
          for await(const part of parts){
            if(part.done)profile?.settle(part.usage)
            yield part
          }
        }
        return usage.track(input.model,settle())
      }
      try{
        const response=await send('https://api.openai.com/v1/responses',{
          method:'POST',redirect:'error',signal:AbortSignal.timeout(25000),
          headers:{Authorization:'Bearer '+env.LAB_MODEL_KEY,'Content-Type':'application/json'},
          body:JSON.stringify({model:env.LAB_MODEL,store:false,max_output_tokens:1000,
            instructions:'提供通用问答。你没有浏览器、网站写权限或外部工具。不要声称已经执行任何操作。',
            input:[...history.map(({role,content})=>({role,content})),{role:'user',content:command}]})
        })
        if(!response.ok)throw Error()
        const result=await response.json()
        const text=result.output?.filter(x=>x.type==='message').flatMap(x=>x.content)
          .filter(x=>x.type==='output_text').map(x=>x.text).join('\n')
        if(result.status!=='completed'||!text?.trim()||text.length>8000)throw Error()
        return {state:'answer',text,source:env.LAB_MODEL}
      }catch{reject(502,'模型未返回完整回答，请检查连接或额度')}
    }
    const match=input?.action==='draft'&&typeof input.command==='string'&&
      input.command.trim().match(/^\/(ai|feishu|飞书)(?:\s+|$)([\s\S]*)$/i)
    if(!match)return local(input)
    const ai=match[1].toLowerCase()==='ai'
    if(!enabled[ai?'ai':'feishu'])reject(403,'该外部连接未配置，未发送请求')
    if(!code||input.accessCode!==code||input.approved!==true)reject(403,'需要本机授权并确认本次发送')
    const term=match[2].trim()
    if(!term||term.length>(ai?2000:80))reject(422,'请检查指令长度')
    if(ai){
      if(remaining<=0)reject(429,'本次进程的三次模型试用额度已用完')
      remaining--
      let command
      try{command=await model(term)}catch{reject(502,'模型未返回可执行计划，未保存')}
      return local({action:'draft',command,skill:input.skill})
    }
    try{return {state:'answer',source:'飞书 · 文档搜索（最多 5 条）',text:await search(term)}}
    catch{reject(502,'飞书查询失败，请检查用户令牌、文档权限及连接状态')}
  }}
}
