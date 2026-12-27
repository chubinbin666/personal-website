import {parseSkill,bindings} from './skill-kit.mjs'
import {notes,travel} from './adapters.mjs'
import bundle from './bundle.mjs'

export const types=['agents','skills','tools','models','apps']
export const names=['智能体','Skills','MCP 连接','模型管理','应用管理']
export const icons=['Bot','Blocks','Cable','Cpu','LayoutGrid']
export function initial(){
  const row=(id,name,data={})=>({id,name,on:true,...data})
  return {
    agents:[row('guide','旅行规划师',{model:'auto',skill:'trip',app:'travel',tool:'catalog',access:'draft'}),
      row('writer','笔记助手',{model:'auto',skill:'review',app:'notes',tool:'',access:'draft'})],
    skills:[row('review','每周回顾',{source:bundle.templates[0]}),row('trip','旅行行前清单',{source:bundle.templates[1]})],
    tools:[row('catalog','旅行示例库',{tools:'lookup',allow:true,local:true}),
      row('feishu','飞书文档',{tools:'docx.builtin.search',url:'',allow:false,on:false})],
    models:[row('rules','离线规则',{local:true,model:'local-v1',budget:0})],
    apps:[row('notes','个人笔记',{local:true,version:'3.1.0'}),row('travel','旅行',{local:true,version:'1.0.0'})],
    current:'guide',model:'rules',events:[],records:[]
  }
}
export function check(value,message){
  if(!value)throw Error(message)
}
export function safeUrl(raw){
  let u
  try{u=new URL(raw)}catch{throw Error('请填写完整 HTTPS 地址')}
  check(u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash,'仅允许无凭据、无参数的 HTTPS 地址')
  return u.href
}
export function active(s,type,id){
  const row=s[type].find(x=>x.id===id)
  check(row?.on,(row?.name||names[types.indexOf(type)])+' 已停用或不存在，请检查绑定')
  return row
}
export function resolve(s,agent){
  const a=active(s,'agents',agent)
  const model=active(s,'models',a.model==='auto'?s.model:a.model)
  const app=active(s,'apps',a.app)
  const skill=a.skill?parseSkill(active(s,'skills',a.skill).source):null
  const tool=a.tool?active(s,'tools',a.tool):null
  check(!skill||skill.target===app.id,'技能与应用类型不一致')
  check(!tool||tool.allow,'工具未获得只读授权')
  return {model,app,tool,skill,a}
}
export function run(s,agent,cmd,chosen){
  const {model,app,tool,skill,a}=resolve(s,agent)
  check(model.local,'该模型未连接，体验站只支持离线规则')
  check(app.local,'网站入口没有内容读写权限')
  const hit=(a.extra||[]).map(id=>s.skills.find(x=>x.id===id&&x.on))
    .find(x=>x&&parseSkill(x.source).target===app.id&&cmd.includes(x.name))
  chosen=chosen||hit?.id
  const template=chosen?parseSkill(active(s,'skills',chosen).source):skill
  check(!template||template.target===app.id,'所选技能与应用不匹配')
  const adapter=app.id==='notes'?notes:travel
  const query=/^(查询|搜索|查找)/.test(cmd)
  const match=cmd.trim().match(adapter.match)
  if(!query)check(match,'请使用「笔记：标题：内容」或「生成老君山攻略」，并选对应智能体')
  const checklist='出行前确认末班索道时间，备好饮水与保暖衣物。'
  if(query||template?.target==='travel'){
    check(app.id==='travel'&&cmd.includes('老君山')&&tool?.local&&tool.allow,'需绑定已授权的旅行示例库，当前仅收录老君山')
    if(query)return {answer:checklist,source:tool.name+' · 内置示例，无联网查询'}
  }
  check(a.access==='draft','此智能体只有查询权限')
  const data=adapter.build(match[1])
  if(template)data.body=template.template.replace(/{{(title|body|checklist|route)}}/g,(_,k)=>({route:data.body,checklist,...data})[k])
  return {...data,app:app.id,destination:adapter.destination,source:[a.name,model.name,template?.name,template?.target==='travel'?tool?.name:null].filter(Boolean).join(' · ')}
}
export function validate(s,type,row){
  check(row.name.trim()&&row.name.length<=55,'请填写 1–55 字的名称')
  check(!s[type].some(x=>x.name===row.name&&x.id!==row.id),'已有同名配置')
  if(type==='skills'){
    const target=parseSkill(row.source).target
    for(const a of s.agents.filter(a=>bindings(a).includes(row.id))){
      check(target===a.app||(target==='prompt'&&row.id!==a.skill),'请先解除不兼容的智能体绑定')
    }
  }
  if(type==='agents'){
    check(row.connections===undefined||Array.isArray(row.connections)&&row.connections.every(id=>s.tools.some(x=>x.id===id&&!x.local)),'MCP 绑定无效')
    check(!row.extra||Array.isArray(row.extra),'技能绑定格式不正确')
    check(bindings(row).length<=5,'每个智能体最多绑定 5 个技能')
    for(const id of row.extra||[]){
      const item=s.skills.find(x=>x.id===id)
      check(item&&[row.app,'prompt'].includes(parseSkill(item.source).target),'附加技能与应用不符')
    }
    const trial={...s,agents:[{...row,on:true}]}
    resolve(trial,row.id)
  }
  if(type==='apps'){
    check(/^\d+\.\d+\.\d+$/.test(row.version),'版本示例 1.0.0')
    if(!row.local)row.url=safeUrl(row.url)
  }
  if(type==='models')check(row.model&&Number.isFinite(row.budget)&&row.budget>=0,'请检查模型 ID 和预算')
  if(type==='tools'){
    check(typeof row.tools==='string'&&row.tools.length<=3000,'请检查工具列表')
    if(row.local)check(row.tools.trim(),'请至少列出一个工具')
    else check(row.tools.split(/\s+/).every(n=>!n||/^[\w.-]{1,100}$/.test(n)),'工具名请每行填写一个英文标识')
    check(row.write===undefined||typeof row.write==='boolean','写入授权无效')
  }
  if(['tools','models'].includes(type)&&!row.local&&row.url)row.url=safeUrl(row.url)
  return row
}
export function importConfig(type,data){
  check(data&&typeof data==='object','请检查文件')
  if(type==='skills')return {name:parseSkill(data).name,source:data}
  if(type==='apps'){
    check(data.schemaVersion===1&&/^[a-z][a-z0-9-]{0,39}$/.test(data.id)&&typeof data.name==='string'&&typeof data.version==='string','请检查清单版本、ID、名称与版本号')
    check(['external','embedded'].includes(data.display)&&Array.isArray(data.capabilities)&&!data.capabilities.length,'体验版仅接入无权限网站入口')
    return {name:data.name,url:safeUrl(data.entry),version:data.version,manifestId:data.id}
  }
  const entries=Object.entries(data.mcpServers||{})
  check(entries.length===1,'每次导入一个 mcpServers 配置')
  const [name,item]=entries[0]
  check(item&&Object.keys(item).every(k=>['url','tools','type'].includes(k)),'不可导入认证、请求头或脚本')
  check(!item.type||['http','streamable-http'].includes(item.type),'仅支持 Streamable HTTP')
  check(!item.tools||Array.isArray(item.tools)&&item.tools.every(n=>typeof n==='string'),'工具列表格式无效')
  return {name,on:false,write:false,url:safeUrl(item.url),tools:(item.tools||[]).join('\n'),allow:false}
}
