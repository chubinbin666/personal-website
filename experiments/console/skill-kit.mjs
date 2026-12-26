import {parseSkill as template} from './templates.mjs'

function ensure(ok,msg){if(!ok)throw Error(msg)}
export function parseSkill(text){
  ensure(typeof text==='string'&&text.length<=3000,'技能文本最多 3000 字符')
  const source=text.replace(/^\uFEFF/,'').replaceAll('\r\n','\n').trim()
  ensure(!/(?:-----BEGIN .*PRIVATE KEY|\bsk-[\w-]{12,}|(?:api[_-]?key|authorization|password)\s*[:=]\s*\S|<script\b|\x00)/i.test(source),'请移除疑似凭据或脚本')
  if(/[{}]/.test(source))return template(source)
  const m=/^---\nname: ([a-z][a-z0-9-]{0,39})\ndescription: ([^\n]{1,100})\n---\n([\s\S]+)$/.exec(source)
  ensure(m&&m[2].trim(),'请按模板填写英文 name、description 和正文。仅支持纯文本指令或两类占位模板。')
  return {name:m[1],description:m[2],template:m[3],target:'prompt'}
}
export const category=x=>({notes:'笔记',travel:'旅行',prompt:'通用指令'})[parseSkill(x.source).target]
export function pack(rows){
  return JSON.stringify({schema:'cbb-skills/1',skills:rows.map(({name,source})=>({name,source}))},null,2)
}
export function unpack(text,existing){
  const raw=JSON.parse(text)
  ensure(raw?.schema==='cbb-skills/1'&&Object.keys(raw).length===2&&Array.isArray(raw.skills)&&raw.skills.length>0&&raw.skills.length<=100-existing.length,'请导入有效的 CBB 技能包，技能总数上限 100')
  const names=new Set(existing.map(x=>x.name))
  return raw.skills.map(x=>{
    ensure(x&&Object.keys(x).sort().join()==='name,source'&&typeof x.name==='string','技能包仅允许名称与文本')
    const name=x.name.trim()
    ensure(name&&name.length<=55&&!names.has(name),'名称为空、过长或重复：'+name)
    names.add(name)
    parseSkill(x.source)
    return {id:crypto.randomUUID(),name,source:x.source,on:false}
  })
}
export function revise(row,old){
  const snapshot=x=>({name:x.name,source:x.source,rev:x.rev||1})
  return {id:old.id,name:row.name,source:row.source,on:old.on,rev:(old.rev||1)+1,
    history:[snapshot(old),...(old.history||[])].slice(0,8)}
}
export const bindings=a=>[...new Set([a.skill,...(a.extra||[])].filter(Boolean))]
export function eligible(s,agent,cloud){
  const a=agent&&agent!=='auto'?s.agents.find(x=>x.id===agent&&x.on):null
  if(agent&&agent!=='auto'&&!a)return []
  return s.skills.filter(x=>{
    if(!x.on)return false
    const target=parseSkill(x.source).target
    return (cloud||target!=='prompt')&&(!a||bindings(a).includes(x.id)&&(target==='prompt'||target===a.app))
  })
}
export function compose(s,t,q){
  if(!t.skill)return {text:q,review:''}
  const options=eligible(s,t.agent,true)
  const auto=t.skill==='*'
  const selected=auto?options:options.filter(x=>x.id===t.skill)
  ensure(selected.length&&selected.length<=5,'请启用并绑定 1–5 项技能，或手动选择一项')
  const details=selected.map(x=>{
    const p=parseSkill(x.source)
    return x.name+' · '+p.description+'\n'+p.template
  }).join('\n---\n')
  const text=(auto?'按问题挑选至多一项匹配技能，不匹配就直接回答。':'请参考下列技能。')+
    '仅用于文字回答，不执行工具、写入或外部操作。\n'+details+'\n\n用户问题\n'+q
  ensure(text.length<=3000,'问题与技能合计超过 3000 字符，请减少候选或缩短内容')
  return {text,review:details}
}
