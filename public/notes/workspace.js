let trash=[], timer, saving=false, draftId, generation=0, blocked=false, composing=false;
const draftPrefix=()=> 'cbb.draft.'+user+'.';
const fields=()=>({title:$('title').value.trim(),body:$('body').value,folder_id:$('folder-target').value || null});
const changed=()=>$('body').dispatchEvent(new Event('input'));
function switchDraft(){
  clearTimeout(timer);
  generation++;
  blocked=false;
  composing=false;
  draftId=crypto.randomUUID();
  releaseFiles();
}
function resetWorkspace(){
  trash=[];
  closePanel();
  focusMode(false);
  $('calendar').value='';
  $('attachment').value='';
}
function scheduleSave(){
  clearTimeout(timer);
  if(!user)return;
  try{
    localStorage.setItem(draftPrefix()+draftId,JSON.stringify({...fields(),id:active?.id,revision:active?.revision,time:Date.now()}));
    $('state').textContent='本机草稿';
  }catch{message('本机草稿写入失败，请及时保存到云端。');}
  if(!blocked && !composing && fields().title)timer=setTimeout(()=>saveNote(true),3000);
}
async function saveNote(auto){
  if(!user || busy || saving || (auto && (!dirty || blocked || composing)))return;
  clearTimeout(timer);
  const row=fields(), token=generation, key=draftPrefix()+draftId;
  if(!row.title)return message('请输入标题。');
  saving=true;
  $('state').textContent='正在保存…';
  try{
    const table=db.from('notes');
    const query=active?current(table.update(row)):table.insert(row);
    const saved=check(await read(query.select()));
    if(token!==generation)return;
    active=saved;
    notes=[saved,...notes.filter(n=>n.id!==saved.id)];
    $('note-menu').hidden=false;
    render();
    blocked=false;
    dirty=JSON.stringify(row)!==JSON.stringify(fields());
    if(dirty){scheduleSave();return;}
    try{localStorage.removeItem(key);}catch{}
    $('state').dataset.dirty='false';
    $('state').textContent='已保存';
    message('已保存到云端。');
  }catch(e){
    if(token!==generation)return;
    blocked=true;
    $('state').textContent='保存失败 · 未保存';
    message(e.message);
  }finally{saving=false;}
}
function node(tag,text){
  const item=document.createElement(tag);
  if(text!==undefined)item.textContent=text;
  return item;
}
function button(label,fn){
  const b=node('button',label);
  b.onclick=fn;
  return b;
}
function closePanel(){
  $('panel').close();
  $('panel-title').textContent='';
  $('choices').replaceChildren();
}
function panel(title){
  closePanel();
  $('panel-title').textContent=title;
  $('panel').showModal();
  return $('choices');
}
function openNote(note){
  if(!discard())return;
  closePanel();edit(note);setView('detail');
}
function insert(text){
  const box=$('body');
  if(box.value.length+text.length-(box.selectionEnd-box.selectionStart)>box.maxLength)return message('正文长度超限。');
  box.setRangeText(text,box.selectionStart,box.selectionEnd,'end');
  box.focus();changed();
}
function restoreText(row,target){
  if(!discard())return;
  closePanel();edit(target);setView('detail');
  $('title').value=row.title;
  $('body').value=row.body;
  if(row.folder_id && folders.some(f=>f.id===row.folder_id))$('folder-target').value=row.folder_id;
  blocked=true;
  changed();
  message('已恢复到编辑区，请核对后手动保存。');
}
function drafts(){
  const box=panel('本机草稿');
  box.append('保存在此浏览器，退出后保留。云端已变更时恢复为新笔记。');
  try{
    for(const key of Object.keys(localStorage).filter(k=>k.startsWith(draftPrefix()))){
      const row=JSON.parse(localStorage.getItem(key));
      const target=notes.find(n=>n.id===row.id && n.revision===row.revision);
      box.append(button((row.title||'无标题')+' · '+new Date(row.time).toLocaleString(),()=>{
        restoreText(row,target);
        if(!saving && !$('panel').open){localStorage.removeItem(draftPrefix()+draftId);draftId=key.slice(draftPrefix().length);scheduleSave();}
      }),button('删除这份草稿',()=>{if(confirm('删除本机草稿？')){localStorage.removeItem(key);drafts();}}));
    }
  }catch{box.append('无法读取本机存储');}
}
async function versions(){
  if(!active)return message('保存后可查看历史。');
  const box=panel('历史版本 · 最近 30 次'),id=active.id,token=generation;
  try{
    const rows=await read(db.from('note_versions').select('*').eq('note_id',id).order('revision',{ascending:false}));
    if(token!==generation || $('panel-title').textContent!=='历史版本 · 最近 30 次')return;
    if(!rows.length)box.append('还没有旧版本。');
    for(const row of rows){
      const item=node('details');
      item.append(node('summary',row.title+' · '+new Date(row.updated_at).toLocaleString()),node('pre',row.body),button('恢复到编辑区',()=>restoreText(row,active)));
      box.append(item);
    }
  }catch{box.append('历史版本读取失败');}
}
function bin(){
  const box=panel('回收站');
  if(!trash.length)box.append('回收站为空');
  for(const row of trash){
    box.append(button('恢复 · '+row.title,()=>{
      if(!discard())return;
      closePanel();
      run(async()=>{
        const restored=check(await read(db.from('notes').update({deleted_at:null}).eq('id',row.id).eq('revision',row.revision).select()));
        trash=trash.filter(n=>n.id!==row.id);
        notes.unshift(restored);edit(restored);setView('detail');message('已恢复。');
      });
    }));
  }
}
function focusMode(on){
  $('desk').classList.toggle('focus',on);
  $('focus').textContent=on?'退出专注':'专注';
}
function highlight(item,term){
  if(!term)return;
  const text=item.textContent,at=text.toLowerCase().indexOf(term);
  if(at>=0)item.replaceChildren(text.slice(0,at),node('mark',text.slice(at,at+term.length)),text.slice(at+term.length));
}
const targets=text=>Array.from(text.matchAll(/\[\[([^\]\n]+)\]\]/g),m=>m[1]);
function showLinks(){
  const count=active?notes.filter(n=>targets(n.body).includes(active.title)).length:0;
  $('links').textContent='反链 '+count;
}
function follow(title){
  const found=notes.filter(n=>n.title===title);
  if(found.length===1)return openNote(found[0]);
  if(!found.length)return message('未找到「'+title+'」');
  const box=panel('选择同名笔记');
  found.forEach(n=>box.append(button(folderName(n.folder_id)+' · '+n.body.slice(0,40),()=>openNote(n))));
}
function graph(){
  const box=panel('笔记关系图');
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 400 400');
  box.append(svg);
  const point=i=>[200+155*Math.cos(i*2*Math.PI/notes.length),200+155*Math.sin(i*2*Math.PI/notes.length)];
  function draw(type,attrs){
    const el=document.createElementNS(svg.namespaceURI,type);
    for(const key in attrs)el.setAttribute(key,attrs[key]);
    svg.append(el);return el;
  }
  const ids=new Map(notes.map((n,i)=>[n.title,i]));
  notes.forEach((n,i)=>{
    const [x1,y1]=point(i);
    for(const title of new Set(targets(n.body))){
      if(!ids.has(title))continue;
      const [x2,y2]=point(ids.get(title));
      draw('line',{x1,y1,x2,y2,stroke:'#779ec7'});
    }
    box.append(button((i+1)+' · '+n.title+' → '+targets(n.body).join('、'),()=>openNote(n)));
  });
  notes.forEach((n,i)=>{
    const [x,y]=point(i);
    draw('circle',{cx:x,cy:y,r:15,fill:'#245ee8'}).onclick=()=>openNote(n);
    draw('text',{x,y:y+5,fill:'white','text-anchor':'middle'}).textContent=i+1;
    svg.lastChild.onclick=()=>openNote(n);
  });
}
function sortBlocks(){
  const box=panel('拖动段落或点箭头排序'),lines=$('body').value.split('\n\n');
  const sep=lines.length===1?'\n':'\n\n';
  if(lines.length===1)lines.splice(0,1,...lines[0].split('\n'));
  let from;
  function move(a,b){
    if(b<0||b>=lines.length)return;
    lines.splice(b,0,...lines.splice(a,1));paint();
  }
  function paint(){
    box.replaceChildren();
    lines.forEach((line,i)=>{
      const row=node('div');
      row.draggable=true;
      row.ondragstart=()=>{from=i;};
      row.ondragover=e=>e.preventDefault();
      row.ondrop=e=>{e.preventDefault();if(Number.isInteger(from))move(from,i);};
      row.append(button('↑',()=>move(i,i-1)),button('↓',()=>move(i,i+1)),line||'空行');
      box.append(row);
    });
    box.append(button('应用排序',()=>{closePanel();$('body').value=lines.join(sep);changed();}));
  }
  paint();
}
function enhance(root){
  let table;
  const lines=$('body').value.split('\n');

  for(const item of [...root.children]){
    if(item.tagName==='DIV' && /^\|.*\|$/.test(item.textContent)){
      const cells=item.textContent.slice(1,-1).split('|');
      if(!table){table=node('table');item.before(table);}
      if(!cells.every(c=>/^\s*:?-+:?\s*$/.test(c))){
        const row=node('tr'),type=table.rows.length?'td':'th';
        cells.forEach(c=>row.append(node(type,c.trim())));table.append(row);
      }
      item.remove();continue;
    }
    table=null;
    if(/^H[123]$/.test(item.tagName)){
      item.onclick=()=>{
        const hide=item.getAttribute('aria-expanded')!=='false';
        item.setAttribute('aria-expanded',String(!hide));
        for(let next=item.nextElementSibling;next;next=next.nextElementSibling){
          if(/^H[123]$/.test(next.tagName)){
            if(next.tagName<=item.tagName)break;
            next.setAttribute('aria-expanded','true');
          }
          next.hidden=hide;
        }
      };
    }
  }
  for(const li of root.querySelectorAll('li')){
    if(!/^\[[ xX]\] /.test(li.textContent))continue;
    const i=Number(li.dataset.line);
    if(!/^[-*] +\[[ xX]\] /.test(lines[i]))continue;
    const check=node('input');
    check.type='checkbox';check.checked=li.textContent[1]!==' ';
    check.setAttribute('aria-label',li.textContent.slice(4));
    li.firstChild.textContent=li.firstChild.textContent.slice(4);li.prepend(check);
    check.onchange=()=>{
      lines[i]=lines[i].replace(/\[[ xX]\]/,check.checked?'[x]':'[ ]');
      $('body').value=lines.join('\n');changed();
    };
  }
  for(const code of root.querySelectorAll('code')){
    const raw=code.textContent;
    code.replaceChildren();
    raw.split(/(\b(?:const|let|function|return|if|for|def|import|SELECT|FROM|WHERE|class|async|await)\b)/g)
      .forEach((part,i)=>code.append(i%2?node('b',part):part));
    code.before(button('复制代码',async()=>{
      try{await navigator.clipboard.writeText(raw);message('已复制代码。');}catch{message('请手动选择代码复制。');}
    }));
  }
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  const texts=[];
  while(walker.nextNode())if(!walker.currentNode.parentElement.closest('pre'))texts.push(walker.currentNode);
  for(const text of texts){
    const parts=text.data.split(/(\[\[[^\]\n]+\]\])/g);
    if(parts.length===1)continue;
    text.replaceWith(...parts.map((p,i)=>{
      if(!(i%2))return p;
      const title=p.slice(2,-2);
      if(/^附件:[a-f0-9-]{36}$/.test(title)){
        const holder=node('span');fetchFile(title.slice(3),holder);return holder;
      }
      const link=button(title,()=>follow(title));link.className='reference';return link;
    }));
  }
}
const urls=[];
function releaseFiles(){while(urls.length)URL.revokeObjectURL(urls.pop());}
function download(blob,name){
  const a=node('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
async function fetchFile(id,holder){
  holder.textContent='加载附件…';
  try{
    const row=check(await read(db.from('note_files').select('name,content').eq('id',id)));
    if(!holder.isConnected)return;
    const bytes=Uint8Array.from(atob(row.content),c=>c.charCodeAt(0));
    const blob=new Blob([bytes]);
    holder.replaceChildren(button('下载 '+row.name,()=>download(blob,row.name)));
    if(/\.(jpe?g|webp|png|gif)$/i.test(row.name)){
      const img=node('img');img.alt=row.name;
      img.src=URL.createObjectURL(blob);urls.push(img.src);holder.prepend(img);
    }
  }catch{holder.textContent='附件不可用';}
}
async function upload(file){
  if(!file || !user)return;
  if(file.size>2*1024*1024)return message('单个附件不能超过 2 MB。');
  const token=generation;
  try{
    const reader=new FileReader();
    const content=await new Promise((resolve,reject)=>{
      reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=reject;reader.readAsDataURL(file);
    });
    if(token!==generation)return;
    const row=check(await read(db.from('note_files').insert({name:file.name,content}).select('id')));
    if(token===generation)insert('[[附件:'+row.id+']]');
  }catch{message('附件上传失败。');}
}
async function files(){
  const box=panel('附件库 · 点击插入当前笔记'),token=generation;
  try{
    const rows=await read(db.from('note_files').select('id,name').order('created_at',{ascending:false}));
    if(token!==generation || !$('panel').open || !$('panel-title').textContent.startsWith('附件库'))return;
    if(!rows.length)box.append('暂无附件，在编辑器中上传或粘贴截图。');
    for(const row of rows){
      const ref='[[附件:'+row.id+']]';
      box.append(button(row.name,()=>{
        closePanel();setView('detail');if($('body').hidden)$('mode').click();insert(ref);
      }),button('移除',async()=>{
        if([...notes,...trash,fields()].some(n=>n.body.includes(ref)))return alert('仍有笔记引用此附件。');
        if(!confirm('永久删除附件？历史版本与本机草稿中的引用也会失效。'))return;
        try{check(await read(db.from('note_files').delete().eq('id',row.id).select('id')));if(token===generation)files();}
        catch{alert('删除失败');}
      }));
    }
  }catch{box.append('附件读取失败。');}
}
function initWorkspace(){
  const templates={会议:'# 会议纪要\n## 讨论要点\n- \n## 行动项\n- [ ] ',学习:'# 学习记录\n## 核心概念\n\n## 实践\n\n## 疑问\n',日记:'## 今日计划\n- [ ] \n## 今日记录\n\n## 复盘\n'};
  function journal(day){
    if(!day)return;
    const note=notes.find(n=>n.title===day);
    if(note)return openNote(note);
    if(!discard())return;
    edit(null);setView('detail');$('title').value=day;insert(templates.日记);
  }
  $('daily').onclick=()=>{
    const now=new Date();
    journal(new Date(now-now.getTimezoneOffset()*60000).toISOString().slice(0,10));
  };
  $('calendar').onchange=e=>journal(e.target.value);
  $('template').onchange=e=>{
    if($('body').hidden)$('mode').click();
    if(e.target.value)insert(templates[e.target.value]);
    e.target.value='';
  };
  $('close-panel').onclick=closePanel;
  $('drafts').onclick=drafts;
  $('trash').onclick=bin;
  $('history-btn').onclick=versions;
  $('graph').onclick=graph;
  $('sort').onclick=sortBlocks;
  $('files').onclick=files;
  $('upload').onclick=()=>$('attachment').click();
  $('attachment').onchange=e=>{upload(e.target.files[0]);e.target.value='';};
  $('body').onpaste=e=>{
    const file=e.clipboardData.files[0];
    if(file){e.preventDefault();upload(file);}
  };
  $('focus').onclick=()=>focusMode(!$('desk').classList.contains('focus'));
  $('md').onclick=()=>download(new Blob([fields().body],{type:'text/markdown'}),(fields().title||'笔记')+'.md');
  $('pdf').onclick=()=>{if($('preview').hidden)$('mode').click();window.print();};
  $('links').onclick=()=>{
    const box=panel('引用这篇笔记');
    const refs=active?notes.filter(n=>targets(n.body).includes(active.title)):[];
    if(!refs.length)box.append('使用 [[笔记标题]] 创建链接。');
    refs.forEach(n=>box.append(button(n.title,()=>openNote(n))));
  };
  $('tags').onclick=()=>{
    const box=panel('全部标签');
    const tags=new Set(notes.flatMap(n=>n.body.match(/#[\p{L}\p{N}_-]+/gu)||[]));
    if(!tags.size)box.append('在正文输入 #标签 即可归类。');
    tags.forEach(t=>box.append(button(t,()=>{closePanel();$('search').value=t;render();})));
  };
  for(const field of [$('title'),$('body')]){
    field.oncompositionstart=()=>{composing=true;clearTimeout(timer);};
    field.oncompositionend=()=>{composing=false;if(dirty)scheduleSave();};
  }
  $('body').onkeydown=e=>{
    if(e.key!=='/'||e.isComposing||e.ctrlKey||e.metaKey||e.altKey)return;
    const pos=e.target.selectionStart;
    if(pos && e.target.value[pos-1]!=='\n')return;
    e.preventDefault();
    const box=panel('插入命令');
    for(const b of $('format').querySelectorAll('[data-format]'))box.append(button(b.textContent,()=>{closePanel();b.click();}));
    box.append(button('输入 /',()=>{closePanel();insert('/');}));
  };
}
