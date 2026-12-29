import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {JSDOM} from 'jsdom'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

// 可指定工作台检出路径以验证真实客户端协议。所有网络响应在本地模拟。
const dom=new JSDOM(readFileSync(new URL('./Pantry-V4.html',import.meta.url),'utf8'),
  {url:'https://test.invalid/',runScripts:'dangerously'})
const w=dom.window
const doc=w.document
const panel=doc.querySelector('#pantry-ai')
const click=text=>[...doc.querySelectorAll('button')].find(b=>b.textContent===text).click()
let calls=0
const results=[{question:'有什么忌口？'},{dishes:[{name:'菠菜炒鸡蛋',lines:[
  {name:'鸡蛋',q:3,unit:'个',k:0},{name:'菠菜',q:200,unit:'克',k:0}],
  steps:['<img src=x onerror=alert(1)>']}]}]
const original=globalThis.fetch
globalThis.fetch=async(url,opts)=>{
  assert.equal(url,'/commands')
  const x=JSON.parse(opts.body)
  assert.equal(x.action,'stream')
  assert.equal(x.approved,true)
  assert.equal(x.version,'v1')
  assert.equal(x.model,'test')
  assert.ok(x.command.includes('鸡蛋'))
  assert.ok(!x.command.includes('不发送'))
  if(calls===1)assert.ok(x.command.includes('不辣'))
  const data=results[calls++]
  if(!data)return Response.json({error:'budget'},{status:429})
  return new Response(JSON.stringify({delta:JSON.stringify(data)})+'\n{"done":true}\n')
}
try{
  const {readAnswer}=await import(pathToFileURL(resolve(process.argv[2],'client/output.mjs')))
  w.eval("app.pantry={鸡蛋:{owned:true,qty:2,unit:'个'},不发送:{owned:false}}")
  w.mountPantryAssistant({readAnswer,profile:()=>({id:'test',version:'v1'})})
  const send=async()=>{click('确认本次发送');await new Promise(r=>setTimeout(r,25))}
  click('用工作台模型配餐')
  click('取消')
  assert.equal(calls,0)
  click('用工作台模型配餐')
  await send()
  assert.match(panel.textContent,/忌口/)
  panel.querySelector('textarea').value='不辣'
  click('核对补充信息')
  await send()
  assert.match(panel.textContent,/还差 1个/)
  assert.match(panel.textContent,/需 200克/)
  assert.equal(panel.querySelector('img'),null)
  assert.equal(w.eval('app.pantry.鸡蛋.qty'),2)
  click('用工作台模型配餐')
  await send()
  assert.match(panel.textContent,/原菜单已保留/)
  assert.equal(calls,3)
  console.log('Workbench readAnswer + pantry passed (mock transport)')
}finally{globalThis.fetch=original;w.close()}
