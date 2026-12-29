import {cpSync,readFileSync,writeFileSync,mkdtempSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {tmpdir} from 'node:os'
import {execFileSync} from 'node:child_process'
const source=resolve(process.argv[2])
const target=mkdtempSync(join(tmpdir(),'pantry-lab-'))
for(const path of ['client','worker','build.mjs','drizzle','.openai/hosting.json']){
  cpSync(join(source,path),join(target,path),{recursive:true})
}
const client=name=>join(target,'client',name)
const replace=(s,key,value)=>{
  if(!s.includes(key))throw Error('工作台版本不匹配 '+key)
  return s.replace(key,()=>value)
}
const main=readFileSync(client("main.mjs"),"utf8")
writeFileSync(client("main.mjs"),replace(main,"打开常用应用。</p>","打开常用应用。</p><a href=\"/pantry.html\" class=pantry-entry style=\"display:inline-block;padding:10px 16px;background:#214e3d;color:white;border-radius:12px;margin-bottom:12px;position:relative\">食材刚刚好</a>"))
let chat=readFileSync(client('chat.mjs'),'utf8')
chat=replace(chat,"</div>'+btn('new','新建对话",`</div><a style="color:inherit;padding:10px" href="/pantry.html">食材刚刚好</a>'+btn('new','新建对话`)
chat=replace(chat,"(body||welcome)",`(body||welcome+'<a class=meal-link href="/pantry.html" style="display:block;text-align:center;color:#214e3d;padding:12px">食材刚刚好 · 打开厨房</a>')`)
writeFileSync(client('chat.mjs'),chat)
let html=readFileSync(new URL('./Pantry-V4.html',import.meta.url),'utf8')
// 库存从工作台读取，不导入浏览器中其他身份的历史库存。
html=html.replace(/^try\{const saved=JSON.parse\(localStorage.*$/m,'')
  .replace(/^function save\(\).*$/m,'function save(){window.persistKitchen?.()}')
html=html.replace("tell('库存已保存。')","tell('请查看顶部保存状态。')")
if(/localStorage|sessionStorage/.test(html))throw Error('检查库存存储适配')
html=replace(html,'<main>',`<main><section style="margin:0 0 16px">
<a href="/">← 返回工作台</a>　<label>配餐模型 <select id="profile" disabled><option>读取中</option></select></label>
<p id="connection" role="status">仅保存食材和调料库存，菜单为本次使用。</p></section>`)
html=replace(html,'</body>','<script type="module" src="./pantry-host.mjs"></script></body>')
html=replace(html,'<main>',`<section id="ledger" style="max-width:1100px;margin:auto;padding:10px">
<button class="primary" data-move="buy" disabled>采购入库</button>
<button class="primary" data-move="use" disabled>烹饪扣减</button>
<button id="reload">刷新库存</button> <span role="status" id="sync">读取中…</span></section>
<dialog><form id="movement"><h2>核对实际数量</h2>
<label>食材或调料<select name="item"></select></label>
<p>当前库存 <output name="before"></output></p>
<label>本次实际数量（<output name="unit"></output>）<input type="number" step="0.001" name="quantity" min="0.001" max="100000" required></label>
<p>找不到食材？请先在「我的厨房」添加。</p>
<button class="primary" name="apply"></button> <button type="button" onclick="this.closest('dialog').close()">取消</button></form></dialog>
<script type="module" src="./stock-ui.mjs"></script><main inert>`)
writeFileSync(client('pantry.html'),html)
cpSync(new URL('./stock-ui.mjs',import.meta.url),client('stock-ui.mjs'))
cpSync(new URL('./0001_pantry.sql',import.meta.url),join(target,'drizzle/0001_pantry.sql'))
const worker=join(target,'worker/index.mjs')
const handler=readFileSync(new URL('./inventory-worker.mjs',import.meta.url),'utf8')
writeFileSync(worker,replace(readFileSync(worker,'utf8'),"  if(['ghStatus'", "  if(['pantryRead','pantryWrite'].includes(x.action))return kitchenInventory(env.DB,owner,x)\n  if(['ghStatus'")+ '\n'+handler)
cpSync(new URL('./pantry-host.mjs',import.meta.url),client('pantry-host.mjs'))
execFileSync(process.execPath,['build.mjs'],{cwd:target})
console.log(target)
