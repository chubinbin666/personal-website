import {editProfile} from './profile-form.mjs'
const key='cbb-model-prefs-v1'
const preferences=()=>new Map(JSON.parse(localStorage.getItem(key)||'[]'))
export const brand=id=>id.startsWith('deepseek/')?'DeepSeek':id.includes('/')?id.split('/')[0]:'OpenAI'
export const nameOf=id=>brand(id)+' · '+(preferences().get(id)?.alias||id.split('/').at(-1))
export const selectable=id=>!preferences().get(id)?.hidden
export async function getReport(action='modelReport',extras={}){
  const r=await fetch('/commands',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...extras})})
  const data=await r.json()
  if(!r.ok)throw Error(data.error||'读取失败')
  return data
}
export function estimate(stats,config){
  if(!stats||stats.calls===stats.unknown)return '暂无计费明细'
  if(![config.input,config.output].every(x=>Number.isFinite(x)&&x>=0))return '未设置单价'
  return '估算 ¥'+((stats.input*config.input+stats.output*config.output)/1e6).toFixed(6)
}
export async function center(el,{e,show,say,open}){
  const button=(act,id,title)=>'<button type="button" data-op="'+act+'" data-key="'+e(id)+'">'+title+'</button>'
  const data=await getReport()
  if(!el.isConnected)return
  const {models,providers,usage,remaining,vault}=data
  function draw(){
    const prefs=preferences()
    el.innerHTML='<h2>对话模型</h2><p>本机服务本次还可生成 '+remaining+' 次。下方模型卡片统计本次启动后的流式请求。</p>'+
      (vault?'<p><b>'+e(vault.month)+' · 已用及预留 ¥'+vault.spent.toFixed(6)+' / ¥'+vault.cap+'</b></p>'+
        '<p>今日已用及预留 ¥'+vault.today.toFixed(6)+(vault.daily==null?' · 仅限月预算':' / ¥'+vault.daily)+'</p>'+
        '<details><summary>本月用量明细 · 本机保存</summary>'+vault.usage.map(r=>'<p>'+e(r.model)+' · '+r.calls+' 次 · 输入 '+r.input+' / 输出 '+r.output+' tokens · 含预留 ¥'+(r.spent/1e6).toFixed(6)+' · 待核对 '+r.unknown+' 次</p>').join('')+'<small>自 V5.6 起按请求日期及当时单价记录。未返回用量时保留预留金额。</small></details>'+
        button('saveProfile','','添加对话模型')+' '+button('limit','','月度预算')+'<p>密钥加密保存于本机服务。模型与预算由连接此服务的设备共享。</p>':
      (providers.map(p=>button('test',p,'测试连接 · '+p)).join(' ')||'<p>尚未配置服务端密钥，请先查看接入步骤。</p>')+
      ' '+button('help','','接入步骤'))+' '+button('refresh','','刷新用量')+
      models.map(id=>{
        const cfg=prefs.get(id)||{},u=usage[id],profile=vault?.profiles.find(p=>p.id===id)
        return '<div class="line"><div class="grow"><b>'+e(nameOf(id))+'</b><p>'+e(id)+' · '+(cfg.hidden?'已隐藏':'可选择')+'</p>'+
          '<small>'+(u?.calls||0)+' 次 · 输入 '+(u?.input||0)+' / 输出 '+(u?.output||0)+' tokens · '+estimate(u,profile||cfg)+
          (u?.unknown?' · 另有 '+u.unknown+' 次用量未知':'')+'</small><p>'+
          (profile?button('probe',id,'测试生成')+' '+button('saveProfile',id,'密钥与单价')+' '+button('removeProfile',id,'删除模型'):button('price',id,'名称与单价'))+' '+button('hide',id,cfg.hidden?'恢复选择':'从选择器隐藏')+
          (cfg.hidden?'':' '+button('use',id,'新建对话'))+'</p></div></div>'
      }).join('')+'<p class="muted">按当前单价估算，未计缓存折扣或未知用量。以厂商账单为准。</p>'
  }
  draw()
  el.onclick=async event=>{
    const b=event.target.closest('[data-op]')
    if(!b)return
    const {op,key:id}=b.dataset
    function patch(values){
      const prefs=preferences()
      prefs.set(id,{...prefs.get(id),...values})
      localStorage.setItem(key,JSON.stringify([...prefs]))
      draw()
    }
    try{
      if(['saveProfile','removeProfile','limit'].includes(op))return editProfile({op,id,vault,e,show,getReport,refresh:()=>center(el,{e,show,say,open})})
      if(op==='refresh')return await center(el,{e,show,say,open})
      if(op==='help')return show('接入对话模型','<p>1. 网页管理模式需在服务端设置 LAB_VAULT_KEY 并重启，然后在模型管理中添加模型并设置预算。未启用时使用下列环境变量模式。</p><p>2. OpenAI 使用 LAB_MODEL_KEY 和 LAB_MODEL，其他 ID 填入 LAB_MODELS。DeepSeek 使用 LAB_DEEPSEEK_KEY 和 LAB_DEEPSEEK_MODELS。多个 ID 用英文逗号分隔。</p><p>3. 重启服务，测试连接并核对模型 ID。测试只读列表，生成能力需另行验证。</p>')
      if(op==='test'){
        if(!confirm('向 '+id+' 请求可见模型列表？不会发送聊天内容。'))return
        const accessCode=prompt('输入终端临时口令，请勿输入 API 密钥')
        if(!accessCode)return
        b.disabled=true
        const {ids}=await getReport('discover',{provider:id,approved:true,accessCode})
        show(id+' · 列表读取成功','<p>返回 '+ids.length+' 个模型（最多展示 200 个）。对话生成尚未验证。</p>'+ids.map(x=>'<p>'+e(x)+(models.includes((id==='DeepSeek'?'deepseek/':'')+x)?' · 已配置':'')+'</p>').join(''))
        return
      }
      if(!models.includes(id))return
      if(op==='probe'){
        const profile=vault.profiles.find(x=>x.id===id)
        return show('测试生成 · '+id,'<p>仅发送「只回复 OK」，不会附加历史、记忆或工具。消耗一次试用次数，可能产生费用。测试失败也可能保留预留金额。</p><p>'+e(profile.url)+'</p><label>终端临时口令<input required type=password name=accessCode autocomplete=off></label>',async fd=>{
          const form=document.getElementById('edit'),button=form.querySelector('button.primary')
          if(button.disabled)return
          button.disabled=true
          button.textContent='正在测试…'
          form.elements.accessCode.value=''
          try{
            const r=await getReport('probe',{approved:true,accessCode:fd.get('accessCode'),model:id,version:profile.version})
            if(form.isConnected&&form.closest('dialog').open)show('已收到完整回复','<p>'+r.elapsed+' ms · '+(r.usage?'输入 '+r.usage.input+' / 输出 '+r.usage.output+' tokens':'未报告用量，保留预留金额')+'</p>')
          }catch(err){
            form.querySelector('#error').textContent=err.message
            button.disabled=false
            button.textContent='重新测试'
          }finally{await center(el,{e,show,say,open}).catch(()=>say('请刷新核对用量'))}
        },'确认测试')
      }
      if(op==='use')return open(id)
      if(op==='hide')return patch({hidden:selectable(id)})
      if(op==='price'){
        const cfg=preferences().get(id)||{}
        const price=(key,label)=>'<label>'+label+'（元 / 百万 tokens）<input type=number min=0 max=1000000 step=any name="'+key+'" value="'+e(cfg[key]??'')+'"></label>'
        show(nameOf(id),'<label>显示名称<input name=alias maxlength=40 value="'+e(cfg.alias||'')+'"></label>'+price('input','输入')+price('output','输出')+'<p>留空表示未知，仅保存在此浏览器。</p>',fd=>{
          const n=k=>fd.get(k)===''?null:Number(fd.get(k))
          patch({alias:fd.get('alias').trim(),input:n('input'),output:n('output')})
          document.getElementById('modal').close()
        })
      }
    }catch(err){say(err.message)}finally{b.disabled=false}
  }
}
