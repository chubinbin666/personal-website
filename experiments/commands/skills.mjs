import {readFileSync} from 'node:fs'

// Deliberately a data-only subset. No paths, scripts, arbitrary tools or eval.
export function parseSkill(source) {
  const invalid = () => { throw Object.assign(Error('需要名称、说明及旅行或笔记占位符'),{status:422}) }
  if(typeof source!=='string'||source.length>3000) invalid()
  const match=/^---\nname: ([a-z][a-z0-9-]{0,39})\ndescription: ([^\n]{1,100})\n---\n([\s\S]+)$/.exec(source.replaceAll('\r\n','\n').trim())
  if(!match)invalid()
  const [,name,description,template]=match
  const keys=template.match(/{{[^{}]*}}/g)?.sort().join()
  if(!description.trim() || !['{{checklist}},{{route}}','{{body}},{{title}}'].includes(keys))invalid()
  if(template.replace(/{{[^{}]*}}/g,'').match(/[{}]/))invalid()
  const target=keys.includes('route')?'travel':'notes'
  return {name,description,template,target}
}
export const builtin = parseSkill(readFileSync(new URL('./skills/travel/SKILL.md',import.meta.url),'utf8'))

export function applySkill(skill,route,text) {
  const content=skill.template.replace(/{{(route|checklist)}}/g,(_,key)=>key==='route'?route:text)
  return content+'\n\n来源 · 旅行示例库 / MCP lookup · 技能 '+skill.name+' · 未联网核实'
}
