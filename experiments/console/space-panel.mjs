import settings from './sync-config.mjs'
import {payload,decode,limit,bytes,memory,cloud} from './workspace.mjs'
import {check} from './state.mjs'

let client,session,busy=false
const size=n=>(n/1024).toFixed(1)+' KiB'
async function login(email,password){
  if(!client){
    await new Promise((resolve,reject)=>{
      const script=document.createElement('script')
      script.src='./sync-sdk.js'
      script.onload=resolve
      script.onerror=()=>reject(Error('账号组件加载失败'))
      document.head.append(script)
    })
    client=window.supabase.createClient(settings.url,settings.key,{auth:{persistSession:false,detectSessionInUrl:false,autoRefreshToken:false}})
  }
  const {data,error}=await client.auth.signInWithPassword({email,password})
  check(!error&&data.user,'登录失败，请检查工作台账号及同步服务')
  session={email,uid:data.user.id,remote:cloud(client,data.user.id)}
}
export function space(api,db,t,save,paint,verify,replace){
  const {e,show,say,modal,download,state}=api
  const button=(op,title,id='')=>'<button type=button data-space="'+op+'" data-id="'+e(id)+'">'+title+'</button>'
  const raw=()=>JSON.stringify(payload(db,state()))
  const backup=()=>download('cbb-workspace.json',raw())
  const revisionKey=()=> 'cbb-sync-version:'+settings.url+':'+session.uid
  const ownerKey='cbb-sync-account'
  const ownership=()=>settings.url+'/'+session.uid
  const remember=version=>{
    localStorage.setItem(ownerKey,ownership())
    localStorage.setItem(revisionKey(),version)
  }
  function restore(value,version){
    verify()
    const data=decode(value)
    if(!confirm('将替换本机聊天、草稿、记忆和配置，工具需重新授权。保留本机归档和家电清单。会下载一份本机明文备份。继续？'))return
    backup()
    replace(data)
    if(version)remember(version)
    else if(session)localStorage.removeItem(revisionKey())
    location.reload()
  }
  function render(message=''){
    const used=bytes(raw())
    const items=db.memories||[]
    const controls=!settings?'<p>此构建未连接云端，可使用本机备份。</p>':session?
      '<p>'+e(session.email)+' · 刷新后需重新登录</p>'+button('inspect','云端用量')+button('push','上传本机')+button('pull','拉取云端')+button('clear','删除云端副本')+button('logout','退出同步'):
      button('login','登录工作台账号')
    show('记忆与同步','<div class=space><p role=status>'+e(message)+'</p><h3>长期记忆 · '+items.length+' / 50</h3>'+
      '<p>只保存手动添加的偏好。启用后，每次通用模型问答前会列出即将发送的内容。临时聊天和周报不读取。</p>'+
      items.map(m=>'<div class=line><span class=grow>'+e(m.text)+'</span>'+button('edit','编辑',m.id)+button('remove','删除',m.id)+'</div>').join('')+
      button('edit','添加记忆')+button('toggle',t.useMemory?'关闭本会话记忆':'启用本会话记忆')+
      '<h3>同步与备份</h3><progress max="'+limit+'" value="'+used+'"></progress><p>本机快照 '+size(used)+' · 云端每账号上限 1 MiB，非套餐余额。</p>'+
      '<p>手动同步聊天文本、草稿、记忆、助手和模型、技能、MCP、应用配置。含聊天中已有的工具返回内容。密钥库、授权、归档与临时聊天不包含在内。</p>'+
      controls+'<p>'+button('backup','导出备份')+button('restore','恢复备份')+'</p><small>备份是明文。退出同步不会清除本机数据，请只在私人设备使用。</small></div>')
    document.querySelector('#edit .space').onclick=async event=>{
      const b=event.target.closest('[data-space]')
      if(!b||busy)return
      const {space:op,id}=b.dataset
      try{
        verify()
        const row=items.find(m=>m.id===id)
        if(op==='edit')return show(row?'编辑记忆':'添加记忆','<label>希望助手记住什么？<textarea name=memory required maxlength=300 placeholder="例如，优先用中文回答，先给结论。">'+e(row?.text||'')+'</textarea></label>',fd=>{
          verify()
          const text=memory(fd.get('memory'))
          if(row)row.text=text
          else {check(items.length<50,'最多 50 条记忆');items.push({id:crypto.randomUUID(),text})}
          db.memories=items;save();render('已保存到本机')
        },'保存记忆')
        if(op==='remove'&&confirm('删除这条本机记忆？再次上传后才会更新云端。')){
          db.memories=items.filter(x=>x.id!==id);save();return render('已删除')
        }
        if(op==='toggle'){t.useMemory=!t.useMemory;save();paint();return render()}
        if(op==='backup')return backup()
        if(op==='restore'){
          const picker=document.createElement('input')
          picker.type='file';picker.accept='.json'
          picker.onchange=async()=>{
            try{
              const file=picker.files[0]
              if(!file)return
              check(file.size<=8*limit,'备份文件过大')
              restore(await file.text())
            }catch(err){say(err.message)}
          }
          return picker.click()
        }
        if(op==='login')return show('登录同步服务','<p>仅本页会话有效。登录不会自动上传。</p><label>邮箱<input type=email required name=email></label><label>密码<input type=password name=password autocomplete=current-password required></label>',async fd=>{
          if(busy)return
          busy=true
          document.querySelector('#edit [name=password]').value=''
          try{await login(fd.get('email'),fd.get('password'));render('已登录，请选择同步方向')}
          catch(err){say(err.message)}finally{busy=false}
        },'登录')
        if(!session||op==='remove')return
        busy=true;b.disabled=true
        if(op==='logout'){session=null;await client.auth.signOut({scope:'local'});return render('已退出同步')}
        const revision=localStorage.getItem(revisionKey())
        if(op==='push'){
          const owner=localStorage.getItem(ownerKey)
          check(!owner||owner===ownership(),'本机数据已关联其他账号，请勿跨账号上传')
          check(used<=limit,'快照超过上限，请先导出再清理聊天')
          if(!confirm('上传至 '+session.email+'？含全部普通对话与草稿，请先检查敏感信息。'))return
          const saved=await session.remote.push(raw(),revision)
          remember(saved.revision)
          return render('已上传 · '+new Date(saved.updated_at).toLocaleString())
        }
        if(op==='clear'){
          if(!confirm('删除 '+session.email+' 的同步副本？保留本机数据。'))return
          await session.remote.clear(revision)
          localStorage.removeItem(revisionKey())
          return render('云端副本已删除')
        }
        const remote=await session.remote.read()
        if(!remote)return render('当前账号没有可读取的云端副本')
        if(op==='pull')return restore(remote.payload,remote.revision)
        const n=bytes(remote.payload)
        render('云端已用 '+size(n)+' · 剩余 '+size(limit-n)+' · '+new Date(remote.updated_at).toLocaleString())
      }catch(err){say(err.message)}
      finally{b.disabled=false;busy=false}
    }
  }
  render()
}
