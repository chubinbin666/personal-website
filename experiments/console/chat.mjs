import {blank,create,close,activate,current,search,append,context,help,guideFor} from './chat-store.mjs'
import {check,run,active} from './state.mjs'

export function conversations(api){
  const {e,icon,mark,show,say,go,modal,opts,lab}=api
  const key='cbb-talk-1'
  let snapshot=localStorage.getItem(key)
  let db=JSON.parse(snapshot||'null')||blank(),dock=false,filter=''
  const root=document.createElement('div')
  root.id='chat'
  root.hidden=true
  document.body.append(root)
  const $=id=>document.getElementById(id)
  const pending=new Set()
  const btn=(action,title,i='',id='',cls='plain',hide=false)=>'<button type="button" class="'+cls+'" data-chat="'+action+'" data-value="'+e(id)+'" title="'+e(title)+'" aria-label="'+e(title)+'">'+icon(i)+(hide?'':e(title))+'</button>'
  const tool=(action,title,i,extra='')=>btn(action,title,i,'','plain '+extra,true)
  const note=t=>'<p class=muted>'+e(t)+'</p>'
  const state=()=>api.state()
  function save(){
    if(localStorage.getItem(key)!==snapshot){
      snapshot=localStorage.getItem(key)
      db=JSON.parse(snapshot||'null')||blank()
      paint()
      throw Error('另一窗口已更新对话，请核对后重试。')
    }
    const value=JSON.stringify(db)
    try{localStorage.setItem(key,value);snapshot=value}
    catch{throw Error('本机存储空间不足，请先导出对话。')}
  }
  function resize(){
    const v=visualViewport
    if(v){
      root.style.setProperty('--vh',v.height+'px')
      root.style.setProperty('--vy',v.offsetTop+'px')
    }
  }
  window.visualViewport?.addEventListener('resize',resize)
  window.visualViewport?.addEventListener('scroll',resize)
  function open(id,side=false){
    document.body.classList.remove('open')
    modal.close()
    if(id)activate(db,id)
    if(!current(db))create(db)
    dock=side
    save()
    root.hidden=false
    paint()
  }
  function hide(){root.hidden=true}
  function buttons(m,i){
    if(m.topic){
      const n=help[m.topic]
      return btn('jump','打开'+n[0].replace(/如何创建|如何接入|如何配置|如何安装|如何切换/,''),'ArrowUpRight',m.topic,'')+
        btn('guide',!m.step?'带我操作':'下一步','ChevronRight',i,'')+
        btn('form','直接新建','Plus',m.topic,'')
    }
    if(m.proposal)return btn('apply','查看修改','Pencil',i,'')
    if(m.record)return btn('archive','预览并归档','Folder',i,'')
    if(m.config)return btn('install','检查并创建技能','Blocks',i,'')
    if(m.jump)return btn('jump','查看配置','ArrowUpRight',m.jump,'')
    return ''
  }
  function paint(){
    if(root.hidden)return
    const t=current(db)
    if(!t)return hide()
    root.className=dock?'dock':''
    const s=state()
    const tabs=db.tabs.map(id=>{
      const title=db.threads.find(x=>x.id===id).title
      return '<div class="tab '+(id===t.id?'chosen':'')+'">'+btn('select',title,'',id)+btn('closeTab','关闭标签','X',id,'plain',true)+'</div>'
    }).join('')
    const ideas=[
      ['如何创建 Skill？','按当前工作台的步骤操作','Blocks'],
      ['如何接入飞书 MCP？','了解授权和测试流程','Cable'],
      ['生成老君山攻略','预览旅行草稿与行前清单','Map'],
      ['创建周报笔记技能','生成可编辑的技能模板','NotebookPen']]
    const welcome='<div class=welcome>'+mark('Sparkles')+'<h1>想聊点什么？</h1>'+note('每段对话独立保留草稿、历史与工具。')+'<div class=suggestions>'+ideas.map(([q,h,i],j)=>'<button data-chat="ask" data-value="'+e(q)+'">'+mark(i,j)+'<div><b>'+e(q)+'</b><small>'+h+'</small></div></button>').join('')+'</div></div>'
    const body=t.messages.map((m,i)=>'<div class="msg '+m.role+'">'+(m.role==='assistant'?mark('Sparkles'):'')+'<div class=bubble>'+e(m.text)+(m.source?note(m.source):'')+'<div>'+buttons(m,i)+'</div></div></div>').join('')
    const agent=s.agents.find(x=>x.id===t.agent)?.name||(t.agent==='auto'?'自动选择':'绑定失效')
    const model=t.model==='cloud'?'服务端模型':s.models.find(x=>x.id===t.model)?.name||'模型失效'
    const name=s.skills.find(x=>x.id===t.skill)?.name||'技能'
    root.innerHTML='<div class=strip>'+tool('menu','导航','Menu','onlyPhone')+tool('history','搜索历史','History')+'<div class=tabs>'+tabs+'</div>'+tool('new','新对话','Plus')+tool('size',dock?'展开聊天':'侧栏聊天','PanelLeft','wideOnly')+tool('hide','返回工作台','X')+'</div>'+
      '<div class="row chatTitle"><b>'+e(t.title)+'</b>'+tool('more','对话管理','Ellipsis')+'</div>'+
      '<div id=feed role=log><div>'+(body||welcome)+(pending.has(t.id)?note('正在等待模型回复…'):'')+'</div></div>'+
      '<div class=write><div id=pick class=pick hidden></div><div class=writer><textarea id=question aria-label="聊天内容" maxlength=3000 placeholder="发消息，/ 选技能，@ 选助手">'+e(t.draft)+'</textarea><div class=row><div class=toolrow>'+btn('prefs',model,'SlidersHorizontal')+btn('agents',agent,'Bot')+btn('skills',name,'Blocks')+btn('tools',t.tool==='none'?'禁用 MCP':'MCP','Cable')+'</div>'+btn('send','发送消息','ArrowUp','','primary',true)+'</div></div><small class=hint>'+(!lab?'本机体验 · 离线指导与示例操作，未连接通用模型':'本机实验 · 模型发送前需确认')+'</small></div>'
    $('feed').scrollTop=$('feed').scrollHeight
    root.querySelector('.chosen')?.scrollIntoView({inline:'nearest',block:'nearest'})
    const q=$('question')
    q.oninput=()=>{
      t.draft=q.value
      try{save()}catch(error){say(error.message)}
      if(/[/／@]$/.test(q.value))pick(q.value.endsWith('@')?'agents':'skills')
      else $('pick').hidden=true
    }
    q.onkeydown=ev=>{
      if(ev.key==='Enter'&&!ev.isComposing&&!ev.shiftKey){ev.preventDefault();handle('send')}
      if(ev.key==='Escape')$('pick').hidden=true
    }
    resize()
  }
  function pick(type){
    $('pick').hidden=false
    $('pick').innerHTML=btn('choose',type==='tools'?'不调用工具':'自动', '', type+':','')+state()[type].filter(x=>x.on).map(x=>btn('choose',x.name,'',type+':'+x.id,'')).join('')
  }
  function history(){
    show('历史对话','<input type=search id=findChat placeholder="搜索标题、正文或草稿" aria-label="搜索历史对话"><div id=matches></div>')
    const q=$('findChat')
    q.value=filter
    q.oninput=()=>{
      filter=q.value
      $('matches').innerHTML=search(db,filter).map(t=>'<div class="line"><button data-chat="select" data-value="'+t.id+'" class="grow plain" style="justify-content:start">'+e(t.title)+'</button><small>'+t.messages.length+' 条</small>'+btn('more','管理','Ellipsis',t.id,'plain',true)+'</div>').join('')||note('没有匹配的历史记录')
    }
    q.oninput()
    q.focus()
  }
  function localReply(t,q){
    const guide=guideFor(q,t)
    if(guide){
      const steps=help[guide.topic].slice(1)
      return {...guide,text:guide.step?guide.step+'. '+steps[guide.step-1]:steps.map((x,i)=>(i+1)+'. '+x).join('\n\n')}
    }
    if(/(新建|创建|生成|添加).*(技能|skill)/i.test(q)){
      const target=/旅行|景点|旅游/.test(q)?'travel':'notes'
      return {text:'已准备'+(target==='travel'?'旅行':'笔记')+'模板，可先修改名称与内容，再确认保存。',config:target}
    }
    const s=state()
    const change=q.match(/^(?:请|帮我|请帮我)?(启用|停用|关闭|删除|移除)(?:应用|技能|智能体|模型|工具)?[「“ ]?(.+?)[」” ]?$/)
    if(change){
      const choices=['apps','skills','agents','tools','models'].flatMap(k=>s[k].filter(x=>x.name===change[2]).map(x=>({k,x})))
      if(choices.length!==1)return {text:'请提供唯一的完整名称，例如“停用旅行示例库”。'}
      const {k,x}=choices[0]
      if(!x.on===!['启用'].includes(change[1])&&!/删除|移除/.test(change[1]))return {text:'当前已是这个状态。'}
      return {text:'准备'+change[1]+'「'+x.name+'」。不会删除已归档内容。请核对后确认。',proposal:{k,id:x.id,action:/删除|移除/.test(change[1])?'delete':'toggle',before:JSON.stringify(x)}}
    }
    if(/^(你好|您好|hi|hello|帮助)/i.test(q))return {text:'我能讲解工作台功能、查询本地记录、准备技能与草稿。通用问题需要先连接模型。'}
    if(/^(搜索|查找|查询)/.test(q)&&!q.includes('老君山')){
      const term=q.slice(2).replace(/^归档/,'').trim()
      const rows=s.records.filter(r=>term&&(r.title+' '+r.body).includes(term))
      return {text:rows.length?rows.slice(0,5).map(r=>r.title+' · '+r.body.slice(0,80)).join('\n'):'本机归档没有匹配项。当前未联网搜索。'}
    }
    if(/老君山|^(?:帮我)?(?:写|新建|创建|记录)?笔记/.test(q)){
      const agent=t.agent==='auto'?(q.includes('老君山')?'guide':'writer'):t.agent
      const a=active(s,'agents',agent)
      if(t.tool==='none'&&a.tool)throw Error('本会话已禁用工具。')
      if(!['none','auto'].includes(t.tool)&&a.tool!==t.tool)throw Error('这个助手没有绑定所选工具。')
      const result=run(s,agent,q,t.skill)
      if(result.answer)return {text:result.answer,source:result.source}
      return {text:result.title+'\n\n'+result.body,source:result.source,record:{q,agent,skill:t.skill,tool:t.tool}}
    }
    return {text:'这条问题需要通用模型或新的开发能力。当前为离线工作台，我可以保留这段需求供后续使用。',jump:'models'}
  }
  async function send(t,q){
    if(!q||pending.has(t.id))return
    const cloud=t.model==='cloud'
    const history=context(t)
    let code
    if(cloud){
      if(!lab)throw Error('此站未接通模型')
      if(!confirm('将向已配置的模型发送本条问题和本会话最近 '+history.length+' 条通用问答，可能产生费用。继续？'))return
      code=prompt('输入本机实验临时口令，请勿填写 API 密钥')
      if(!code)return
    }
    t.draft=''
    append(t,'user',q,{general:cloud})
    try{
      if(cloud){
        pending.add(t.id);save();paint()
        const response=await fetch('/commands',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({action:'chat',history,command:q,approved:true,accessCode:code}),signal:AbortSignal.timeout(32000)})
        const answer=await response.json()
        check(response.ok,answer.error||'模型请求失败')
        append(t,'assistant',answer.text,{general:true,source:answer.source})
      }else{
        check(active(state(),'models',t.model).local,'未连接该模型，请切换到离线规则或在本机服务配置模型。')
        const {text,...meta}=localReply(t,q)
        append(t,'assistant',text,meta)
      }
    }catch(err){
      if(cloud)t.messages.at(-1).general=false
      append(t,'assistant',err.message)
    }finally{
      pending.delete(t.id)
      if(db.threads.includes(t)){save();if(current(db)===t)paint()}
    }
  }
  async function handle(action,value=''){
    try{
      const t=current(db)
      const m=t?.messages[Number(value)]
      switch(action){
        case 'hide':return hide()
        case 'menu':document.body.classList.toggle('open');return
        case 'size':dock=!dock;paint();return
        case 'new':return open(create(db).id,dock)
        case 'select':return open(value,dock)
        case 'closeTab':close(db,value);save();paint();return
        case 'history':return history()
        case 'more':{
          const other=db.threads.find(x=>x.id===(value||t.id))
          show('对话管理','<label>标题<input name="title" maxlength="60" required value="'+e(other.title)+'"></label>'+
          btn('export','导出文本','Download',other.id)+btn('delete','删除对话','Trash2',other.id,'danger'),fd=>{
            const title=fd.get('title').trim();check(title,'请填写标题')
            other.title=title;save();modal.close();paint()
          },'保存标题')
          return
        }
        case 'export':return api.download('chat.txt',db.threads.find(x=>x.id===value).messages.map(x=>(x.role==='user'?'我':'助手')+'\n'+x.text).join('\n\n'))
        case 'delete':return show('删除对话？',note('仅删除本机此会话，已归档内容会保留。'),()=>{
          close(db,value,true);save();modal.close();paint()
        },'确认删除')
        case 'prefs':return show('会话模型',note('本次选择只影响当前会话。已登记的外部模型需要服务端适配才能调用。')+
          '<label>模型<select name=model>'+opts([...state().models.filter(x=>x.on),...(lab?[{id:'cloud',name:'服务端通用问答'}]:[])],t.model)+'</select></label>'+note('通用问答只发送本会话最近 12 条通用消息，不自动携带工具结果、资料或执行写入。'),fd=>{
          t.model=fd.get('model');save();modal.close();paint()
        })
        case 'skills':case 'agents':case 'tools':return pick(action)
        case 'choose':{
          const [type,id]=value.split(':')
          if(type==='agents'){t.agent=id||'auto';t.skill='';t.tool='auto'}
          if(type==='skills')t.skill=id
          if(type==='tools')t.tool=id||'none'
          t.draft=t.draft.replace(/[/／@]$/,'');save();paint();$('question').focus();return
        }
        case 'apply':{
          const {k,id,action,before}=m.proposal
          check(JSON.stringify(state()[k].find(x=>x.id===id))===before,'配置已变化，请重新发出指令')
          hide();go(k);return api.handle(action,id)
        }
        case 'archive':{
          const {q,agent,skill,tool}=m.record
          check(tool===t.tool&&skill===t.skill&&(t.agent==='auto'||agent===t.agent),'会话权限已变化，请重新生成')
          return api.preview(q,agent,skill)
        }
        case 'install':hide();go('skills');return api.makeSkill(m.config)
        case 'guide':{
          const step=m.step+1
          if(step>=help[m.topic].length)return handle('jump',m.topic)
          append(t,'assistant',step+'. '+help[m.topic][step],{step,topic:m.topic})
          save();go(m.topic);open(t.id,true)
          document.querySelector('article [data-act=new]')?.classList.add('guideFocus')
          return
        }
        case 'jump':hide();return go(value)
        case 'form':hide();return api.handle('new',value)
        case 'ask':case 'send':return await send(t,(value||t.draft).trim())
      }
    }catch(error){say(error.message)}
  }
  document.addEventListener('click',event=>{
    const b=event.target.closest('[data-chat]')
    if(b)handle(b.dataset.chat,b.dataset.value)
  })
  return {open,hide,newThread:()=>open(create(db).id),send(q){open(null,true);return handle('ask',q)}}
}
