import {addWeekly} from './weekly.mjs'
import {connect,audit,links} from './mcp-panel.mjs'
import {center} from './model-center.mjs'
import {conversations} from './chat.mjs'
import {initial,types,names,icons,validate,resolve,run,active,importConfig,check,safeUrl} from './state.mjs'
import {parseSkill,pack,unpack,revise,category,bindings} from './skill-kit.mjs'
import shapes from './assets/icons.mjs'
import bundle from './bundle.mjs'

const lab=location.hostname==='127.0.0.1'&&location.pathname==='/console/'
const $=id=>document.getElementById(id),modal=$('modal'),key='cbb-hub-local-v1'
const e=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const icon=n=>n?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+shapes[n]+'</svg>':''
const mark=(name,i=0)=>'<div class="mark m'+i+'">'+icon(name)+'</div>'
const B=(text,act,id='',ico='',cls='')=>'<button type="button" data-act="'+act+'" data-id="'+e(id)+'" class="'+cls+'" title="'+e(text)+'">'+icon(ico)+'<span>'+e(text)+'</span></button>'
const row=(a,b)=>'<div class=row>'+a+b+'</div>'
const label=type=>names[types.indexOf(type)]
const opts=(arr,value)=>arr.map(x=>'<option value="'+e(x.id)+'" '+(x.id===value?'selected':'')+'>'+e(x.name)+(x.on===false?'（停用）':'')+'</option>').join('')
const info=t=>'<div class=info>'+e(t)+'</div>'
const flex=t=>'<div class=flex>'+t+'</div>'
const small=t=>'<small>'+e(t)+'</small>'
const line=(n,desc,action,id,ico,i)=>'<button class=line data-act="'+action+'" data-id="'+e(id)+'">'+mark(ico,i)+'<div class=grow><b>'+e(n)+'</b>'+small(desc)+'</div>'+icon('ChevronRight')+'</button>'
let s=JSON.parse(localStorage.getItem(key)||'null')||initial()
let lastArchive=''
let page='home',selected='',text='',override='',formAction,timer
const get=(t,id)=>s[t].find(x=>x.id===id)
const item=id=>get(page,id)
const nav=(p,n,i)=>B(n,'nav',p,i,p===page?'active':'')
function say(t){
  const box=modal.open?$('error'):$('notice')
  box.textContent=t
  clearTimeout(timer)
  timer=setTimeout(()=>box.textContent='',4000)
}
function show(title,html,submit,save='确认保存'){
  formAction=submit
  modal.innerHTML=row('<h2>'+e(title)+'</h2>',B('关闭','close','','X','plain'))+'<form id=edit>'+html+'<p id=error class=danger role=alert></p>'+(submit?'<div class=actions><button class=primary>'+save+'</button>'+B('取消','close')+'</div>':'')+'</form>'
  if(!modal.open)modal.showModal()
  modal.scrollTop=0
}
function persist(message,change){
  check(savedSnapshot===localStorage.getItem(key),"配置已在其他窗口更新，请刷新")
  const next=structuredClone(s)
  change(next)
  next.events.unshift({message,time:new Date().toLocaleString('zh-CN',{hour12:false})})
  next.events.length=Math.min(100,next.events.length)
  localStorage.setItem(key,JSON.stringify(next))
  savedSnapshot=JSON.stringify(next)
  s=next
  modal.close()
  render()
  say(message)
}
function go(p,id=''){
  chats.hide()
  modal.close()
  page=p
  selected=id
  document.body.classList.remove('open')
  render()
  scrollTo(0,0)
}
function render(){
  const links=types.map((t,i)=>nav(t,names[i],icons[i]))
  const appLinks=s.apps.filter(x=>x.on).map(x=>B(x.name,'app',x.id,x.id==='notes'?'NotebookPen':x.id==='travel'?'Map':'Globe',page==='open'&&selected===x.id?'active':'')).join('')
  $('shell').innerHTML='<aside><div class=brand>'+mark('Layers')+'<span>CBB Home</span></div>'+nav('home','工作台','House')+B('智能对话','chat','','Sparkles')+B('历史对话','history','','History')+nav('records','已归档','Folder')+nav('learn','使用指南','FileText')+'<small>我的应用</small>'+nav('property','房产','House')+appLinks+links.pop()+'<details class=manage '+(types.slice(0,4).includes(page)?'open':'')+'><summary>智能管理</summary>'+links.join('')+'</details>'+'<div style="flex:1;min-height:24px"></div>'+nav('logs','操作记录','History')+nav('settings','设置','Settings')+'</aside><main><header>'+B('','menu','','PanelLeft','plain')+
  '<form id=command>'+icon('Sparkles')+'<input id=q maxlength=2000 placeholder="问点什么，/ 选技能" aria-label="指令" value="'+e(text)+'"><select aria-label="智能体" id=agent>'+opts(s.agents,s.current)+'</select><button class=primary aria-label="发送">'+icon('ArrowUp')+'</button></form><div class="tag pc">本机体验</div>'+B('','new','','Plus','plain')+'</header><article id=view></article></main>'
  document.querySelector('[data-act=menu]').setAttribute('aria-label','导航')
  document.querySelector('[data-act=new]').setAttribute('aria-label','新建')
  $('view').innerHTML=view()
  if(page==='property')$('q').placeholder='添加电视、查询清单或移动设备'
  if(page==='open'&&selected==='travel')$('q').placeholder='试试「生成老君山攻略」'
  if(page==='skills'){
    const filter=()=>{
      const term=$('filterSkills').value.trim().toLowerCase()
      const list=s.skills.filter(x=>(!$('kind').value||category(x)===$('kind').value)&&(x.name+' '+x.source).toLowerCase().includes(term))
      $('skillGrid').innerHTML=list.map(card).join('')||info('暂无匹配技能')
    }
    $('filterSkills').oninput=filter
    $('kind').onchange=filter
  }
  $('q').oninput=ev=>{
    text=ev.target.value
    if(/[\/／]$/.test(text)){
      text=text.slice(0,-1)
      $('q').value=text
      show('本次使用的技能',B('跟随智能体','skill','')+s.skills.filter(x=>x.on&&parseSkill(x.source).target!=='prompt').map(x=>line(x.name,parseSkill(x.source).description,'skill',x.id,'Blocks',1)).join(''))
    }
  }
  $('agent').onchange=ev=>{override='';const id=ev.target.value;persist('切换智能体',d=>d.current=id)}
  if(override)$('view').insertAdjacentHTML('afterbegin',B('技能 · '+get('skills',override)?.name+' ×','skill',''))
  let frame=$('notes')
  const opened=page==='open'&&selected==='notes'&&get('apps','notes')?.on&&bundle.notes
  if(opened&&!frame){
    frame=document.createElement('iframe')
    frame.id='notes';frame.title='个人笔记';frame.src='notes.html'
    document.body.append(frame)
  }
  if(frame)frame.hidden=!opened
  $('view').hidden=!!opened
  if(page==='models'&&lab){
    const el=document.createElement('section')
    el.className='panel'
    el.id='liveModels'
    el.textContent='正在加载对话模型…'
    $('view').querySelector('h1').parentElement.after(el)
    center(el,{e,show,say,open:id=>chats.withModel(id)}).catch(()=>el.textContent='读取失败，请检查本机服务。')
  }
}
function art(){
  let paths=''
  for(let i=0;i<30;i++)paths+='<path d="M -50 '+(190+i*4)+' C 140 '+(285-i*8)+' 240 '+(-110+i*9)+' 530 '+(100+i*4)+'" stroke="white" opacity=".29" fill="none"/>'
  return '<svg viewBox="0 0 500 230" preserveAspectRatio="none">'+paths+'<circle cx="304" cy="94" r="58" fill="#b6ceff" fill-opacity=".12" stroke="#ccdfff" stroke-opacity=".6"/><path d="M304 59Q306 92 337 94Q306 96 304 129Q302 96 271 94Q302 92 304 59" fill="white"/></svg>'
}
function history(limit=100){
  return '<div class="panel list">'+(s.events.slice(0,limit).map(x=>'<div class=line>'+icon('Clock3')+'<div class=grow>'+e(x.message)+'</div>'+small(x.time)+'</div>').join('')||'<p class=muted>暂无操作记录</p>')+'</div>'
}
function home(){
  return '<div class=hero>'+art()+'<small>个人工作台　 /　 CBB HOME</small><h1>今天，从哪里开始？</h1><p>在顶部输入一句话，或直接打开常用应用。</p>'+flex(B('新建对话','newChat','','Sparkles')+B('写一篇笔记','demo','notes','NotebookPen')+B('规划老君山之旅','demo','travel','Map'))+'</div><h2>管理中心</h2><div class=deck>'+
  types.map((t,i)=>'<button class=tile data-act=nav data-id="'+t+'">'+row(mark(icons[i],i),icon('ArrowUpRight'))+'<b>'+names[i]+'</b>'+small(s[t].length+' 项配置')+'</button>').join('')+'</div><div class=cols><div>'+row('<h2>常用应用</h2>',B('管理','nav','apps','','plain'))+'<div class="panel list">'+s.apps.filter(x=>x.on).map(x=>line(x.name,x.local?'内置应用 · '+x.version:new URL(x.url).hostname,'app',x.id,x.id==='notes'?'NotebookPen':'Globe',x.id==='notes'?0:1)).join('')+line('添加网站','接入独立开发的应用','new','apps','Plus',4)+'</div></div><div>'+row('<h2>最近操作</h2>',B('查看全部','nav','logs','','plain'))+(s.events.length?history(3):'<div class="panel list">'+line('配置你的第一个智能体','选择模型、技能与应用权限','new','agents','Bot',0)+line('导入技能','查看模板并试运行','nav','skills','Blocks',1)+'</div>')+'</div></div>'
}
function summary(x){
  if(page==='agents')return [get('apps',x.app)?.name,bindings(x).map(id=>get('skills',id)?.name).join('、'),links(x).map(id=>get('tools',id)?.name).join('、'),x.access==='draft'?'可预览并保存':'只读'].filter(Boolean).join(' · ')
  if(page==='models')return x.model+' · '+(x.local?'本地运行':'预算参考 ¥'+x.budget)+(s.model===x.id?' · 默认':'')
  if(page==='skills')return category(x)+' · V'+(x.rev||1)+' · '+parseSkill(x.source).description
  if(page==='tools')return (x.tools||'自动发现')+' · '+(x.allow?'允许读取':'禁止读取')+(x.write?' · 写入需确认':'')
  return x.version+' · '+(x.local?'内置应用':new URL(x.url).hostname)
}
function card(x){
  const i=types.indexOf(page)
  let status=!x.on?'已停用':(['models','tools'].includes(page)&&!x.local)?'未连接':x.local?'本机可用':'已启用'
  if(x.on&&page==='tools'&&!x.allow&&!x.write)status='未授权'
  if(x.on&&page==='tools'&&!x.local&&(x.allow||x.write))status=lab?'按需连接':'仅配置'
  if(x.on&&page==='agents')try{
    const a=resolve(s,x.id)
    if(!a.model.local||a.tool&&!a.tool.local||!a.app.local)status='未连接'
  }catch{status='绑定失效'}
  const canEdit=!x.local||page==='tools'
  const b=(n,k)=>B(n,k,x.id)
  return '<section class=card>'+row(mark(icons[i],i),'<span class="tag '+(['已启用','本机可用'].includes(status)?'ok':'')+'">'+status+'</span>')+'<h3>'+e(x.name)+'</h3><div class=muted>'+e(summary(x))+'</div><div class=actions>'+
    (x.on?b(page==='apps'?'打开':page==='agents'?'使用':'测试',page==='apps'?'app':page==='agents'?'choose':'test'):'')+(canEdit?b('编辑','edit'):'')+
    (page==='models'&&x.on&&x.id!==s.model?b('设默认','default'):'')+
    (page==='skills'||page==='apps'&&!x.local?b('导出','export'):'')+b(x.on?'停用':'启用','toggle')+(page==='skills'&&x.history?.length?b('版本记录','versions')+b('回退','previousSkill'):x.previous?b('回退','rollback'):'')+(!x.local?b('删除','delete'):'')+'</div></section>'
}
const examples=['客厅新增一台海信电视','生成老君山攻略','创建旅行攻略技能','如何接入飞书 MCP？','查看家电清单','修改旅行行前清单技能']
function learn(){
  const tasks=[
    ['房产','记下新买的电视','核对品牌和房间，点「确认新增」，再打开房产清单。可在原对话撤销。'],
    ['旅行','做一份老君山攻略','预览草稿，编辑标题和正文，确认归档后在旅行中查看。路线是示例。'],
    ['Skill','创建旅行模板','核对模板并保存。在智能体中编辑旅行规划师，绑定技能，聊天时输入 / 选择。'],
    ['MCP','了解飞书连接','查看接入步骤。体验站不能登录飞书，可在连接向导中测试本地示例库。']]
  return '<h1>想先试哪件事？</h1>'+info('模型对话中输入「/应用 查看家电清单」可在本机处理，不发给模型。每个示例会开启一段本地对话。示例仅存当前浏览器，请勿输入隐私或密钥。')+
  '<div class=grid>'+tasks.map(([tag,title,hint],i)=>'<section class="card lesson"><small>'+tag+'</small><h3>'+title+'</h3><p>'+hint+'</p>'+B('试一试','example',String(i),'ArrowUpRight','primary')+'</section>').join('')+'</div>'+
  '<h2>各模块怎么配合？</h2><div class="panel guideList">'+[
    ['智能体','选一个分工，例如旅行规划师。它负责关联应用、技能和工具。','agents'],
    ['技能','设置输出格式。在聊天中说「修改旅行行前清单技能」可打开编辑器。','skills'],
    ['MCP 连接','提供外部资料。外部服务需单独授权。','tools'],
    ['模型管理','决定谁来回答。在本机服务的对话模型区配置。仅登记地址不会连接模型。','models'],
    ['应用管理','安装独立网页入口。添加链接不会自动获得网站数据权限。','apps'],
    ['已归档','查找确认保存的草稿。专业笔记单独保存。','records']
  ].map(([name,hint,id])=>line(name,hint,'nav',id,'ArrowUpRight',0)).join('')+'</div>'
}
function view(){
  if(page==='learn')return learn()
  if(page==='property'){
    const items=chats.inventory()
    return row('<h1>房产</h1>',B('添加电视示例','example','0','Plus','primary'))+info('在顶部说「客厅新增一台海信电视」，确认后清单会更新。修改或删除也需要确认。')+
    '<h2>家电清单 · '+items.length+'</h2><div class="panel list">'+(items.map(x=>line(x.name,x.room+' · 家用电器','device',x.id,'House',0)).join('')||'<p>这里还没有设备。先添加一台示例电视。</p>')+'</div>'+B('在聊天里查看清单','example','4','Sparkles')
  }
  if(page==='home')return home()
  if(page==='logs')return '<h1>操作记录</h1>'+info('仅保留此浏览器最近 100 次操作。记录不含指令正文。')+history()
  if(page==='settings')return '<h1>设置</h1>'+(lab?'<a href="/ai/">进入本机指令与授权服务</a>':'')+info('个人体验站 · 仅在当前浏览器保存，清理站点数据会移除记录。请勿输入密钥或个人隐私。')+B('切换应用导航','menu','','PanelLeft')+B('导出配置备份','backup','','Download')+B('恢复配置备份','restore','','Upload')+'<p>备份包含五个中心的配置。独立笔记与归档内容不包含在内。</p>'
  if(page==='records')return '<h1>已归档</h1>'+info('这里保存智能体生成的本地草稿副本，与专业笔记独立。')+records()
  if(page==='open'){
    const app=active(s,'apps',selected)
    if(!app.local)return '<h1>'+e(app.name)+'</h1>'+info('独立站点 · 未授权读取或修改数据')+'<a href="'+e(safeUrl(app.url))+'" target="_blank" rel="noopener noreferrer">打开 '+e(new URL(app.url).hostname)+' ↗</a>'
    return row('<h1>'+app.name+'</h1>',B('生成草稿','demo',app.id,'Sparkles','primary'))+info(app.id==='travel'?'内置老君山示例 · 路线未经核实，不可导航。':'当前为轻量笔记归档。')+records(app.id)
  }
  if(page==='skills')return row('<h1>Skills</h1>',flex(B('导入','import','','Upload')+B('导出技能包','pack','','Download')+B('新建','new','skills','Plus','primary')))+
    info('导入 SKILL.md 或 CBB JSON 技能包。技能包默认停用。通用指令仅用于模型问答。')+
    '<div class="skillFilters"><input type=search id=filterSkills placeholder="搜索技能名称、说明或正文" aria-label="搜索技能"><select id=kind aria-label="分类"><option value="">全部分类</option><option>笔记</option><option>旅行</option><option>通用指令</option></select></div><div id=skillGrid class=grid>'+s.skills.map(card).join('')+'</div>'
  const tips=['选择一个智能体，在顶部直接使用。保存前需确认。','导入或编辑 SKILL.md 文本模板。输入 / 可临时切换。',lab?'服务端许可地址支持自动发现。导入后请先编辑权限并启用。':'此体验站只保存配置，外部调用需运行本机实验服务。','以下为智能体配置草稿。新建仅登记地址和预算，不会向此地址发送请求。','可导入清单或登记独立网站。外部网站在新标签打开，应用更新后可回退。']
  return row('<h1>'+label(page)+'</h1>',flex((page==='tools'?B('连接向导','wizard','','Cable'):'')+(page==='tools'&&lab?B('调用记录','mcpLog','','History'):'')+(['skills','tools','apps'].includes(page)?B('导入','import','','Upload'):'')+B(page==='apps'?'安装应用':'新建','new',page,'Plus','primary')))+info(tips[types.indexOf(page)])+'<div class=grid>'+s[page].map(card).join('')+'</div>'
}
function records(app){
  const last=s.records.find(x=>x.id===lastArchive&&(!app||x.app===app))
  return (last?'<div class="panel">'+small('刚刚保存到本机 · '+last.destination)+flex(B('打开结果','record',last.id,'FileText')+B('撤销归档','undoArchive',last.id,'RotateCcw'))+'</div>':'')+'<div class="panel list">'+(s.records.filter(x=>!app||x.app===app).map(x=>line(x.title,x.destination,'record',x.id,'FileText',0)).join('')||'<p>暂无归档</p>')+'</div>'
}
function editor(id,seed={}){
  const original=item(id)
  const x=original||{id:crypto.randomUUID(),on:true,version:'1.0.0',source:bundle.templates[0],model:page==='agents'?'auto':'',budget:0,...seed}
  const input=(k,n,req=true,kind='text')=>'<label>'+n+'<input name="'+k+'" type="'+kind+'" value="'+e(x[k])+'" '+(req?'required':'')+' maxlength="300"></label>'
  const area=(k,n)=>'<label>'+n+'<textarea name="'+k+'" required maxlength="3000">'+e(x[k])+'</textarea></label>'
  const select=(k,n,arr)=>'<label>'+n+'<select name="'+k+'">'+opts(arr,x[k])+'</select></label>'
  const optional=[{id:'',name:'不绑定'}]
  let html=input('name','名称')
  if(page==='agents')html+=select('model','模型',[{id:'auto',name:'跟随默认'},...s.models])+select('app','应用',s.apps)+select('skill','默认模板',optional.concat(s.skills.filter(k=>parseSkill(k.source).target!=='prompt')))+select('tool','默认只读工具',optional.concat(s.tools))+select('access','操作范围',[{id:'read',name:'只读'},{id:'draft',name:'查询及确认保存'}])
  if(page==='agents')html+='<fieldset><legend>附加 MCP 连接</legend>'+s.tools.filter(k=>!k.local).map(k=>'<label><input type=checkbox name=connections style="width:auto" value="'+e(k.id)+'" '+(x.connections?.includes(k.id)?'checked':'')+'> '+e(k.name)+'</label>').join('')+'</fieldset>'
  if(page==='agents')html+='<fieldset><legend>附加技能 · 含默认模板最多 5 项</legend>'+s.skills.map(k=>'<label><input type=checkbox name=extra style="width:auto" value="'+e(k.id)+'" '+(x.extra?.includes(k.id)?'checked':'')+'> '+e(k.name)+' · '+category(k)+(k.on?'':'（已停用）')+'</label>').join('')+'</fieldset>'
  if(page==='skills')html+=area('source','技能内容')+B('笔记模板','template','0')+B('旅行模板','template','1')+B('通用指令','promptTemplate')+info('通用指令用纯文本正文。笔记或旅行模板保留原占位符。发送模型前请核对全文。')
  if(page==='models')html+=input('model','模型 ID')+input('url','服务地址（无密钥）',true,'url')+input('budget','每月预算参考（元）',true,'number')
  if(page==='tools')html+=(x.local?info('只读工具 · lookup') :input('url','服务地址（无凭据）',true,'url')+area('tools','工具白名单，每行一个，留空自动发现').replace(' required','')+'<label><input name=write type=checkbox '+(x.write?'checked':'')+'>允许逐次确认写入</label>')+'<label><input name="allow" type=checkbox '+(x.allow?'checked':'')+'>允许只读查询</label>'
  if(page==='apps')html+=input('url','HTTPS 入口',true,'url')+input('version','版本号')+info('仅安装独立打开入口，不执行网站代码，不授予数据访问权限。')
  show((original?'编辑':'新增')+' · '+label(page),html,fd=>{
    let data={...x,...Object.fromEntries([...fd].map(([k,v])=>[k,v.trim()]))}
    if(page==='agents')data.extra=fd.getAll('extra').filter(v=>v!==data.skill)
    if(page==='agents')data.connections=fd.getAll('connections').filter(id=>id!==data.tool)
    if(page==='tools'){
      data.allow=fd.has('allow')
      data.write=!x.local&&fd.has('write')
      if(original&&original.url!==data.url){data.allow=false;data.write=false}
    }
    if(page==='models')data.budget=Number(data.budget)
    if(original&&page==='skills')data=revise(data,original)
    else if(original){const {previous,...before}=original;data.previous=before}
    if(page==='apps'&&data.manifestId)check(!s.apps.some(y=>y.manifestId===data.manifestId&&y.id!==data.id),'清单 ID 重复，请编辑已有入口')
    validate(s,page,data)
    persist('已保存 '+data.name,d=>{if(original)d[page][d[page].findIndex(y=>y.id===id)]=data;else d[page].push(data)})
  })
}
function test(x){
  if(lab&&page==='tools'&&!x.local)return connect(x,{show,e,modal,freshConfig:()=>check(savedSnapshot===localStorage.getItem(key),'配置已变化，请刷新')})
  if(lab&&page==='tools'&&x.local){
    show('测试本机 MCP',info('请先在本机指令服务授权 HTTP 或 stdio。测试只查询老君山示例，不会自动授权。')+'<a href="/ai/" target="_blank" rel="noopener">打开本机授权页面</a>',()=>testConnection().catch(error=>show('未连接',info(error.message))),'开始测试')
    return
  }
  let report='配置格式正确。'
  if(page==='skills'){
    const parsed=parseSkill(x.source)
    report=parsed.template.replace(/{{(title|body|route|checklist)}}/g,(_,key)=>({title:'周末',body:'晨间散步',route:'入口 → 中天门',checklist:'携带饮水'})[key])
  }else if(!x.local)report+=' 当前未连接外部服务，未测试可达性。'
  else if(page==='tools')report=x.allow?'本机查询成功 · 老君山出行前需确认索道运营时间。':'查询被拒绝 · 只读权限未开启'
  else report=run({...s,agents:[{id:'test',app:'notes',model:x.id,access:'draft',on:true}]},'test','笔记：测试：规则可用').body
  persist('测试 '+x.name,d=>{})
  show('测试结果','<pre>'+e(report)+'</pre>')
}
function preview(cmd,agent,chosen){
  check(savedSnapshot===localStorage.getItem(key),'请刷新以应用最新权限')
  const args=()=>run(s,agent,cmd,chosen)
  const data=args()
  if(data.answer){
    persist('查询旅行示例库',()=>{})
    return show('查询结果',info(data.source)+'<p>'+e(data.answer)+'</p>')
  }
  show('预览 · '+data.destination,small(data.source)+'<label>标题<input name=title required maxlength=120 value="'+e(data.title)+'"></label><label>正文<textarea style="min-height:240px" maxlength=9000 name=body required>'+e(data.body)+'</textarea></label>'+small('仅写入本机「已归档」，不覆盖专业笔记。'),fd=>{
    check(localStorage.getItem(key)===savedSnapshot,'其他窗口更新了权限，请刷新再试')
    args()
    const record={...data,id:crypto.randomUUID(),title:fd.get('title').trim(),body:fd.get('body').trim()}
    check(record.title&&record.body,'请填写标题与正文')
    text='';override=''
    persist('已归档 · '+data.destination,d=>{d.records.unshift(record)})
    lastArchive=record.id
    go(record.app==='travel'?'open':'records',record.app==='travel'?'travel':'')
    say('已保存到本机 · '+record.title)
  },'确认归档')
}
function download(filename,body){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([body],{type:'text/plain;charset=utf-8'}))
  a.download=filename;a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
function restore(raw){
  check(raw.format==='cbb-console-1','不支持此备份')
  const next={...initial(),...Object.fromEntries(types.map(t=>[t,raw[t]])),model:raw.model,current:raw.current}
  for(const t of types){
    check(Array.isArray(next[t])&&next[t].length<=100,'备份格式不正确')
    for(const x of next[t]){
      check(typeof x.id==='string'&&/^[a-z0-9-]+$/.test(x.id)&&next[t].filter(y=>y.id===x.id).length===1,'ID 无效')
      const known=initial()[t].find(r=>r.local&&r.id===x.id)
      check(!!known===!!x.local&&typeof x.on==='boolean','无效的内置应用或状态')
      if(known)Object.assign(x,known,{on:x.on,allow:t==='tools'?x.allow===true:undefined})
      delete x.previous
      delete x.history
      delete x.rev
      if(t==='tools'&&!x.local){x.write=false;x.allow=false}
      if(t==='tools')check(typeof x.allow==='boolean','请核对工具授权')
      if(t==='agents'){
        check(['read','draft'].includes(x.access),'无效权限')
        const all=structuredClone(next)
        for(const name of types)all[name].forEach(entry=>entry.on=true)
        all.tools.forEach(tool=>tool.allow=true)
        validate(all,t,x)
      }else validate(next,t,x)
    }
  }
  active(next,'models',next.model)
  active(next,'agents',next.current)
  show('恢复五个中心的配置',info('当前配置将被替换。归档和专业笔记保持不变。'),()=>{
    override=''
    persist('已恢复配置',d=>{for(const k of [...types,'current','model'])d[k]=next[k]})
  },'确认替换')
}
function fileImport(){
  const input=document.createElement('input')
  input.type='file'
  input.accept=page==='skills'?'.md,.json':'.json'
  input.onchange=async()=>{
    try{
      const f=input.files[0]
      if(!f)return
      check(f.size<300000,'文件太大')
      const raw=await f.text()
      if(page==='skills'&&/\.json$/i.test(f.name)){
        const added=unpack(raw,s.skills)
        return show('导入技能包',info('检查后批量导入，默认停用。')+added.map(x=>'<details><summary>'+e(x.name)+' · '+category(x)+'</summary><pre>'+e(x.source)+'</pre></details>').join(''),
          ()=>persist('已导入 '+added.length+' 项技能',d=>d.skills.push(...added)),'确认导入')
      }
      if(page==='settings')return restore(JSON.parse(raw))
      editor('',importConfig(page,page==='skills'?raw:JSON.parse(raw)))
    }catch(err){say(err.message)}
  }
  input.click()
}
function handle(act,id){
  if(!['close','menu'].includes(act))check(savedSnapshot===localStorage.getItem(key),'请刷新以应用最新权限')
  const x=types.includes(page)?item(id):null
  switch(act){
    case 'example':return chats.example(examples[Number(id)])
    case 'wizard':return show('MCP 连接向导','<h3>1　确认来源</h3><p>从服务商获取官方 MCP 地址。请勿粘贴密钥。</p><h3>2　配置权限</h3><p>在连接页新建或编辑连接，只允许必要的只读工具，再到智能体中绑定。</p><h3>3　验证连接</h3><p>静态体验站只能检查外部配置格式。可先试旅行示例库，无需账号。</p>'+B('测试旅行示例库','tryCatalog','','Cable')+B('新建连接','new','tools','Plus'))
    case 'tryCatalog':modal.close();return test(active(s,'tools','catalog'))
    case 'device':{
      const device=chats.inventory().find(x=>x.id===id)
      check(device,'设备已变更，请刷新')
      return show(device.name,info('房产 / 家电清单 · '+device.room)+['客厅','卧室','书房'].filter(r=>r!==device.room).map(room=>B('移到'+room,'moveDevice',id+'|'+room)).join('')+B('删除设备','moveDevice',id+'|'))
    }
    case 'moveDevice':{const [key,room]=id.split('|');return chats.device(key,room)}
    case 'close':return modal.close()
    case 'nav':return go(id)
    case 'newChat':return chats.newThread()
    case 'chat':return chats.open()
    case 'history':chats.open();return document.querySelector('#chat [data-chat=history]').click()
    case 'menu':return document.body.classList.toggle(innerWidth<=800?'open':'compact')
    case 'app':return go('open',id)
    case 'new':
      if(!id)return show('新建',types.map((t,i)=>line(names[i],'','new',t,icons[i],i)).join(''))
      go(id);return editor('')
    case 'edit':return editor(id)
    case 'promptTemplate':return $('edit').elements.source.value='---\nname: concise-summary\ndescription: 提炼重点和行动项\n---\n用三条要点概括材料，并列出下一步行动。'
    case 'pack':return download('cbb-skills.json',pack(s.skills))
    case 'versions':return show('版本记录 · '+x.name,x.history.map((h,i)=>'<details><summary>V'+h.rev+' · '+e(h.name)+'</summary><pre>'+e(h.source)+'</pre>'+B('恢复此版本','restoreSkill',x.id+':'+i)+'</details>').join(''))
    case 'previousSkill':
    case 'restoreSkill':{
      const [key,index='0']=id.split(':')
      const current=item(key)
      const old=revise(current.history[Number(index)],current)
      validate(s,'skills',old)
      return show('回退技能',info('恢复为 '+old.name+'，当前版本也会保留。'),()=>persist('已回退 '+old.name,d=>d.skills[d.skills.findIndex(y=>y.id===key)]=old),'确认回退')
    }
    case 'template':return $('edit').elements.source.value=bundle.templates[Number(id)]
    case 'skill':
      override=id;modal.close();render();return $('q').focus()
    case 'mcpLog':return audit({show,e}).catch(err=>say(err.message))
    case 'test':return test(x)
    case 'choose':
      resolve(s,id);override=''
      persist('已选择 '+x.name,d=>d.current=id);return $('q').focus()
    case 'default':return persist('默认模型 · '+x.name,d=>d.model=id)
    case 'toggle':
    case 'delete':{
      const remove=act==='delete'
      check(!(remove&&x.local),'内置项目不可删除')
      if(x.on||remove){
        check(!(page==='models'&&s.model===id),'请先切换默认模型')
        check(!(page==='agents'&&s.current===id),'请先切换智能体')
        const refs=s.agents.filter(a=>[a.model,a.app,...bindings(a),...links(a)].includes(id))
        if(remove)check(!refs.length,'请先解除智能体绑定 '+refs.map(a=>a.name).join('、'))
      }
      const verb=remove?'删除':x.on?'停用':'启用'
      const apply=()=>{
        if(id===override)override=''
        persist(verb+' '+x.name,d=>{
          if(remove)d[page]=d[page].filter(y=>y.id!==id)
          else getRow(d,page,id).on=!x.on
        })
      }
      if(remove||x.on)return show(verb+' '+x.name,info('受影响的绑定将不可调用。已有归档保留。'),apply,'确认'+verb)
      return apply()
    }
    case 'rollback':{
      const old={...x.previous,on:x.on}
      if(page==='tools'&&!x.local){old.write=false;old.allow=false}
      validate(s,page,old)
      return show('回退上次编辑',info(old.name+' · '+(old.version||'恢复上一份配置')),()=>persist('已回退 '+x.name,d=>d[page][d[page].findIndex(y=>y.id===id)]=old),'确认回退')
    }
    case 'demo':{
      const agent=id==='notes'?'writer':'guide'
      const cmd=id==='notes'?'笔记：周末计划：周六带相机去散步':'生成老君山攻略'
      check(get('agents',agent)?.on,'请启用对应的示例智能体')
      override='';text=cmd;persist('切换智能体',d=>d.current=agent);return preview(cmd,agent,'')
    }
    case 'undoArchive':{
      check(lastArchive===id,'请刷新查看最新归档')
      return show('撤销这次归档？',info('只移除刚刚保存的副本，原对话仍然保留。'),()=>persist('已撤销归档',d=>{d.records=d.records.filter(x=>x.id!==id)}),'确认撤销')
    }
    case 'record':{
      const r=get('records',id)
      return show(r.title,small(r.source)+'<pre>'+e(r.body)+'</pre>'+B('导出 Markdown','md',id,'Download'))
    }
    case 'md':{const r=get('records',id);return download('record.md','# '+r.title+'\n\n'+r.body)}
    case 'backup':return download('cbb-config.json',JSON.stringify({format:'cbb-console-1',...Object.fromEntries(types.map(t=>[t,s[t]])),model:s.model,current:s.current},null,2))
    case 'restore':
    case 'import':return fileImport()
    case 'export':
      if(page==='skills')return download('SKILL.md',x.source)
      return download('app.json',JSON.stringify({schemaVersion:1,id:x.manifestId||'web-'+x.id,name:x.name,entry:x.url,version:x.version,display:'external',capabilities:[]},null,2))
  }
}
function getRow(state,t,id){return state[t].find(x=>x.id===id)}
document.addEventListener('click',ev=>{
  if(document.body.classList.contains('open')&&!ev.target.closest('aside,[data-chat=menu]')){
    document.body.classList.remove('open');return
  }
  const b=ev.target.closest('button[data-act]')
  if(b)try{handle(b.dataset.act,b.dataset.id)}catch(error){say(error.message)}
})
document.addEventListener('submit',ev=>{
  ev.preventDefault()
  try{
    if(ev.target.id==='edit')formAction?.(new FormData(ev.target))
    else if(text.trim()){
      if(/^(?:帮我)?(?:写|新建|创建|记录)?笔记[：:]|^(?:生成|增加).*老君山.*攻略/.test(text)&&!text.includes('如何'))preview(text,page==='open'&&selected==='travel'?'guide':s.current,override)
      else {const q=text.trim();text='';$('q').value='';chats.send(q)}
    }
    else say('请输入指令或用 / 选择技能')
  }catch(error){say(error.message)}
})
const chats=conversations({refreshProperty(){if(page==='property')render()},restoreConfig:cfg=>{
  check(savedSnapshot===localStorage.getItem(key),'工作台配置已更改，请刷新')
  localStorage.setItem(key,JSON.stringify({...s,...cfg}))
},saveWeekly:record=>persist('已保存本机周报',d=>addWeekly(d,record)),freshConfig:()=>check(savedSnapshot===localStorage.getItem(key),"配置已变更，请刷新后再发送"),state:()=>s,e,icon,mark,show,say,go,modal,opts,lab,handle,preview,download,
  makeSkill:target=>editor('',{name:target==='notes'?'周报笔记':'旅行攻略',source:bundle.templates[target==='notes'?0:1]})})
let savedSnapshot=localStorage.getItem(key)
render()

async function testConnection(){
  const x=active(s,'tools','catalog')
  check(x.allow,'请先开启只读权限')
  const version=savedSnapshot
  const request=async payload=>{
    const res=await fetch('/commands',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(payload),signal:AbortSignal.timeout(24000)})
    const value=await res.json()
    check(res.ok,value.error||'连接失败')
    return value
  }
  show('MCP 连接测试',info('正在请求本机旅行示例库…'))
  const result=await request({action:'draft',command:'查询老君山行前资料'})
  check(savedSnapshot===version&&version===localStorage.getItem(key),'权限变化，已丢弃返回内容')
  persist('本地 MCP 查询成功',()=>{})
  show('连接测试结果',info(result.source)+'<p>'+e(result.text)+'</p>')
}
window.addEventListener('storage',event=>{
  if(event.key===key||event.key===null){
    modal.close()
    show('配置已在其他窗口变化',info('为避免覆盖，请刷新管理中心。刷新前请确认笔记已保存。'),()=>location.reload(),'刷新')
  }
})
if(location.hash!=="#workspace")chats.open()
