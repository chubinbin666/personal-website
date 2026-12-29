import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {createServer} from 'node:http'
import assert from 'node:assert/strict'
const root=process.argv[2]
const worker=(await import(root+'/dist/server/index.js')).default
const db=new DatabaseSync(':memory:')
db.exec(readFileSync(root+'/drizzle/0001_pantry.sql','utf8'))
const DB={prepare(sql){return {bind(...values){
 const s=db.prepare(sql)
 return {first:()=>s.get(...values),run:()=>({meta:s.run(...values)})}
}}}}
const call=(owner,x)=>worker.fetch(new Request('http://localhost/commands',{method:'POST',headers:{
 Origin:'http://localhost','X-CBB-Client':'workbench-56','Content-Type':'application/json','oai-authenticated-user-id':owner
},body:JSON.stringify(x)}),{DB})
const read=async owner=>(await call(owner,{action:'pantryRead'})).json()
assert.equal((await call('',{action:'pantryRead'})).status,401)
const {revision}=await read('first')
const input={action:'pantryWrite',op:crypto.randomUUID(),revision,stock:{鸡蛋:{name:'鸡蛋',category:'food',owned:true,qty:8,unit:'个'}}}
const result=await (await call('first',input)).json()
assert.ok(result.revision,JSON.stringify(result))
assert.deepEqual(await (await call('first',input)).json(),result)
assert.equal((await call('first',{...input,op:crypto.randomUUID()})).status,409)
assert.equal((await read('first')).stock.鸡蛋.qty,8)
assert.equal((await read('second')).stock,null)
assert.equal((await call('second',input)).status,409)
console.log('SQLite: auth, retry, conflict, isolation passed')
if(process.argv.includes('--serve')){
 // Test identities only. Loopback server never connects to a provider.
 createServer(async(req,res)=>{
   const chunks=[]
   for await(const c of req)chunks.push(c)
   const x=JSON.parse(Buffer.concat(chunks))
   const r=await call(req.headers['x-test-owner'],x)
   res.writeHead(r.status,{'Content-Type':'application/json'})
   res.end(await r.text())
 }).listen(18891,'127.0.0.1')
}
