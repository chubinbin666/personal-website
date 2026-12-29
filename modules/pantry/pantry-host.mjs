import {getReport,nameOf,selectable} from './model-center.mjs'
import {readAnswer} from './output.mjs'

const select=document.querySelector('#profile')
const info=document.querySelector('#connection')
const hint=info.textContent
const profiles=async()=>{
  const {vault}=await getReport('modelList')
  if(!(vault.cap>0)||vault.daily===0)throw Error('工作台预算已暂停')
  return vault.profiles.filter(p=>selectable(p.id)&&p.version)
}
function clear(){
  document.body.replaceChildren()
  location.replace('/')
}
window.addEventListener('pagehide',()=>document.body.replaceChildren())
window.addEventListener('pageshow',e=>{if(e.persisted)clear()})
try{
  const list=await profiles()
  if(!list.length)throw Error('请先在工作台配置模型')
  select.replaceChildren(...list.map(p=>new Option(nameOf(p.id),p.id)))
  select.disabled=false
  const profile=()=>{
    const p=list.find(p=>p.id===select.value)
    return p?{id:p.id,version:p.version,name:nameOf(p.id)}:{}
  }
  async function* checked(request,signal){
    const valid=async()=>{
      const latest=await profiles()
      return latest.some(p=>p.id===request.model&&p.version===request.version)
    }
    select.disabled=true
    try{
      if(!await valid()){clear();throw Error('模型已变更')}
      for await(const part of readAnswer(request,signal)){
        if(part.done&&!await valid()){clear();throw Error('模型已变更')}
        yield part
      }
    }finally{select.disabled=false}
  }
  window.mountPantryAssistant({readAnswer:checked,profile})
  info.textContent=hint+' 选择“用工作台模型配餐”核对后发送。'
}catch(e){
  select.replaceChildren(new Option('不可用'))
  info.textContent=hint+' '+e.message+'，仍可使用本地菜单。'
}
