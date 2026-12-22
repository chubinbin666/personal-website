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
  $('attachment').value='';
}
function scheduleSave(){
  clearTimeout(timer);
  if(!user||locked(active))return;
  try{
    localStorage.setItem(draftPrefix()+draftId,JSON.stringify({...fields(),id:active?.id,revision:active?.revision,pending:!navigator.onLine&&!blocked,time:Date.now()}));
    if(!navigator.onLine&&!blocked)queuedHere.add(draftPrefix()+draftId);
    $('state').textContent='本机草稿';
  }catch{message('本机草稿写入失败，请及时保存到云端。');}
  if(!blocked && !composing && fields().title)timer=setTimeout(()=>saveNote(true),3000);
}
async function saveNote(auto){
  if(locked(active))return;
  if(!navigator.onLine&&user!=='demo'){scheduleSave();clearTimeout(timer);if($('state').textContent==='本机草稿')$('state').textContent='离线草稿';return;}
  if(!user || busy || saving || (auto && (!dirty || blocked || composing)))return;
  clearTimeout(timer);
  if(fields().body.length>100000)return message('正文超过 10 万字，无法保存，请拆分。');
  const row=fields(), token=generation, key=draftPrefix()+draftId;
  if(!row.title)return message('请输入标题。');
  saving=true;
  $('state').textContent='正在保存…';
  try{
    const table=db.from('notes');
    queuedHere.delete(key);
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
    message('已保存到云端。');autoBackup();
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
async function openNote(note){
  if(!await discard())return;
  closePanel();displayNote(note);
}
function insert(text){
  const box=$('body');
  if(box.value.length+text.length-(box.selectionEnd-box.selectionStart)>box.maxLength)return message('正文长度超限。');
  box.setRangeText(text,box.selectionStart,box.selectionEnd,'end');
  box.focus();changed();buildEditor(box.selectionStart);
}
async function restoreText(row,target){
  if(locked(row)||locked(target)){closePanel();message('受保护笔记不支持直接恢复到明文编辑区。');return;}
  if(!await discard())return;
  closePanel();edit(target);setView('detail');
  $('title').value=row.title;
  $('body').value=row.body;
  if(row.folder_id && folders.some(f=>f.id===row.folder_id))$('folder-target').value=row.folder_id;
  blocked=true;
  buildEditor();changed();
  message('已恢复到编辑区，请核对后手动保存。');
}
function drafts(){
  const box=panel('本机草稿');
  box.append('保存在此浏览器，退出后保留。云端已变更时恢复为新笔记。');
  try{
    for(const key of Object.keys(localStorage).filter(k=>k.startsWith(draftPrefix()))){
      const row=JSON.parse(localStorage.getItem(key));
      const target=notes.find(n=>n.id===row.id && n.revision===row.revision);
      box.append(button((row.title||'无标题')+' · '+new Date(row.time).toLocaleString(),async()=>{
        await restoreText(row,target);
        if(!saving && !$('panel').open){localStorage.removeItem(draftPrefix()+draftId);draftId=key.slice(draftPrefix().length);scheduleSave();}
      }),button('删除这份草稿',async()=>{if(await ask('删除本机草稿？')){localStorage.removeItem(key);updateRecovery();drafts();}}));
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
      item.append(button('对比当前',()=>versionDiff(row)));
      box.append(item);
    }
  }catch{box.append('历史版本读取失败');}
}
function bin(){
  const box=panel('回收站');
  if(!trash.length)box.append('回收站为空');
  for(const row of trash){
    box.append(button('恢复 · '+row.title,async()=>{
      if(!await discard())return;
      closePanel();
      run(async()=>{
        const restored=check(await read(db.from('notes').update({deleted_at:null}).eq('id',row.id).eq('revision',row.revision).select()));
        trash=trash.filter(n=>n.id!==row.id);
        notes.unshift(restored);edit(restored);setView('detail');message('已恢复。');
      });
    }));
  }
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
function sortBlocks(){
  const box=panel('拖动段落或点箭头排序'),sep='\n';
  const lines=splitDocument($('body').value).flatMap(p=>p.type==='text'?p.raw.split(sep):[p.raw]);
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
    box.append(button('应用排序',()=>{closePanel();$('body').value=lines.join(sep);changed();buildEditor();}));
  }
  paint();
}
function enhance(root){
  let table;
  const lines=$('body').value.split('\n');

  for(const item of [...root.children]){
    if(item.tagName==='DIV'&&/^https?:\/\/\S+$/i.test(item.textContent)){
      try{
        const url=new URL(item.textContent);
        if(url.hostname&&!url.username&&!url.password){
          const card=node('a');card.className='link-card';card.href=url.href;
          card.target='_blank';card.rel='noopener noreferrer';
          card.append(node('b','↗ '+url.hostname),node('span',url.href));item.replaceChildren(card);
        }
      }catch{}
    }
    if(item.tagName==='DIV' && /^\|.*\|$/.test(item.textContent)){
      const cells=item.textContent.slice(1,-1).split('|');
      if(!table){table=node('table');table.dataset.line=item.dataset.line;item.before(table);}
      if(!cells.every(c=>/^\s*:?-+:?\s*$/.test(c))){
        const row=node('tr'),type=table.rows.length?'td':'th';
        cells.forEach(c=>row.append(node(type,c.trim())));table.append(row);
      }
      item.remove();continue;
    }
    if(table?.rows.length && item.textContent.startsWith('<!--sj:')&&item.textContent.endsWith('-->')){
      const meta=sheetMeta(item.textContent,table.rows[0].cells.length);
      layoutSheet(table,meta.widths,meta.merges);item.remove();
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
  for(const table of root.querySelectorAll('table')){
    const part=splitDocument(lines.slice(+table.dataset.line).join('\n'))[0];
    if(part?.type!=='table')continue;
    const wrap=node('div');wrap.className='sheet-preview';table.before(wrap);wrap.append(table);
    sheetView(table,part.rows,part.meta,false);
  }
  const specials=[];
  for(const code of root.querySelectorAll('code')){
    if(code.parentElement.dataset.studio){specials.push(code);continue;}
    const raw=code.textContent;
    code.replaceChildren();
    raw.split(/(\b(?:const|let|function|return|if|for|def|import|SELECT|FROM|WHERE|class|async|await)\b)/g)
      .forEach((part,i)=>code.append(i%2?node('b',part):part));
    code.before(button('复制代码',async()=>{
      try{await navigator.clipboard.writeText(raw);message('已复制代码。');}catch{message('请手动选择代码复制。');}
    }));
  }
  decorateTree(root);
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  const texts=[];
  while(walker.nextNode())if(!walker.currentNode.parentElement.closest('pre,a'))texts.push(walker.currentNode);
  for(const text of texts){
    const parts=text.data.split(/(\[\[[^\]\n]+\]\])/g);
    if(parts.length===1)continue;
    text.replaceWith(...parts.map((p,i)=>{
      if(!(i%2))return p;
      const title=p.slice(2,-2);
      const file=parseAttachment(p);
      if(file){
        const holder=node('span');holder.dataset.align=file.align;
        const line=text.parentElement;
        if(line?.parentElement===root&&line.textContent===p&&file.width<=50){
          line.classList.add('half-photo');holder.style.setProperty('--pair-width',file.width*2+'%');
        }
        holder.style.display='block';holder.style.width=file.width+'%';
        fetchFile(file.id,holder).then(()=>{
          if(file.caption)holder.append(node('small',file.caption));
        });
        return holder;
      }
      const link=button(title,()=>follow(title));link.className='reference';return link;
    }));
  }
  for(const code of specials){
    const pre=code.parentElement,host=node('section');
    host.dataset.line=pre.dataset.line;pre.replaceWith(host);
    renderStudio(host,pre.dataset.studio,code.textContent.replace(/\n$/,''));
  }
}
function parseAttachment(text){
  const m=text.match(/^\[\[附件:([a-f0-9-]{36})(?:\|(\d{1,3})(?:\|(left|center|right)\|([^\]\n]*))?)?\]\]$/);
  if(!m)return;
  try{return {id:m[1],width:Math.min(100,Math.max(20,Number(m[2]||100))),align:m[3]||'left',caption:decodeURIComponent(m[4]||'')};}
  catch{return null;}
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
    const ext=row.name.split('.').pop().toLowerCase();
    const mime=new Map([['mp3','audio/mpeg'],['wav','audio/wav'],['m4a','audio/mp4'],['mp4','video/mp4'],['webm','video/webm'],['pdf','application/pdf']]).get(ext);
    const blob=new Blob([bytes],{type:mime||'application/octet-stream'});
    holder.replaceChildren(button('下载 '+row.name,()=>download(blob,row.name)));
    if(mime){
      const url=URL.createObjectURL(blob);urls.push(url);
      if(ext==='pdf'){
        const link=node('a','打开 PDF');link.href=url;link.target='_blank';link.rel='noopener noreferrer';holder.prepend(link);
      }else{
        const media=node(mime.startsWith('audio')?'audio':'video');
        media.controls=true;media.preload='metadata';media.src=url;holder.prepend(media);
      }
    }
    if(/\.(jpe?g|webp|png|gif)$/i.test(row.name)){
      const img=node('img');img.alt=row.name;
      img.src=URL.createObjectURL(blob);urls.push(img.src);holder.prepend(img);
      img.tabIndex=0;img.onclick=()=>zoomImage(img);
      img.onkeydown=e=>{if(e.key==='Enter')img.click();};
    }
  }catch{holder.textContent='附件不可用';}
}
async function upload(file,returnId=false){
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
    if(token===generation&&returnId)return row.id;
    if(token===generation)insert('\n[[附件:'+row.id+']]\n');
  }catch{message('附件上传失败。');}
}
function initWorkspace(){
  const templates={会议:'# 会议纪要\n## 讨论要点\n- \n## 行动项\n- [ ] ',学习:'# 学习记录\n## 核心概念\n\n## 实践\n\n## 疑问\n',日记:'## 今日计划\n- [ ] \n## 今日记录\n\n## 复盘\n'};
  $('template').onchange=e=>{
    if($('body').hidden)$('mode').click();
    if(e.target.value)insert(templates[e.target.value]);
    e.target.value='';
  };
  $('close-panel').onclick=closePanel;
  $('drafts').onclick=drafts;
  $('trash').onclick=bin;
  $('history-btn').onclick=versions;

  $('sort').onclick=sortBlocks;

  $('upload').onclick=()=>$('attachment').click();
  $('camera-btn').onclick=()=>$('camera').click();
  $('attachment').onchange=$('camera').onchange=async e=>{
    const files=Array.from(e.target.files),token=generation;
    e.target.value='';
    const refs=[];
    for(const file of files){
      if(token!==generation)return;
      const id=await upload(file,true);
      if(id)refs.push('[[附件:'+id+']]');
    }
    if(token===generation&&refs.length)insert('\n'+refs.join('\n')+'\n');
  };
  $('layout-btn').onclick=()=>{
    const box=panel('段落排版');
    for(const [key,label] of Object.entries({left:'左对齐',center:'居中',right:'右对齐',quote:'引用',callout:'💡 提示',warning:'⚠️ 警告',divider:'分割线'})){
      box.append(button(label,()=>{
        closePanel();
        if(key==='divider')insert('\n---\n');
        else $('format').onclick({target:{dataset:{format:key}}});
      }));
    }
  };
  $('body').onpaste=e=>{
    const file=e.clipboardData.files[0];
    if(file){e.preventDefault();upload(file);}
  };
  $('md').onclick=()=>download(new Blob([fields().body],{type:'text/markdown'}),(fields().title||'笔记')+'.md');
  $('pdf').onclick=()=>{if($('preview').hidden)$('mode').click();window.print();};
  $('links').onclick=()=>{
    const box=panel('引用这篇笔记');
    const refs=active?notes.filter(n=>targets(n.body).includes(active.title)):[];
    if(!refs.length)box.append('使用 [[笔记标题]] 创建链接。');
    refs.forEach(n=>box.append(button(n.title,()=>openNote(n))));
  };
  for(const field of [$('title'),$('body'),$('blocks')]){
    field.addEventListener('compositionstart',()=>{composing=true;clearTimeout(timer);});
    field.addEventListener('compositionend',()=>{composing=false;if(dirty)scheduleSave();});
  }
  initBlocks();
}
function updateRecovery(){
  $('drafts').hidden=true;
  try{
    if(user)$('drafts').hidden=!Object.keys(localStorage).some(k=>k.startsWith(draftPrefix()) && k!==draftPrefix()+draftId);
  }catch{}
}

// Work on a bounded raster copy. Never overwrite an attachment used by another note.
async function editPhoto(img,done){
  const token=generation;
  try{await img.decode();}catch{return message('图片尚未加载，请稍后再试。');}
  if(!img.isConnected||token!==generation)return;
  const box=panel('编辑图片'),canvas=node('canvas'),ctx=canvas.getContext('2d');
  const controls=node('div'),hint=node('p','在图片上拖动框选裁剪范围，或切换到画笔标注。');
  controls.className='row';canvas.className='photo-edit';
  const scale=Math.min(1,2048/Math.max(img.naturalWidth,img.naturalHeight));
  let start,copy;
  function reset(){
    start=null;canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
    ctx.drawImage(img,0,0,canvas.width,canvas.height);
  }
  reset();
  const mode=node('select');mode.setAttribute('aria-label','图片工具');
  mode.add(new Option('裁剪','crop'));mode.add(new Option('画笔','pen'));
  const ink=node('input');ink.type='color';ink.value='#ff2929';ink.setAttribute('aria-label','画笔颜色');
  function snapshot(){
    const c=node('canvas');c.width=canvas.width;c.height=canvas.height;
    c.getContext('2d').drawImage(canvas,0,0);return c;
  }
  function point(e){
    const r=canvas.getBoundingClientRect();
    return [Math.max(0,Math.min(canvas.width,(e.clientX-r.left)*canvas.width/r.width)),
      Math.max(0,Math.min(canvas.height,(e.clientY-r.top)*canvas.height/r.height))];
  }
  canvas.onpointerdown=e=>{
    if(!e.isPrimary)return;
    canvas.setPointerCapture(e.pointerId);copy=snapshot();start=point(e);
    ctx.lineWidth=Math.max(2,canvas.width/160);ctx.strokeStyle=ink.value;ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(...start);
  };
  function restore(){ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(copy,0,0);}
  canvas.onpointermove=e=>{
    if(!start||!e.isPrimary)return;
    const [x,y]=point(e);
    if(mode.value==='pen'){ctx.lineTo(x,y);ctx.stroke();}
    else{restore();ctx.strokeRect(...start,x-start[0],y-start[1]);}
  };
  canvas.onpointercancel=()=>{if(start)restore();start=null;};
  canvas.onpointerup=e=>{
    if(!start||!e.isPrimary)return;
    if(mode.value==='crop'){
      const [x,y]=point(e),w=Math.abs(x-start[0]),h=Math.abs(y-start[1]);
      if(w<5||h<5)restore();
      else{
        canvas.width=w;canvas.height=h;
        ctx.drawImage(copy,-Math.min(x,start[0]),-Math.min(y,start[1]));
      }
    }
    start=null;
  };
  controls.append(mode,ink,button('旋转',()=>{
    const src=snapshot();canvas.width=src.height;canvas.height=src.width;
    ctx.save();ctx.translate(canvas.width,0);ctx.rotate(Math.PI/2);ctx.drawImage(src,0,0);ctx.restore();
  }),button('还原',reset));
  const save=button('保存副本并替换此图',async()=>{
    save.disabled=true;
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.9));
    if(!save.isConnected||token!==generation)return;
    if(!blob||blob.size>2097152){hint.textContent='图片过大，请裁剪后再试。';save.disabled=false;return;}
    const id=await upload(new File([blob],blob.type==='image/webp'?'编辑副本.webp':'编辑副本.png',{type:blob.type}),true);
    if(!id){hint.textContent='保存失败，请检查存储空间。';save.disabled=false;return;}
    if(save.isConnected&&token===generation&&img.isConnected){closePanel();done(id);}
  });
  box.append(controls,hint,canvas,save);
}
