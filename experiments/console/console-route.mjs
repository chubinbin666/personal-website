// Expose only known static assets. Never serve source files or arbitrary paths.
import {readFileSync} from 'node:fs'
const assets=new Set(['index.html','main.mjs','chat.mjs','output.mjs','model-center.mjs','profile-form.mjs','skill-kit.mjs','mcp-panel.mjs','chat-store.mjs','chat.css','state.mjs','templates.mjs','bundle.mjs',
  'adapters.mjs','style.css','assets/icons.mjs','assets/icons.LICENSE'])
export function serveConsole(req,res,session) {
  if(req.method!=='GET'||!req.url.startsWith('/console/'))return false
  const path=req.url.slice('/console/'.length)||'index.html'
  if(!assets.has(path))return res.writeHead(404).end()
  const mime=path.endsWith('.mjs')?'text/javascript':path.endsWith('.css')?'text/css':
    path==='index.html'?'text/html':'text/plain'
  try {
    const data=readFileSync(new URL('./dist/'+path,import.meta.url))
    return res.writeHead(200,{'Content-Type':mime+'; charset=utf-8','X-Content-Type-Options':'nosniff',
      'Set-Cookie':'lab='+session+'; Path=/commands; HttpOnly; SameSite=Strict'}).end(data)
  }catch{
    return res.writeHead(404).end('Run node experiments/console/build.mjs first')
  }
}
