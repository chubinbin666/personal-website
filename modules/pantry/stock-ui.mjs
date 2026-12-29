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
window.persistKitchen=async(candidate=app.pantry)=>{
  const data=JSON.stringify(candidate)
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
    document.querySelector('#pantry-ai').refreshStock?.()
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

// 只在工作台挂载。弹窗保留草稿，整批校验通过才发起一次版本化写入。
const batch=document.createElement('dialog')
batch.id='batch'
batch.style.cssText='width:min(95vw,560px);max-height:85vh;overflow:auto;padding:20px'
document.body.append(batch)
function node(tag,text){
  const el=document.createElement(tag)
  el.textContent=text
  return el
}
function review(rows,buy,title){
  if(busy||batch.open)return
  const draft=node('form','')
  const action=buy?'采购入库':'烹饪扣减'
  draft.append(node('h2',title+' · '+action),node('p',buy?'已预填缺口，请按实购数量修改。取消勾选可跳过。':'已预填配方用量，请核对实际消耗。取消勾选可跳过。'))
  const entries=[]
  for(const row of rows){
    const {name,unit,q,k}=row
    const existing=Object.hasOwn(app.pantry,name)?app.pantry[name]:null
    const item=existing||{name,unit,category:k?'spice':'food',owned:false,qty:null}
    const state=status(name,q,unit)
    if(buy&&state.kind==='ready')continue
    const label=node('div','')
    label.style.cssText='display:flex;align-items:center;gap:10px;border-bottom:1px solid #ddd;padding:12px 0'
    const include=document.createElement('input')
    include.type='checkbox'
    include.style.cssText='width:20px;flex:none;accent-color:#214e3d'
    include.setAttribute('aria-label','选择'+name)
    const info=node('div',name+' · '+unit)
    info.style.cssText='flex:1;overflow-wrap:anywhere'
    const detail=node('small',state.text)
    detail.style.display='block'
    info.append(detail)
    const field=document.createElement('input')
    field.type='number'
    field.style.width='100px'
    field.setAttribute('aria-label',name+'实际数量')
    field.step='0.001'
    field.min='0.001'
    field.required=true
    const invalid=state.kind==='unknown'||!units.includes(unit)||Object.hasOwn(Object.prototype,name)||
      name==='prototype'||name.length>50||/[<>&"'\x00-\x1f]/.test(name)||convert(1,unit,item.unit)==null
    include.disabled=invalid
    include.checked=!invalid
    field.disabled=invalid
    if(invalid)detail.textContent='跳过 · 请先在厨房核对名称、单位或余量'
    else field.value=buy?state.short:q
    include.onchange=()=>field.disabled=!include.checked
    label.append(include,info,field)
    draft.append(label)
    entries.push({include,field,item,unit})
  }
  const error=node('p',entries.length?'':'库存充足，无需采购。')
  error.setAttribute('role','alert')
  error.style.color='#923a1b'
  const ok=node('button','确认'+action)
  ok.className='primary'
  ok.disabled=!entries.some(e=>!e.include.disabled)
  const cancel=node('button','取消')
  cancel.type='button'
  cancel.onclick=()=>batch.close()
  draft.append(error,ok,' ',cancel)
  draft.onsubmit=e=>{
    e.preventDefault()
    if(busy||ok.disabled)return
    const next=structuredClone(app.pantry)
    let count=0
    for(const {include,field,item,unit} of entries){
      if(!include.checked)continue
      const qty=Number(field.value)
      const before=item.owned?item.qty:0
      const delta=convert(qty,unit,item.unit)
      const value=before+(buy?delta:-delta)
      const after=Math.round(value*1000)/1000
      if(!Number.isFinite(after)||after<0||after>100000||Math.abs(after-value)>1e-8||before===after){
        error.textContent=item.name+' 数量不足、超限或精度不符。整批未保存，请修改或取消勾选。'
        field.focus()
        return
      }
      next[item.name]={...item,owned:after>0,qty:after||null}
      count++
    }
    if(!count){error.textContent='请至少勾选一项';return}
    ok.disabled=true
    batch.close()
    app.bought={}
    window.persistKitchen(next)
  }
  batch.replaceChildren(draft)
  batch.showModal()
}
window.batchButtons=(anchor,rows,title)=>{
  const group=node('div','')
  group.style.cssText='display:flex;gap:8px;flex-wrap:wrap;margin:12px 0'
  for(const buy of [true,false]){
    const b=node('button',buy?'按缺口采购':'烹饪完成')
    b.type='button'
    b.className='primary'
    b.onclick=()=>review(rows,buy,title)
    group.append(b)
  }
  anchor.after(group)
}
if(!busy)window.reopenPlan()
