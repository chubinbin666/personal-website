import {getReport} from './model-center.mjs'

export const links=a=>[...new Set([a.tool,...(a.connections||[])].filter(Boolean))]
export function availableTools(s,thread){
  const agent=thread.agent==='auto'?null:s.agents.find(x=>x.on&&x.id===thread.agent)
  const any=thread.agent==='auto'
  return s.tools.filter(x=>x.on&&(any||agent&&links(agent).includes(x.id)))
    .map(x=>({...x,write:!!x.write&&(any||agent?.access==='draft')}))
}
export async function audit({show,e}){
  const {events}=await getReport('mcpLog')
  show('MCP 调用记录','<p>本机服务最近 100 条，仅保留到重启。不会记录参数和结果。</p>'+
    (events.map(x=>'<p><b>'+e(x.tool)+' · '+e(x.status)+'</b><br>'+e(x.host)+' · '+(x.mode==='write'?'写入':x.mode?'只读':'测试')+' · '+e(new Date(x.when).toLocaleString())+'</p>').join('')||'暂无记录'))
}
export function connect(x,{show,e,modal,freshConfig},done,draft=''){
  if(!x?.on||!x.url)throw Error('请先启用连接并设置服务地址')
  const label=name=>'<p>'+e(x.name)+' · '+e(x.url)+'</p>'+name
  const edit=()=>document.getElementById('edit')
  const step=(title,body,fn,button)=>{
    show(title,label(body),async fd=>{
      const form=edit(),submit=form.querySelector('button.primary')
      if(submit.disabled)return
      submit.disabled=true
      try{freshConfig();await fn(fd,()=>modal.open&&form===edit())}
      catch(error){form.querySelector('#error').textContent=error.message}
      finally{submit.disabled=false}
    },button)
  }
  step('测试连接与发现工具','<p>仅读取工具目录，不会发送对话或调用工具。</p><label>MCP 终端口令<input type=password required name=code autocomplete=off></label>',async(fd,valid)=>{
    const auth={url:x.url,accessCode:fd.get('code'),approved:true}
    edit().elements.code.value=''
    const {tools}=await getReport('mcpList',auth)
    if(!valid())return
    freshConfig()
    const filter=x.tools.split(/\s+/).filter(Boolean)
    const list=tools.filter(t=>!filter.length||filter.includes(t.name))
    const allowed=t=>t.mode==='write'?x.write===true:x.allow===true
    show('连接成功 · '+list.length+' 个工具',label(list.map((t,i)=>
      '<section><h3>'+e(t.name)+' · '+(t.mode==='write'?'写入':'只读')+'</h3><p>'+e(t.description)+'</p>'+
      '<details><summary>参数定义</summary><pre>'+e(JSON.stringify(t.schema,null,2))+'</pre></details>'+
      (done?'<button type=button data-index="'+i+'" '+(allowed(t)?'':'disabled')+'>'+(allowed(t)?'填写参数':'未授权')+'</button>':'')+'</section>').join('')||'没有同时符合服务端和本机配置的工具。'))
    edit().onclick=ev=>{
      const t=list[ev.target.dataset.index]
      if(!t||!allowed(t)||!done)return
      const write=t.mode==='write'
      const fields=Object.keys(t.schema.properties||{})
      const simple=fields.length===1&&t.schema.properties[fields[0]].type==='string'
      const input=simple?'<label>'+e(fields[0])+'<textarea required name=payload maxlength=5000>'+e(draft)+'</textarea></label>':
        '<label>JSON 参数<textarea required name=payload maxlength=6000>'+e(JSON.stringify(Object.fromEntries(fields.map(k=>[k,''])),null,2))+'</textarea></label>'
      step(t.name+' · '+(write?'写入':'只读'),input+'<p>仅发送上述参数。结果会保留在本浏览器的当前对话中，不自动转发给模型。</p>',async(form,live)=>{
        const args=simple?{[fields[0]]:form.get('payload')}:JSON.parse(form.get('payload'))
        if(!args||Array.isArray(args)||typeof args!=='object')throw Error('请填写 JSON 对象')
        if(write&&!confirm('确认写入 '+x.name+' / '+t.name+'？\n'+JSON.stringify(args,null,2)))return
        freshConfig()
        const result=await getReport('mcpCall',{...auth,ticket:t.ticket,name:t.name,mode:t.mode,args,
          read:x.allow,write:x.write,confirmWrite:write?t.name:''})
        if(live())modal.close()
        done(t.name,result.text)
      },write?'核对写入':'确认查询')
    }
  },'获取工具列表')
}
