import {readFileSync} from 'node:fs'

// Deliberately a data-only subset. No paths, scripts, arbitrary tools or eval.
export function parseSkill(source) {
  const invalid = () => { throw Object.assign(Error('请使用旅行模板格式，保留名称、说明与两个占位符'),{status:422}) }
  if(typeof source!=='string'||source.length>3000) invalid()
  const match=/^---\nname: ([a-z][a-z0-9-]{0,39})\ndescription: ([^\n]{1,100})\n---\n([\s\S]+)$/.exec(source.replaceAll('\r\n','\n').trim())
  if(!match)invalid()
  const [,name,description,template]=match
  if(!description.trim() || template.match(/{{[^{}]*}}/g)?.sort().join()!=='{{checklist}},{{route}}')invalid()
  return {name,description,template}
}
export const builtin = parseSkill(readFileSync(new URL('./skills/travel/SKILL.md',import.meta.url),'utf8'))

export function applySkill(skill,route,text) {
  const content=skill.template.replace(/{{(route|checklist)}}/g,(_,key)=>key==='route'?route:text)
  return content+'\n\n来源 · 旅行示例库 / MCP lookup · 技能 '+skill.name+' · 未联网核实'
}
