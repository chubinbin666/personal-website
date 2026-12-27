import {DatabaseSync} from 'node:sqlite'
import {createCipheriv,createDecipheriv,randomBytes,randomUUID} from 'node:crypto'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {mkdirSync} from 'node:fs'

const fixed={
  OpenAI:'https://api.openai.com/v1/responses',
  DeepSeek:'https://api.deepseek.com/chat/completions',
  Claude:'https://api.anthropic.com/v1/messages',
  Gemini:'https://generativelanguage.googleapis.com/v1beta/models/',
  Qwen:'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
  GLM:'https://open.bigmodel.cn/api/paas/v4/chat/completions'
}
function requireValid(ok,message='配置无效'){
  if(!ok)throw Object.assign(Error(message),{status:422})
}
const date=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10)
const micro=n=>Math.round(n*1e6)
const amount=(n,min)=>Number.isFinite(n)&&n>=min&&n<=1000000
export function vault(env,filename){
  if(!env.LAB_VAULT_KEY)return null
  if(!/^[a-f0-9]{64}$/i.test(env.LAB_VAULT_KEY))throw Error('LAB_VAULT_KEY 需要 32 字节随机值的十六进制表示')
  const key=Buffer.from(env.LAB_VAULT_KEY,'hex')
  const targets={...fixed}
  if(env.LAB_COMPAT_URL){
    const url=new URL(env.LAB_COMPAT_URL)
    requireValid(url.protocol==='https:'&&!url.username&&!url.password&&!url.search&&!url.hash&&url.pathname.endsWith('/chat/completions'),'兼容地址需为完整 HTTPS chat/completions 端点')
    targets.Compatible=url.href
  }
  if(!filename){
    const dir=join(homedir(),'.cbb-lab')
    mkdirSync(dir,{recursive:true,mode:0o700})
    filename=join(dir,'profiles.sqlite')
  }
  const db=new DatabaseSync(filename)
  db.exec(`PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS profiles(id TEXT PRIMARY KEY, version TEXT, info TEXT, sealed BLOB);
    CREATE TABLE IF NOT EXISTS budget(month TEXT PRIMARY KEY, spent INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS daily_limit(id INTEGER PRIMARY KEY,cap INTEGER);
    CREATE TABLE IF NOT EXISTS meter(day TEXT,model TEXT,calls INTEGER,unknown INTEGER,
      input INTEGER,output INTEGER,spent INTEGER,PRIMARY KEY(day,model));
    CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY, cap INTEGER, version TEXT);
    INSERT OR IGNORE INTO settings VALUES(1,0,'initial');`)
  function transaction(fn){
    db.exec('BEGIN IMMEDIATE')
    try{const r=fn();db.exec('COMMIT');return r}catch(err){db.exec('ROLLBACK');throw err}
  }
  function seal(id,value){
    const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv)
    c.setAAD(Buffer.from(id))
    const bytes=Buffer.concat([c.update(value,'utf8'),c.final()])
    return Buffer.concat([iv,c.getAuthTag(),bytes])
  }
  function unlock(row){
    const b=Buffer.from(row.sealed)
    const c=createDecipheriv('aes-256-gcm',key,b.subarray(0,12))
    c.setAAD(Buffer.from(row.id))
    c.setAuthTag(b.subarray(12,28))
    return Buffer.concat([c.update(b.subarray(28)),c.final()]).toString()
  }
  const settings=()=>db.prepare('SELECT * FROM settings WHERE id=1').get()
  const read=id=>db.prepare('SELECT * FROM profiles WHERE id=?').get(id)
  const spent=m=>db.prepare('SELECT spent FROM budget WHERE month=?').get(m)?.spent||0
  const existing=db.prepare('SELECT * FROM profiles LIMIT 1').get()
  if(existing)unlock(existing)
  const daily=()=>db.prepare('SELECT cap FROM daily_limit WHERE id=1').get()?.cap
  const today=day=>db.prepare('SELECT sum(spent) AS n FROM meter WHERE day=?').get(day).n||0
  function report(){
    const day=date(),month=day.slice(0,7)
    const usage=db.prepare(`SELECT model,sum(calls) calls,sum(unknown) unknown,sum(input) input,
      sum(output) output,sum(spent) spent FROM meter WHERE day LIKE ? GROUP BY model`).all(month+'%')

    const {cap,version}=settings()
    const rows=db.prepare('SELECT id,version,info FROM profiles ORDER BY id').all()
    return {targets,cap:cap/1e6,version,month,spent:spent(month)/1e6,day,today:today(day)/1e6,
      daily:daily()==null?null:daily()/1e6,usage,
      profiles:rows.map(({id,version,info})=>({id,version,...JSON.parse(info)}))}
  }
  function change(x){
    return transaction(()=>{
      if(x.action==='limit'){
        requireValid(amount(x.cap,0)&&settings().version===x.version,'预算无效或已变化，请刷新')
        if(x.daily!==undefined){
          requireValid(x.daily===null||amount(x.daily,0),'每日预算无效')
          db.prepare('INSERT OR REPLACE INTO daily_limit VALUES(1,?)').run(x.daily===null?null:micro(x.daily))
        }
        db.prepare('UPDATE settings SET cap=?,version=? WHERE id=1').run(micro(x.cap),randomUUID())
        return report()
      }
      const {provider,model,input,output,secret}=x
      const id=x.id||provider+'/'+model
      const row=read(id)
      requireValid(row?row.version===x.version:!x.id,'配置已变化，请刷新')
      if(x.action==='removeProfile'){
        requireValid(row)
        db.prepare('DELETE FROM profiles WHERE id=?').run(id)
      }else{
        requireValid(typeof provider==='string'&&Object.hasOwn(targets,provider)&&typeof model==='string'&&/^[a-z0-9][\w.:-]{0,99}$/i.test(model)&&id===provider+'/'+model)
        requireValid(amount(input,0.000001)&&amount(output,0.000001),'请设置正数单价')
        const url=targets[provider]
        if(!secret)requireValid(row&&JSON.parse(row.info).url===url,'新增或更换服务地址需填写密钥')
        else requireValid(typeof secret==='string'&&/^[!-~]{6,2048}$/.test(secret),'请检查密钥格式')
        db.prepare('INSERT OR REPLACE INTO profiles VALUES(?,?,?,?)').run(id,randomUUID(),JSON.stringify({provider,model,input,output,url}),secret?seal(id,secret):row.sealed)
      }
      return report()
    })
  }
  function reserve(id,history,command){
    return transaction(()=>{
      const row=read(id)
      requireValid(row,'模型已删除')
      const info=JSON.parse(row.info)
      requireValid(targets[info.provider]===info.url,'服务地址已更改，请重新配置')
      const day=date(),m=day.slice(0,7)
      const cost=(i,o)=>Math.ceil(i*info.input+o*info.output)
      const hold=cost(Buffer.byteLength(JSON.stringify({history,command}))+2048,1000)
      requireValid(spent(m)+hold<=settings().cap,'月预算不足，未发送。请核对单价和预算')
      requireValid(daily()==null||today(day)+hold<=daily(),'今日预算不足，未发送')
      db.prepare(`INSERT INTO meter VALUES(?,?,1,1,0,0,?) ON CONFLICT(day,model)
        DO UPDATE SET calls=calls+1,unknown=unknown+1,spent=spent+excluded.spent`).run(day,id,hold)
      db.prepare('INSERT INTO budget VALUES(?,?) ON CONFLICT(month) DO UPDATE SET spent=spent+excluded.spent').run(m,hold)
      let settled=false
      return {...info,secret:unlock(row),settle(usage){
        if(settled||!usage)return
        const delta=cost(usage.input,usage.output)-hold
        transaction(()=>{
          db.prepare('UPDATE budget SET spent=spent+? WHERE month=?').run(delta,m)
          db.prepare(`UPDATE meter SET unknown=unknown-1,input=input+?,output=output+?,spent=spent+?
            WHERE day=? AND model=?`).run(usage.input,usage.output,delta,day,id)
        })
        settled=true
      }}
    })
  }
  return {report,change,reserve,close:()=>db.close()}
}
