const site = document.querySelector('#site')
const statusLine = document.querySelector('#siteStatus')
const frame = document.querySelector('iframe')
const external = document.querySelector('#external')
let candidate
function display() {
  const {current,previous,disabled} = siteState
  statusLine.textContent = current ? current.name+' '+current.version+(disabled?' · 已停用':' · 仅展示') : '未安装'
  frame.hidden=external.hidden=!current||disabled
  if (frame.hidden) {
    frame.removeAttribute('src')
    external.removeAttribute('href')
  } else {
    frame.src=external.href=current.entry
  }
  document.querySelector('#rollback').hidden=!previous
  document.querySelector('#toggle').hidden=!current
  document.querySelector('#toggle').textContent=disabled?'启用':'停用'
}
async function change(action) {
  try {
    const result=await call(action,{candidate})
    if(action==='inspect'){
      candidate=result
      document.querySelector('#manifest').textContent=JSON.stringify(result,null,2)
      document.querySelector('#approve').hidden=false
      return
    }
    siteState=result
    document.querySelector('#approve').hidden=true
    document.querySelector('#manifest').textContent=''
    display()
  } catch(error) {statusLine.textContent=error.message+'，原安装不变'}
}
let siteState={}
function inspect(value){
  document.querySelector('#approve').hidden=true
  document.querySelector('#manifest').textContent=''
  candidate=value
  return change('inspect')
}
site.addEventListener('click',event=>{
  const {action,version}=event.target.dataset
  if(version) inspect(siteState.samples[version])
  if(action) change(action)
})
document.querySelector('#import').onchange=async event=>{
  const file=event.target.files[0]
  if(!file)return
  try{
    if(file.size>10000)throw Error()
    await inspect(JSON.parse(await file.text()))
  }catch{await inspect(null)}
}
change('catalog')
