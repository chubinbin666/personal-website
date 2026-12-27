import {mcpGateway} from './mcp-gateway.mjs'
const mcp=mcpGateway()
import {serveConsole} from '../console/console-route.mjs'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {createService} from './service.mjs'
import {randomUUID} from 'node:crypto'

import {parseSkill,builtin} from './skills.mjs'
import {httpPlanner} from './planner.mjs'
import {gateway} from './gateway.mjs'
import {install,release} from './installation.mjs'
import {startTravel} from './travel-site.mjs'
import {connectors} from './providers.mjs'
const providers=connectors()
const planner = process.env.LAB_PLAN_PORT ? httpPlanner(Number(process.env.LAB_PLAN_PORT)) : undefined
const run = gateway(createService(),planner)
let origin, current=null, previous=null, disabled=false
async function dispatch(input,signal) {
  switch(input?.action) {
    case 'mcpList':case 'mcpCall':case 'mcpLog':return mcp.route(input,signal)
    case 'access':
      if(!['http','stdio','off'].includes(input.mode))throw Error('invalid mode')
      actor.grantVersion++
      actor.tools=input.mode==='off'?[]:['catalog.lookup']
      actor.transport=input.mode
      return access()
    case 'settings': return access()
    case 'inspectSkill': return parseSkill(input.source)
    case 'useSkill':
      actor.skill=input.source===null?builtin:parseSkill(input.source)
      return access()
    case 'catalog': break
    case 'inspect': return install(current,input.candidate,origin)
    case 'install': {
      const next=install(current,input.candidate,origin)
      const before=current
      const response=await fetch(next.entry,{signal:AbortSignal.timeout(2500),redirect:'error'})
      if (!response.ok || before!==current) throw Error('release unavailable')
      await response.body.cancel()
      if (before!==current) throw Error('version changed')
      previous=current
      current=next
      disabled=false
      break
    }
    case 'rollback':
      if(!previous)throw Error('no release')
      current=previous
      previous=null
      break
    case 'toggle': disabled=!disabled; break
    default: return providers.route(input,request=>run(actor,request),signal)
  }
  return {current,previous,disabled,samples:['1.0.0','1.1.0'].map(v=>release(origin,v))}
}
const session = randomUUID()
const actor = {id:'local-demo', apps:['notes','travel'],tools:[],grantVersion:0,transport:'http',skill:builtin}
const html = readFileSync(new URL('./index.html',import.meta.url),'utf8').replace('/*INSTALL*/',()=>readFileSync(new URL('./install-ui.js',import.meta.url),'utf8'))
const server = createServer(async (req,res) => {
  const host = '127.0.0.1:'+server.address().port
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Frame-Options','DENY')
  if(req.headers.host !== host) return res.writeHead(403).end()
  if(serveConsole(req,res,session))return
  if(['/','/ai/'].includes(req.url) && req.method==='GET'){
    return res.writeHead(200,{'Content-Type':'text/html;charset=utf-8','Set-Cookie':'lab='+session+'; Path=/commands; HttpOnly; SameSite=Strict'}).end(html)
  }
  if(req.method!=='POST'||req.url!=='/commands') return res.writeHead(404).end()
  if(req.headers.origin!=='http://'+host || !req.headers.cookie?.split('; ').includes('lab='+session))
    return res.writeHead(403).end()
  res.setHeader('Content-Type','application/json')
  try {
    let data=''
    req.setEncoding('utf8')
    for await(const chunk of req){
      data+=chunk
      if(data.length>32000) return res.writeHead(413).end()
    }
    const abort=new AbortController()
    res.once('close',()=>abort.abort())
    const result=await dispatch(JSON.parse(data),abort.signal)
    if(result?.[Symbol.asyncIterator]){
      res.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8'})
      try{
        for await(const part of result)res.write(JSON.stringify(part)+'\n')
      }catch{
        if(!res.destroyed)res.write(JSON.stringify({error:'生成中断，请检查连接或额度'})+'\n')
      }
      return res.end()
    }
    res.end(JSON.stringify(result))
  } catch(err){
    res.writeHead(err.status||400).end(JSON.stringify({error:err.status?err.message:'处理失败，请核对请求'}))
  }
})
server.listen(Number(process.env.PORT||8789),'127.0.0.1',()=>{
  const home='http://127.0.0.1:'+server.address().port
  const child=startTravel(home)
  child.on('listening',()=>{
    origin='http://127.0.0.1:'+child.address().port
    console.log(home)
    if(providers.code)console.error('外部调用临时口令（仅限本机，请勿分享）',providers.code)
    if(mcp.code)console.error('MCP 临时口令（仅限本机）',mcp.code)
  })
})

function access(){
  return {enabled:providers.enabled,target:actor.skill.target,mode:actor.tools.length?actor.transport:'off',skill:actor.skill.name}
}
