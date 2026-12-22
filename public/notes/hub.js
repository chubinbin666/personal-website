// Device-specific views are isolated by account. Note bodies still go through the revision-checked API.
const locked=n=>!!n?.body?.startsWith('SJ-LOCK-1:');
const resolveNote=id=>notes.find(n=>n.id===id);
let prefs={},profile=undefined,scopeOnly=false,tabs=[],jumpStack=[],lastOpened=null;
function syncProfile(){
  if(profile===user)return;
  profile=user;scopeOnly=false;tabs=[];jumpStack=[];lastOpened=null;
  prefs={icons:{},cards:{},sort:'updated',order:[],recent:[],templates:[],width:920,margin:24,reading:18,editor:16,paper:'none',readerFace:'system-ui',theme:'normal'};
  if(user)try{Object.assign(prefs,JSON.parse(localStorage.getItem('cbb.view.'+user)));}catch{}
  $('side-note').hidden=true;$('side-note').replaceChildren();
  updatePaper();
}
function persist(){
  try{localStorage.setItem('cbb.view.'+user,JSON.stringify(prefs));}
  catch{message('设备空间不足，视图偏好没有保存。');}
}
function sortedNotes(){
  const rank=new Map(prefs.order.map((id,i)=>[id,i]));
  return [...notes].sort((a,b)=>{
    if(prefs.sort==='name')return a.title.localeCompare(b.title,'zh-CN');
    if(prefs.sort==='manual')return (rank.get(a.id)??Infinity)-(rank.get(b.id)??Infinity);
    return String(b.updated_at).localeCompare(String(a.updated_at));
  });
}
function reorder(id,d){
  const all=sortedNotes(),n=resolveNote(id);
  const group=all.filter(x=>x.folder_id===n.folder_id);
  const other=group[group.indexOf(n)+d];
  if(!other)return;
  const a=all.indexOf(n),b=all.indexOf(other);
  [all[a],all[b]]=[all[b],all[a]];
  prefs.order=all.map(x=>x.id);prefs.sort='manual';persist();render();
}
function selectBox(label,items,value,fn){
  const el=node('select');el.setAttribute('aria-label',label);
  for(const [key,text] of items)el.add(new Option(text,key));
  el.value=value;el.onchange=()=>fn(el.value);
  return el;
}
function inputBox(title,value='',type='text'){
  const el=node('input');el.type=type;el.placeholder=title;el.setAttribute('aria-label',title);el.value=value;return el;
}
function groupRow(...items){
  const row=node('div');row.className='hub-row';row.append(...items);return row;
}
function customize(n,folder){
  const box=panel(folder?'文件夹外观':'图标与封面'),map=folder?prefs.icons:prefs.cards,old=map[n.id]||{};
  const icon=inputBox('图标，如 📚',old.icon||'');icon.maxLength=8;
  const color=inputBox('颜色',old.color||'#3575b7','color');
  const cover=inputBox('封面图片','','file');cover.accept='image/jpeg,image/png,image/webp';
  const info=node('p','外观保存在此设备。');
  box.append(icon,groupRow('颜色',color));
  if(!folder)box.append('可选封面图片',cover);
  box.append(info,button('保存外观',async()=>{
    let image=old.image;
    if(cover.files[0]){
      try{
        const bmp=await createImageBitmap(cover.files[0]),c=node('canvas');
        c.width=720;c.height=180;
        const scale=Math.max(c.width/bmp.width,c.height/bmp.height);
        c.getContext('2d').drawImage(bmp,(720-bmp.width*scale)/2,(180-bmp.height*scale)/2,bmp.width*scale,bmp.height*scale);
        bmp.close();image=c.toDataURL('image/jpeg',.78);
      }catch{info.textContent='图片读取失败';return;}
    }
    if(!icon.isConnected)return;
    map[n.id]={...old,icon:icon.value.trim(),color:color.value,image,cover:!folder};
    persist();closePanel();render();
  }),button('恢复默认',()=>{delete map[n.id];persist();closePanel();render();}));
}
function rememberOpen(n){
  if(!n||!user)return;
  if(lastOpened&&lastOpened!==n.id)jumpStack.push(lastOpened);
  lastOpened=n.id;
  if(!tabs.includes(n.id))tabs.push(n.id);
  if(tabs.length>10)tabs.shift();
  prefs.recent=[n.id,...prefs.recent.filter(id=>id!==n.id)].slice(0,30);persist();
  drawTabs();
}
function drawTabs(){
  const nav=$('open-tabs');nav.replaceChildren();
  tabs=tabs.filter(resolveNote);
  nav.hidden=tabs.length<2&&!jumpStack.length;
  if(jumpStack.length)nav.append(button('↶ 返回',async()=>{
    const id=jumpStack.at(-1),n=resolveNote(id);
    if(n&&!await discard())return;
    jumpStack.pop();lastOpened=null;
    if(n)displayNote(n);else drawTabs();
  }));
  for(const id of tabs){
    const n=resolveNote(id),b=button(n.title,()=>openNote(n));
    b.setAttribute('aria-current',String(id===active?.id));
    const x=button('×',()=>{tabs=tabs.filter(v=>v!==id);drawTabs();});
    x.setAttribute('aria-label','关闭标签 '+n.title);nav.append(groupRow(b,x));
  }
}
function showHub(){
  const box=panel('整理笔记');
  const sort=selectBox('排序',[['updated','最近编辑'],['name','按标题'],['manual','自定义顺序']],prefs.sort,v=>{prefs.sort=v;persist();render();showHub();});
  box.append(groupRow('排序',sort),button('表格与看板',()=>board()),button('备份与恢复',snapshots),button('阅读和编辑外观',paperSettings));
  if(scopeOnly)box.append(button('恢复全局搜索',()=>{scopeOnly=false;closePanel();render();}));
  if(folderScope!=='all'&&!scopeOnly){
    box.append(button((scopeOnly?'恢复全局搜索':'只搜索此目录及下级')+' · '+folderName(folderScope),()=>{
      scopeOnly=!scopeOnly;closePanel();render();$('search').focus();
    }));
  }
  box.append(node('h3','最近阅读'));
  const recent=prefs.recent.map(resolveNote).filter(Boolean);
  if(!recent.length)box.append('还没有阅读记录');
  for(const n of recent.slice(0,10))box.append(button(n.title,()=>openNote(n)));
  box.append(node('h3',prefs.sort==='manual'?'同目录排序':'最近编辑'));
  const rows=prefs.sort==='manual'?sortedNotes():[...notes].sort((a,b)=>String(b.updated_at).localeCompare(String(a.updated_at))).slice(0,10);
  for(const n of rows){
    const row=groupRow(button(n.title,()=>openNote(n)));
    if(prefs.sort==='manual')for(const [label,d] of [['↑',-1],['↓',1]])row.append(button(label,()=>{reorder(n.id,d);showHub();}));
    box.append(row);
  }
}
function board(view='board'){
  const box=panel('笔记数据库'),search=inputBox('筛选标题或文件夹'),out=node('div');
  const stages=['待处理','进行中','已完成'];
  let order='updated',stage='';
  function move(id,value){(prefs.cards[id]??={}).stage=value;persist();paint();}
  function paint(){
    out.replaceChildren();out.className=view==='board'?'board-grid':'board-table';
    const data=notes.filter(n=>(n.title+' '+folderName(n.folder_id)).toLowerCase().includes(search.value.toLowerCase())&&(!stage||(prefs.cards[n.id]?.stage||stages[0])===stage));
    data.sort((a,b)=>order==='name'?a.title.localeCompare(b.title,'zh-CN'):String(b.updated_at).localeCompare(String(a.updated_at)));
    for(const key of view==='board'?stages:['']){
      const list=node('section');
      if(key)list.append(node('h3',key));
      else list.append(node('b','标题 · 文件夹 · 修改日期 · 状态'));
      list.ondragover=e=>e.preventDefault();
      list.ondrop=e=>{e.preventDefault();const id=e.dataTransfer.getData('application/x-sj');if(key&&resolveNote(id))move(id,key);};
      for(const n of data){
        const state=prefs.cards[n.id]?.stage||stages[0];
        if(key&&key!==state)continue;
        const row=groupRow(button(n.title,()=>openNote(n)),node('span',folderName(n.folder_id)),node('time',n.updated_at?.slice(0,10)),selectBox('进度 '+n.title,stages.map(x=>[x,x]),state,v=>move(n.id,v)));
        row.draggable=true;row.ondragstart=e=>e.dataTransfer.setData('application/x-sj',n.id);list.append(row);
      }
      out.append(list);
    }
    if(!data.length)out.prepend('没有匹配的笔记');
  }
  box.append(groupRow(button('看板',()=>{view='board';paint();}),button('表格',()=>{view='table';paint();}),
    selectBox('排序方式',[['updated','最近修改'],['name','按标题']],order,v=>{order=v;paint();}),
    selectBox('筛选状态',[['','全部状态'],...stages.map(x=>[x,x])],stage,v=>{stage=v;paint();})),search,out,node('p','状态和排序偏好仅保存在此设备。'));
  search.oninput=paint;paint();
}
function updatePaper(){
  const article=document.querySelector('#desk article'),style=article.style;
  article.dataset.watermark=prefs.watermark||'';
  article.dataset.paper=prefs.paper;article.dataset.theme=prefs.theme;
  for(const key of ['width','margin','reading','editor'])style.setProperty('--'+key,prefs[key]+'px');
  style.setProperty('--reader-face',prefs.readerFace);
}
function paperSettings(){
  const box=panel('阅读和编辑外观');
  const set=k=>v=>{prefs[k]=v;persist();updatePaper();};
  box.append(groupRow('纸张',selectBox('纸张',[['none','纯色'],['lined','横线纸'],['grid','方格纸'],['dots','点阵纸']],prefs.paper,set('paper'))),
    groupRow('主题',selectBox('主题',[['normal','跟随外观'],['warm','暖纸'],['sage','青绿'],['dark','墨夜']],prefs.theme,set('theme'))),
    groupRow('阅读字体',selectBox('阅读字体',[['system-ui','系统默认'],['serif','宋体'],['monospace','等宽']],prefs.readerFace,set('readerFace'))));
  for(const [key,label,lo,hi] of [['width','阅读宽度',420,1300],['margin','页边距',4,64],['reading','阅读字号',14,32]]){
    const input=inputBox(label,prefs[key],'range'),value=node('output',prefs[key]+' px');input.min=lo;input.max=hi;
    input.oninput=()=>{set(key)(+input.value);value.textContent=input.value+' px';};
    box.append(groupRow(label,value),input);
  }
  box.append(node('p','编辑字体与字号使用顶部「外观」设置。'));
}
function setupHub(){
  syncProfile();drawTabs();
  if(scopeOnly&&folderScope==='all')scopeOnly=false;
  $('search').placeholder=scopeOnly?'搜索当前目录 · '+folderName(folderScope):'全局搜索笔记';
  const cover=$('cover'),data=prefs.cards[active?.id];
  cover.hidden=!data?.cover;
  cover.style.backgroundColor=data?.color||'';
  cover.style.backgroundImage=data?.image?.startsWith('data:image/jpeg;base64,')?'url("'+data.image+'")':'';
  cover.textContent=data?.icon||'';
  $('protect').textContent=locked(active)?'解锁编辑':'密码保护';
}
function versionDiff(row){
  const box=panel('版本对比');
  if(locked(row)||locked(active)){box.append('加密正文不参与对比。');return;}
  const old=[row.title,...row.body.split('\n')],now=[$('title').value,...$('body').value.split('\n')];
  let i=0,j=0;
  box.append(node('p','− 历史内容　＋ 当前内容'));
  const result=node('pre');result.className='diff';
  function line(tag,text){result.append(node(tag,(tag==='ins'?'+ ':'− ')+text+'\n'));}
  while(i<old.length||j<now.length){
    if(old[i]===now[j]){i++;j++;continue;}
    if(i<old.length&&old[i+1]===now[j])line('del',old[i++]);
    else if(j<now.length&&now[j+1]===old[i])line('ins',now[j++]);
    else{if(i<old.length)line('del',old[i++]);if(j<now.length)line('ins',now[j++]);}
  }
  box.append(result.childNodes.length?result:'内容相同');
}
function templatesPanel(){
  const box=panel('我的模板');
  box.append(node('p','模板仅保存在这台设备，插入后可撤销。'));
  if(!locked(active))box.append(button('把当前正文保存为模板',async()=>{
    const name=await ask('模板名称',$('title').value||'新模板');
    if(!name||!box.isConnected)return;
    prefs.templates.push({name,text:$('body').value});persist();templatesPanel();
  }));
  prefs.templates.forEach((t,i)=>box.append(groupRow(button(t.name,()=>{
    if(locked(active))return;
    closePanel();if(!$('preview').hidden)$('mode').click();insert(t.text);
  }),button('移除',async()=>{if(await ask('移除此模板？')){prefs.templates.splice(i,1);persist();templatesPanel();}}))));
}
function notePicker(title,action){
  const box=panel(title),query=inputBox('搜索笔记标题'),list=node('section');
  query.oninput=()=>{
    list.replaceChildren();
    for(const n of notes.filter(n=>n.id!==active?.id&&!locked(n)&&n.title.toLowerCase().includes(query.value.toLowerCase()))){
      list.append(button(n.title,()=>action(n)));
    }
    if(!list.childNodes.length)list.append('没有可用的其他笔记');
  };
  box.append(query,list);query.oninput();
}
function referencePicker(){
  notePicker('引用笔记或段落',n=>{
    const box=panel('引用 · '+n.title);
    box.append(button('插入双向链接',()=>{closePanel();insert('[['+n.title+']]');}));
    n.body.split('\n').forEach((line,i)=>{
      if(!line.trim())return;
      box.append(button((i+1)+' · '+line.slice(0,65),()=>{
        closePanel();insert('\n> '+line+'\n[['+n.title+']]\n');
      }));
    });
  });
}
function completeLink(){
  const field=document.activeElement,s=getSelection(),menu=$('suggest');
  menu.hidden=true;
  if(!field?.matches('.prose')||!s.isCollapsed||s.focusNode?.nodeType!==3||composing)return;
  const match=s.focusNode.data.slice(0,s.focusOffset).match(/\[\[([^\[\]\n]*)$/);
  if(!match)return;
  field.capture();
  const text=$('body').value,end=$('body').selectionEnd,start=end-match[0].length,token=generation;
  if(text.slice(start,end)!==match[0])return;
  menu.replaceChildren();
  for(const n of notes.filter(n=>n.id!==active?.id&&n.title.toLowerCase().includes(match[1].toLowerCase())).slice(0,8)){
    menu.append(button(n.title,()=>{
      menu.hidden=true;
      if(token!==generation||text!==$('body').value)return;
      $('body').setSelectionRange(start,end);insert('[['+n.title+']]');
    }));
  }
  menu.hidden=!menu.childElementCount;
}
function splitNote(){
  if(mobileLayout.matches)return message('分屏编辑需要电脑宽度。');
  notePicker('选择右侧笔记',n=>{
    closePanel();
    const side=$('side-note'),area=node('textarea'),status=node('span');
    if(side.dataset.dirty==='yes')return message('请先保存右侧修改。');
    side.hidden=false;side.dataset.id=n.id;
    area.value=n.body;area.maxLength=100000;area.setAttribute('aria-label','右栏正文');
    area.oninput=()=>{side.dataset.dirty='yes';status.textContent='未保存';};
    const close=button('关闭分屏',async()=>{
      if(side.dataset.dirty==='yes'&&!await ask('放弃右侧未保存的修改？'))return;
      clearSide();
    });
    const save=button('保存右栏',async()=>{
      if(active?.id===n.id)return;
      save.disabled=area.disabled=true;
      try{
        const saved=check(await read(db.from('notes').update({body:area.value}).eq('id',n.id).eq('revision',n.revision).select()));
        if(!area.isConnected)return;
        n=saved;notes=notes.map(x=>x.id===n.id?n:x);side.dataset.dirty='';status.textContent='已保存';render();
      }catch{status.textContent='保存失败或版本冲突，请复制保留。';}
      finally{area.disabled=save.disabled=false;}
    });
    side.replaceChildren(node('h3',n.title),node('p','右栏编辑 Markdown 源码'),area,groupRow(save,close,status));
  });
}
function clearSide(){
  const side=$('side-note');side.hidden=true;side.replaceChildren();side.dataset.dirty='';delete side.dataset.id;
}
function initHub(){
  initStudio();
  $('organize').onclick=showHub;
  $('panel').addEventListener('cancel',()=>{$('choices').replaceChildren();});
  $('unlock').onclick=$('protect').onclick=protect;

  if('serviceWorker' in navigator&&location.pathname.startsWith('/notes/')&&location.protocol==='https:'){
    navigator.serviceWorker.register('./offline.js').catch(()=>message('此浏览器未启用离线缓存。'));
  }
  $('library-tools').onclick=()=>{
    const box=panel('笔记工具');
    if(!locked(active)){
      box.append(button('我的模板',templatesPanel),button('引用笔记或段落',referencePicker));
      if(!mobileLayout.matches)box.append(button('左右分屏',splitNote));
    }
    if(active)box.append(button('图标与封面',()=>customize(active,false)));
    box.append(button('阅读和编辑外观',paperSettings),button('备份与恢复',snapshots));
  };
  $('suggest').onpointerdown=e=>e.preventDefault();
  $('blocks').addEventListener('input',completeLink);
  $('blocks').addEventListener('compositionend',()=>queueMicrotask(completeLink));
  document.addEventListener('pointerdown',e=>{if(!$('suggest').contains(e.target))$('suggest').hidden=true;});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')$('suggest').hidden=true;});
  window.addEventListener('online',retryOffline);
  window.addEventListener('beforeunload',e=>{if($('side-note').dataset.dirty==='yes'){e.preventDefault();e.returnValue='';}});
}
