import {getReport} from './model-center.mjs'
const bar=document.querySelector('#ledger')
const msg=document.querySelector('#sync')
let revision,baseline,busy=false
const main=document.querySelector('main')
function lock(value){
  busy=value
  main.inert=value
  for(const child of bar.querySelectorAll('button'))child.disabled=value
}
function fail(e){
  lock(true)
  msg.textContent='未确认保存，请刷新核对。'+e.message
  document.querySelector('#reload').disabled=false
}
document.querySelector('#reload').onclick=()=>location.reload()
lock(true)
try{
  const state=await getReport('pantryRead')
  revision=state.revision
  if(state.stock!==null)app.pantry=state.stock
  baseline=JSON.stringify(app.pantry)
  refresh()
  window.reopenPlan()
  msg.textContent='库存已读取 · 刷新获取其他设备的修改'
  lock(false)
}catch(e){fail(e)}
window.persistKitchen=async()=>{
  const data=JSON.stringify(app.pantry)
  if(busy||baseline===data)return
  lock(true)
  msg.textContent='正在保存…'
  try{
    const result=await getReport('pantryWrite',{stock:JSON.parse(data),revision,op:crypto.randomUUID()})
    revision=result.revision
    app.pantry=JSON.parse(data)
    for(const item of Object.values(app.pantry))if(!item.owned)item.qty=null
    baseline=JSON.stringify(app.pantry)
    msg.textContent='库存已保存'
    lock(false)
    refresh()
    if(document.querySelector('#plan').textContent.includes('一次买齐'))window.page(1)
    document.querySelector('#pantry-ai').hidden=true
  }catch(e){fail(e)}
}
const form=document.querySelector('#movement')
const fields=form.elements
function describe(){
  const item=app.pantry[fields.namedItem('item').value]
  fields.before.value=(item.owned?(item.qty??'待确认'):0)+item.unit
  fields.unit.value=item.unit
  fields.quantity.value=''
  fields.quantity.setCustomValidity('')
}
fields.namedItem('item').onchange=describe
fields.quantity.oninput=()=>fields.quantity.setCustomValidity('')
for(const btn of bar.querySelectorAll('[data-move]'))btn.onclick=()=>{
  fields.namedItem('item').replaceChildren(...Object.keys(app.pantry).map(n=>new Option(n,n)))
  if(!fields.namedItem('item').length){msg.textContent='请先在我的厨房添加食材';return}
  form.dataset.move=btn.dataset.move
  fields.apply.textContent='确认'+btn.textContent
  describe()
  form.parentElement.showModal()
}
form.onsubmit=e=>{
  e.preventDefault()
  if(busy)return
  const p=app.pantry[fields.namedItem('item').value]
  const current=p.owned?p.qty:0
  const change=Number(fields.quantity.value)*(form.dataset.move==='buy'?1:-1)
  const after=Math.round((current+change)*1000)/1000
  if(current==null||after<0||after>100000||after===current){
    fields.quantity.setCustomValidity(current==null?'请先在我的厨房补齐现有数量':'请核对数量，库存不能为负或超过上限')
    fields.quantity.reportValidity()
    return
  }
  p.qty=after
  p.owned=after>0
  app.bought={}
  form.parentElement.close()
  window.persistKitchen()
}
