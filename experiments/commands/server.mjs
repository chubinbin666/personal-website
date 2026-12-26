import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {createService} from './service.mjs'
import {randomUUID} from 'node:crypto'

const run = createService()
const session = randomUUID()
const actor = {id:'local-demo', apps:['notes','travel']}
const html = readFileSync(new URL('./index.html',import.meta.url))
const server = createServer(async (req,res) => {
  const host = '127.0.0.1:'+server.address().port
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Frame-Options','DENY')
  if(req.headers.host !== host) return res.writeHead(403).end()
  if(['/','/ai/'].includes(req.url) && req.method==='GET'){
    return res.writeHead(200,{'Content-Type':'text/html;charset=utf-8','Set-Cookie':'lab='+session+'; Path=/; HttpOnly; SameSite=Strict'}).end(html)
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
    res.end(JSON.stringify(run(actor,JSON.parse(data))))
  } catch(err){
    res.writeHead(err.status||400).end(JSON.stringify({error:err.status?err.message:'处理失败，请核对请求'}))
  }
})
server.listen(Number(process.env.PORT||8789),'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port))
