import {readFileSync} from 'node:fs'

import {parseSkill} from './templates.mjs'
export {parseSkill}
export const builtin = parseSkill(readFileSync(new URL('./skills/travel/SKILL.md',import.meta.url),'utf8'))

export function applySkill(skill,route,text) {
  const content=skill.template.replace(/{{(route|checklist)}}/g,(_,key)=>key==='route'?route:text)
  return content+'\n\n来源 · 旅行示例库 / MCP lookup · 技能 '+skill.name+' · 未联网核实'
}
