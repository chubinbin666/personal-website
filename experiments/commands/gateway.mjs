import {applySkill,builtin} from './skills.mjs'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {fileURLToPath} from 'node:url'

const execute = promisify(execFile)
export async function lookup(destination, transport='stdio') {
  const script = fileURLToPath(new URL(transport==='http'?'http_lookup.py':'lookup.py', import.meta.url))
  const {stdout} = await execute('python3', [script, destination], {
    timeout: 16000, maxBuffer: 16384,
    env: {PATH:process.env.PATH, PYTHONDONTWRITEBYTECODE:'1'}
  })
  return JSON.parse(stdout)
}

// Provider interface: replace this deterministic planner only after approval.
export function localPlan(command) {
  if (/^(?:查询|查一下|查查|搜索).*老君山/.test(command)) {
    return {tool:'catalog.lookup', destination:'老君山'}
  }
  return {tool:'draft'}
}

function requireAccess(ok) {
  if(!ok) throw Object.assign(Error('请先授权旅行示例库的只读查询'),{status:403})
}

export function gateway(run, plan = localPlan, read = lookup) {
  return async (actor, input) => {
    if (input?.action !== 'draft') return run(actor,input)
    requireAccess(actor?.id && actor.apps.length)
    if (typeof input.command !== 'string' || input.command.length > 4000) throw Error('无效指令')
    const command=input.command.trim()
    const version=actor.grantVersion
    const skill=input.skill ? actor.skill || builtin : null
    if(skill?.target==='notes'){
      return run(actor,input,(name,body,title)=>{
        if(name!=='notes')throw Object.assign(Error('请选择笔记指令或关闭技能'),{status:422})
        return skill.template.replace(/{{(title|body)}}/g,(_,key)=>key==='title'?title:body)
      })
    }
    if(skill && !/^(?!.*(?:取消|不要|删除)).*老君山.*(?:攻略|路线)/.test(command)){
      throw Object.assign(Error('该技能仅支持生成老君山攻略，请检查指令'),{status:422})
    }
    // Only the instruction and public skill metadata reach the planner.
    const intent=await plan(command,skill && {name:skill.name,description:skill.description})
    if(intent?.tool==='draft' && !skill)return run(actor,input)
    const authorized=()=>actor.apps.includes('travel') && actor.tools?.includes('catalog.lookup')
      && version===actor.grantVersion
    requireAccess(authorized() && (skill ? intent?.tool==='draft' :
      intent?.tool==='catalog.lookup' && intent.destination==='老君山'))
    let text
    try {
      text=await read('老君山',actor.transport)
      if(typeof text!=='string'||!text.trim()||text.length>2000)throw Error()
    } catch {
      throw Object.assign(Error('本地 MCP 不可用，请检查 Python 依赖或稍后重试'),{status:503})
    }
    requireAccess(authorized())
    if(!skill)return {state:'answer',text,source:'旅行示例库 / MCP · lookup'}
    return run(actor,input,(name,route)=>{
      requireAccess(name==='travel')
      return applySkill(skill,route,text)
    })
  }
}
