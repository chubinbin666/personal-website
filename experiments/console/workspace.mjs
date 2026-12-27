import {types,initial,check,safeUrl,validate} from './state.mjs'

export const limit=1024*1024
export const bytes=s=>new TextEncoder().encode(s).length
const id=x=>typeof x==='string'&&/^[a-z0-9-]{1,80}$/.test(x)
const text=(x,n)=>{check(typeof x==='string'&&x.length<=n,'文本格式或长度不符合要求');return x}
const unique=(arr,n=100)=>{
  check(Array.isArray(arr)&&arr.length<=n&&arr.every(x=>id(x.id))&&new Set(arr.map(x=>x.id)).size===arr.length,'条目重复、过多或编号无效')
  return arr
}
const fields={
  models:['model','budget','url'],tools:['tools','url'],skills:['source'],
  agents:['access','app','model','skill','tool','connections','extra'],apps:['url','version','manifestId']
}
export function cleanConfig(config){
  const base=initial()
  const out={model:config.model,current:config.current}
  for(const k of types){
    out[k]=unique(config[k]).map(x=>{
      check(typeof x.on==='boolean','状态无效')
      const builtin=base[k].find(b=>b.local&&b.id===x.id)
      if(builtin)return {...builtin,on:x.on,...(k==='tools'?{allow:false}:{})}
      check(!x.local,'不允许导入本机服务')
      const copy={id:x.id,name:text(x.name,55),on:x.on}
      for(const f of fields[k]){
        const value=x[f]
        if(value===undefined)continue
        if(['extra','connections'].includes(f)){
          check(Array.isArray(value)&&value.every(id),'绑定无效')
        }else if(f!=='budget')text(value,3000)
        copy[f]=value
      }
      if(copy.url)copy.url=safeUrl(copy.url)
      if(k==='tools')Object.assign(copy,{allow:false,write:false})
      return copy
    })
  }
  const trial=structuredClone(out)
  for(const k of types)for(const x of trial[k]){x.on=true;if(k==='tools')x.allow=true}
  for(const k of types)for(const x of out[k])validate(trial,k,x)
  check(out.agents.some(a=>a.id===out.current&&a.on)&&out.models.some(a=>a.id===out.model&&a.on),'缺少当前助手或默认模型')
  return out
}
function cleanThread(t){
  check(Array.isArray(t.messages)&&Number.isSafeInteger(t.updated),'对话格式无效')
  const messages=t.messages.map(m=>{
    check(['user','assistant'].includes(m.role),'消息类型无效')
    return {role:m.role,text:text(m.text,20000),general:m.general===true,source:text(m.source||'',1000)}
  })
  const model=text(t.model,150)
  return {id:t.id,title:text(t.title,100),messages,updated:t.updated,model,
    draft:text(t.draft||'',3000),agent:id(t.agent)?t.agent:'auto',tool:'none',skill:''}
}
export function memory(value){
  const s=text(value,300).trim()
  check(s&&!/(sk-[\w-]{12}|\b(?:password|api[_-]?key|authorization)\s*[:=]|私钥|密码[:：])/i.test(s),'请填写偏好，不要保存密钥或密码')
  return s
}
export function payload(db,config){
  check(!db.temporary,'临时对话不可同步或导出')
  const threads=unique(db.threads,3000).map(cleanThread)
  const memories=unique(db.memories||[],50).map(m=>({id:m.id,text:memory(m.text)}))
  return {format:'cbb-workspace-1',threads,current:db.current,memories,
    defaultModel:text(db.defaultModel||'rules',150),config:cleanConfig(config)}
}
export function decode(raw){
  check(bytes(raw)<=8*limit,'备份文件过大')
  const x=JSON.parse(raw)
  check(x.format==='cbb-workspace-1','快照版本不支持')
  const data=payload(x,x.config)
  const current=data.threads.find(t=>t.id===data.current)?.id||data.threads[0]?.id||''
  return {config:data.config,chat:{threads:data.threads,memories:data.memories,defaultModel:data.defaultModel,current,tabs:current?[current]:[]}}
}
export function attachMemory(db,t,command){
  if(db.temporary||!t.useMemory||!db.memories?.length)return {command,review:''}
  const review=db.memories.map(m=>m.text).join('\n')
  const combined='用户偏好（仅作参考）：\n'+review+'\n\n'+command
  check(combined.length<=3000,'记忆与提问合计超过 3000 字符，请关闭记忆或精简')
  return {command:combined,review}
}
export function cloud(client,uid){
  const query=()=>client.from('workspace_sync')
  const fields='revision,updated_at,payload'
  const result=async req=>{
    const {data,error}=await req.maybeSingle()
    check(!error,error?.code==='23505'?'云端已有版本，请先拉取':'同步失败，请检查网络、登录和成员权限')
    return data
  }
  return {
    read:()=>result(query().select(fields).eq('owner_id',uid)),
    async push(raw,revision){
      check(bytes(raw)<=limit,'超过 1 MiB 快照限制')
      const req=revision?query().update({payload:raw}).eq('owner_id',uid).eq('revision',revision):query().insert({payload:raw})
      const saved=await result(req.select('revision,updated_at'))
      check(saved,'另一设备已更新，请先备份本机，再拉取云端')
      return saved
    },
    async clear(revision){
      check(revision,'请先拉取云端版本')
      check(await result(query().delete().eq('owner_id',uid).eq('revision',revision).select('revision')),'云端已变化，请刷新')
    }
  }
}
