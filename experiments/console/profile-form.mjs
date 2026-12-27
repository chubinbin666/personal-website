export function editProfile({op,id,vault,e,show,getReport,refresh}){
  const p=vault.profiles.find(row=>row.id===id)
  const money=(name,title,value,min=0.000001)=>'<label>'+title+'<input required type=number name="'+name+'" min="'+min+'" max="1000000" step="0.000001" value="'+e(value??'')+'"></label>'
  const title=op==='limit'?'月度预算':op==='removeProfile'?'删除模型':p?'更新密钥或单价':'添加对话模型'
  const target=op==='saveProfile'
  const html=op==='limit'?money('cap','每月上限（元，0 暂停所有生成）',vault.cap,0)+money('daily','每日上限（元，留空仅按月限制，0 暂停）',vault.daily,0).replace(' required','')+'<p>按北京时间自然月统计。生成前预留，未收到用量时保留预留金额。估算不保证与账单完全一致。</p>':
    op==='removeProfile'?'<p>确认从共享服务删除 '+e(id)+' 及其密钥？历史消息与已使用预算保留。</p>':
    (p?'<strong>'+e(id)+'</strong>':'<label>供应商<select name="provider">'+Object.keys(vault.targets).map(k=>'<option>'+e(k)+'</option>').join('')+'</select></label><label>模型 ID<input required maxlength="100" name="model"></label>')+
    '<p style="overflow-wrap:anywhere" id="endpoint"></p><label>API 密钥'+(p?'（留空沿用）':'')+'<input type="password" autocomplete="new-password" name="secret" maxlength="2048" '+(p?'':'required')+'></label>'+
    money('input','输入单价（元 / 百万 tokens）',p?.input)+money('output','输出单价（元 / 百万 tokens）',p?.output)
  const auth='<label>本机服务终端口令<input type="password" required name="accessCode" autocomplete="off"></label>'
  show(title,html+auth,async fd=>{
    const form=document.getElementById('edit'),submit=form.querySelector('[type=submit],button.primary')
    if(submit.disabled)return
    submit.disabled=true
    try{
      const args={approved:true,accessCode:fd.get('accessCode'),version:op==='limit'?vault.version:p?.version,id:p?.id}
      if(target)Object.assign(args,{model:p?.model||fd.get('model').trim(),provider:p?.provider||fd.get('provider'),
        secret:fd.get('secret').trim(),input:Number(fd.get('input')),output:Number(fd.get('output'))})
      if(op==='limit'){
        args.cap=Number(fd.get('cap'))
        args.daily=fd.get('daily')===''?null:Number(fd.get('daily'))
      }
      for(const field of form.querySelectorAll('[type=password]'))field.value=''
      await getReport(op,args)
      if(form.isConnected)form.closest('dialog').close()
      await refresh()
    }catch(error){form.querySelector('#error').textContent=error.message}
    finally{submit.disabled=false}
  },op==='removeProfile'?'确认删除':'保存到服务端')
  if(target){
    const select=document.querySelector('#edit select')
    const update=()=>document.getElementById('endpoint').textContent='发送地址 · '+(vault.targets[p?.provider||select.value]||'已停用')
    if(select)select.onchange=update
    update()
  }
}
