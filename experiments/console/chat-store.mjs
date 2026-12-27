// Session state contains plain data only. Never store provider credentials.
export const blank=()=>({current:'',threads:[],tabs:[]})
export const current=db=>db.threads.find(t=>t.id===db.current)
export function activate(db,id){
  if(!db.threads.some(t=>t.id===id))return
  db.current=id
  if(!db.tabs.includes(id))db.tabs.push(id)
}
export function create(db,title='新对话'){
  const t={id:crypto.randomUUID(),title,agent:'auto',model:'rules',skill:'',tool:'auto',
    draft:'',messages:[],updated:Date.now()}
  db.threads.unshift(t)
  activate(db,t.id)
  return t
}
export function close(db,id,remove=false){
  const i=db.tabs.indexOf(id)
  db.tabs=db.tabs.filter(x=>x!==id)
  if(remove)db.threads=db.threads.filter(t=>t.id!==id)
  if(id===db.current)db.current=db.tabs[Math.min(i,db.tabs.length-1)]||''
}
export function search(db,key){
  const q=key.trim().toLowerCase()
  return db.threads.filter(t=>[t.title,t.draft,...t.messages.map(m=>m.text)].some(x=>x.toLowerCase().includes(q)))
    .sort((a,b)=>b.updated-a.updated)
}
export function append(thread,role,text,extra={}){
  if(!thread.messages.length&&thread.title==='新对话')thread.title=text.slice(0,23)
  thread.messages.push({role,text,...extra})
  thread.updated=Date.now()
}
export function context(thread){
  // Only the active conversation's general questions and answers.
  return thread.messages.filter(m=>m.general).slice(-12).map(({role,text})=>({role,content:text}))
}
export const help={
  skills:['如何创建 Skill','从「Skills」点击「新建」，填一个容易识别的名称。','选「笔记模板」「旅行模板」或「通用指令」。保留首部的英文名称和说明。','通用指令使用纯文本，笔记保留 {{title}} 和 {{body}}，旅行保留 {{route}} 和 {{checklist}}。','点击「确认保存」后用「测试」核对效果。对话输入 / 搜索，或给智能体绑定最多 5 项。通用指令需使用服务端模型。'],
  tools:['如何接入 MCP','在「MCP 连接」点击「新建」或导入单连接 JSON。','填写名称和无凭证 HTTPS 地址，工具名留空可自动发现。地址与读写许可需先在本机服务登记。','先只开放查询，导入的连接需手动启用。飞书还需确认账号授权和目标文档权限。点「测试」输入终端 MCP 口令。静态体验站只检查配置。','在聊天输入框点 MCP，选择连接和工具，检查参数再提交。写入需额外确认。'],
  agents:['如何配置智能体','打开「智能体」并点击「新建」。','绑定模型和目标应用，选择类型匹配的 Skill。旅行模板还要绑定已授权的旅行示例库。','设置只读或确认保存权限，保存后在会话设置选择它。'],
  apps:['如何安装应用','打开「应用管理」并点「安装应用」。','填写名称、HTTPS 入口和三段版本号，或导入无权限应用清单。','确认后在侧栏打开网站。体验版的独立入口不授予读写权限。'],
  models:['如何切换模型','在「模型管理」添加模型名称、ID、服务地址和预算参考。','在会话设置中单独选择。外部配置未连接时不能提供推理。','本机通用问答需要服务端配置模型、临时口令和逐次确认。']
}
export function guideFor(text,t){
  if(/^(继续|下一步|然后呢|怎么操作|接下来呢)[？?吧]*$/.test(text)){
    const prev=t.messages.findLast(m=>m.topic)
    if(prev)return {topic:prev.topic,step:Math.min((prev.step||0)+1,help[prev.topic].length-1)}
  }
  if(!/怎么|如何|哪里|在哪|教我|步骤|使用方法|帮助|教程|怎样|带我/.test(text))return
  const topic=/skill|技能/i.test(text)?'skills':/mcp|飞书|连接/i.test(text)?'tools':/智能体/.test(text)?'agents':/网站|应用/.test(text)?'apps':/模型/.test(text)?'models':''
  if(topic)return {topic,step:0}
}
