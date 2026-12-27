import {execFile} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {fileURLToPath} from 'node:url'

function check(ok,msg,status=422){
  if(!ok)throw Object.assign(Error(msg),{status})
}
function sdk(payload,signal){
  return new Promise((resolve,reject)=>{
    const child=execFile('python3',[fileURLToPath(new URL('./mcp_client.py',import.meta.url))],{
      env:{PATH:process.env.PATH,PYTHONDONTWRITEBYTECODE:'1'},timeout:25000,maxBuffer:512000,signal
    },(err,out)=>{
      if(err)return reject(Error())
      try{resolve(JSON.parse(out))}catch{reject(Error())}
    })
    child.stdin.on('error',()=>{})
    child.stdin.end(JSON.stringify(payload))
  })
}
const fixtureURL='https://demo.cbb.invalid/mcp'
export function mcpGateway(env=process.env,call=sdk){
  const hosts=new Map(),tickets=new Map(),events=[]
  const code=randomUUID()
  const urls=JSON.parse(env.LAB_MCP_SERVERS||'[]')
  for(const cfg of urls){
    const u=new URL(cfg.url)
    check(u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash&&u.href!==fixtureURL&&!hosts.has(u.href),'请检查 MCP 服务地址')
    const read=cfg.read||[],write=cfg.write||[]
    check(Array.isArray(read)&&Array.isArray(write)&&read.length+write.length<=50&&
      [...read,...write].every(n=>typeof n==='string'&&/^[\w.-]{1,100}$/.test(n))&&!read.some(n=>write.includes(n)),'请检查 MCP 工具许可')
    check(!cfg.tokenEnv||(/^LAB_MCP_TOKEN_[A-Z0-9_]+$/.test(cfg.tokenEnv)&&env[cfg.tokenEnv]),'MCP 凭据未配置')
    hosts.set(u.href,{read,write,token:cfg.tokenEnv?env[cfg.tokenEnv]:''})
  }
  if(env.LAB_MCP_DEMO==='1')hosts.set(fixtureURL,{fixture:true,read:['lookup','search_work_logs'],write:['add_reminder']})
  return {code:hosts.size?code:null,async route(x,signal){
    if(x.action==='mcpLog')return {events}
    const host=hosts.get(x.url)
    check(host,'此地址未在服务端登记，未发送请求',403)
    check(x.approved===true&&x.accessCode===code,'请核对终端 MCP 口令',403)
    const audit={when:new Date().toISOString(),host:new URL(x.url).hostname,tool:'连接测试',status:'失败'}
    const payload={url:x.url,fixture:host.fixture,token:host.token,allowed:[...host.read,...host.write]}
    try{
      for(const [key,t] of tickets)if(t.expires<Date.now())tickets.delete(key)
      if(x.action==='mcpList'){
        const rows=await call(payload,signal)
        const tools=rows.filter(t=>payload.allowed.includes(t.name)).map(t=>{
          const mode=host.write.includes(t.name)?'write':'read'
          const ticket=randomUUID()
          tickets.set(ticket,{url:x.url,expected:t,mode,expires:Date.now()+300000})
          return {...t,mode,ticket}
        })
        while(tickets.size>500)tickets.delete(tickets.keys().next().value)
        audit.status='成功'
        return {tools}
      }
      const grant=tickets.get(x.ticket)
      check(grant&&grant.url===x.url&&grant.expected.name===x.name,'工具授权失效，请重新获取列表',403)
      audit.tool=x.name
      audit.mode=grant.mode
      check(x.mode===grant.mode&&(grant.mode==='read'?x.read===true:x.write===true&&x.confirmWrite===x.name),'工具权限不足或未确认写入',403)
      check(x.args&&typeof x.args==='object'&&!Array.isArray(x.args)&&JSON.stringify(x.args).length<=6000,'参数需为 JSON 对象，最多 6000 字符')
      tickets.delete(x.ticket)
      const text=await call({...payload,name:x.name,expected:grant.expected,args:x.args},signal)
      audit.status='成功'
      return {text}
    }catch(err){
      if(err.status)throw err
      check(false,x.action==='mcpList'?'连接失败，请检查服务、凭据和 SDK':'调用未确认成功，请核对参数和服务状态。写入前请先检查是否已生效',502)
    }finally{
      events.unshift(audit)
      if(events.length>100)events.pop()
    }
  }}
}
