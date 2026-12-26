const base = 'https://wqfpfhxquviecghyklox.supabase.co';
const apikey = 'sb_publishable_UX8ZK9BYCArAwyB4PWc9AQ_uKBCC6gy';
const db = supabase.createClient(base, apikey, {
  auth: { storage: loginStorage, detectSessionInUrl:false, storageKey:sessionKey }
});
const $ = id => document.getElementById(id);
const collapsed=new Set();
let folders=[], folderScope="all";
let notes=[], active=null, dirty=false, busy=false, user=null;
const message = text => $('msg').textContent=text;
window.addEventListener("pageshow", e => { if(e.persisted) location.reload(); });
const discard = async () => {
  if($('side-note').dataset.dirty==='yes'){
    if(!await ask('右栏有未保存的修改，放弃后继续？'))return false;
    clearSide();
  }
  if (saving) {message('正在保存，请稍候。');return false;}
  if (!dirty) return true;
  if (!await ask('离开当前编辑？未保存内容仅在本机草稿写入成功时可恢复。')) return false;
  clearTimeout(timer);
  return true;
};
function clear() {
  queuedHere.clear();clearSide();$('suggest').replaceChildren();
  document.querySelector('#decision[open]')?.close();
  bulkMode=false;chosenNotes.clear();trail=[];cursor=-1;
  resetWorkspace();
  collapsed.clear();
  user=null;
  notesAppearance(null);
  notes=[];
  $('list').replaceChildren();
  $('search').value='';
  $('desk').classList.remove('compact');
  folders=[];
  folderScope='all';
  setView('list');
  edit(null);
  $('desk').hidden=$('logout').hidden=true;
  $('login').hidden=false;
  $('login').reset();
}
const mobileLayout=matchMedia('(max-width:720px)');
let listScroll=0;
function setView(view) {
  const desk=$('desk');
  if (desk.dataset.view===view) return;
  if (mobileLayout.matches && view==='detail') listScroll=window.scrollY;
  desk.dataset.view=view;
  if (mobileLayout.matches) window.scrollTo(0,view==='detail'?0:listScroll);
}
function edit(note) {
  $('suggest').hidden=true;
  if(note&&note.id===$('side-note').dataset.id)clearSide();
  closeExtras();
  switchDraft();
  $('source').setAttribute('aria-pressed','false');
  $('source').textContent='源码';
  active=note;
  dirty=false;
  $('title').value=note?.title || '';
  renderFolderPicker(note ? note.folder_id : folderScope);
  $('body').value=note?.body || '';
  $('state').textContent=note?'云端笔记':'新笔记';
  $('state').dataset.dirty='false';
  $('note-menu').hidden=!note;
  $('note-menu').open=false;

  $('outline').open=false;
  $('outline-list').replaceChildren();
  delete $('preview').dataset.title;
  $('preview').replaceChildren();
  $('preview').hidden=true;
  $('body').hidden=false;
  $('format').hidden=false;
  $('mode').textContent='预览';
  buildEditor();guardEditor();rememberEdit(true);
  render();
}
function render() {
  setupHub();
  $('batch').textContent=bulkMode?'取消 · '+chosenNotes.size:'多选';
  $('bulk-move').hidden=$('bulk-delete').hidden=!bulkMode;
  showLinks();
  renderFolders();
  updateRecovery();
}
function folderName(id) {
  const folder=folders.find(item=>item.id===id);
  if (!folder) return '未分类';
  return folder.parent_id ? folderName(folder.parent_id)+' / '+folder.name : folder.name;
}
function orderedFolders(parent=null) {
  return folders.filter(folder=>folder.parent_id===parent)
    .sort((a,b)=>a.name.localeCompare(b.name,'zh-CN'))
    .flatMap(folder=>[folder,...orderedFolders(folder.id)]);
}
function renderFolderPicker(id) {
  const picker=$('folder-target');
  picker.replaceChildren(new Option('未分类',''));
  for (const folder of orderedFolders()) picker.add(new Option(folderName(folder.id),folder.id));
  picker.value=folders.some(folder=>folder.id===id)?id:'';
}
function renderFolders() {
  const tree=$('folder-tree');
  notesAppearance(user,folders.find(f=>f.id===folderScope));
  const selected=folders.find(folder=>folder.id===folderScope);
  tree.replaceChildren();
  const term=$('search').value.trim().toLowerCase();
  const list=$('list');
  list.replaceChildren();
  list.hidden=!term;
  $('folders').hidden=$('folder-controls').hidden=!!term;
  function entry(note,depth){
    const b=button('',async event=>{
      if(bulkMode){
        if(chosenNotes.has(note.id))chosenNotes.delete(note.id);else chosenNotes.add(note.id);
        render();return;
      }
      if(!acceptEntry(event,b))return;
      if(!await discard())return;
      folderScope=note.folder_id || '';
      message('');displayNote(note);
    });
    libraryItem(b,note,false);
    b.className='entry';
    if(bulkMode)b.dataset.checked=chosenNotes.has(note.id)?'yes':'no';
    b.style.paddingLeft=(14+depth*15)+'px';
    b.setAttribute('aria-current',String(active?.id===note.id));
    const title=node('span',note.title);
    const card=prefs.cards[note.id];
    if(card?.icon||locked(note))b.dataset.icon=(locked(note)?'🔒 ': '')+(card?.icon||'');
    highlight(title,term);b.append(title);
    if(term){
      const i=locked(note)?-1:note.body.toLowerCase().indexOf(term);
      const snippet=node('span',i<0?folderName(note.folder_id):note.body.slice(Math.max(0,i-12),i+55));
      snippet.className='summary';highlight(snippet,term);b.append(snippet);
    }
    return b;
  }
  if(term){
    const ids=scopeOnly?descendants(folderScope):null;
    for(const n of sortedNotes())if((!ids||ids.has(n.folder_id||''))&&(n.title+' '+(locked(n)?'':n.body)).toLowerCase().includes(term))list.append(entry(n,0));
    if(!list.childElementCount)list.textContent='没有匹配的笔记';
  }
  const ordered=sortedNotes();
  function branch(folder){
    const depth=folder.depth||1;
    const folded=collapsed.has(folder.id);
    const b=button(folder.name,()=>{
      if(folded)collapsed.delete(folder.id);else collapsed.add(folder.id);
      folderScope=folder.id;
      if(!active && !dirty)renderFolderPicker(folderScope);
      render();
    });
    b.style.paddingLeft=(8+15*(depth-1))+'px';
    b.setAttribute('aria-label',folder.name);
    b.setAttribute('aria-expanded',String(!folded));
    b.setAttribute('aria-current',String(folderScope===folder.id));
    libraryItem(b,folder,true);
    const icon=prefs.icons[folder.id];
    if(icon){b.style.borderLeft='4px solid '+icon.color;b.textContent=(icon.icon||'')+' '+folder.name;}
    const group=folder.id?descendants(folder.id):new Set(['']);
    b.dataset.count=notes.filter(n=>group.has(n.folder_id||'')).length;
    tree.append(b);
    if(folded)return;
    const count=tree.childElementCount;
    if(folder.id)folders.filter(f=>f.parent_id===folder.id).forEach(branch);
    for(const n of ordered)if((n.folder_id||'')===folder.id)tree.append(entry(n,depth));
    if(count===tree.childElementCount){
      const empty=node('div','暂无笔记');empty.style.marginLeft=(30+depth*15)+'px';tree.append(empty);
    }
  }
  if(!term){
    folders.filter(f=>!f.parent_id).forEach(branch);
    branch({id:'',name:'未分类'});
  }
  $('root-create').hidden=!selected;
  $('folder-create').disabled=selected?.depth===3;
  $('folder-create').textContent=selected
    ? selected.depth===3?'已达三级':'新建子文件夹'
    : '新建文件夹';
  $('folder-rename').hidden=$('folder-delete').hidden=!selected;
}

async function readFolders() {
  const all=[];
  for (let i=0;;i+=100) {
    const page=await read(db.from('note_folders').select('id,parent_id,depth,name').order('id').range(i,i+99));
    all.push(...page);
    if (page.length<100) return all;
  }
}

async function askFolderName(label, initial='') {
  const name=await ask(label,initial);
  if (!name) return null;
  if (name.length>80) {
    message('文件夹名称最多 80 个字符。');
    return null;
  }
  return name;
}

$('root-create').onclick=()=>createFolder(null);
$('folder-create').onclick=()=>createFolder(folderScope);
async function createFolder(id){
  if (!await discard()) return;
  const parent=folders.find(folder=>folder.id===id);
  if (parent?.depth===3) return;
  const name=await askFolderName(parent?'输入子文件夹名称':'输入文件夹名称');
  if (!name) return;
  run(async()=>{
    const created=check(await read(db.from('note_folders')
      .insert({name,parent_id:parent?.id || null,depth:(parent?.depth || 0)+1})
      .select('id,parent_id,depth,name')));
    for(let f=parent;f;f=folders.find(x=>x.id===f.parent_id))collapsed.delete(f.id);
    $('folders').open=true;
    folders.push(created);
    folderScope=created.id;
    edit(null);
    message('文件夹已创建。');
    $('folder-tree').querySelector('button[aria-expanded][aria-current=true]')?.scrollIntoView({block:'nearest'});
  });
};
$('folder-rename').onclick=async()=>{
  const folder=folders.find(item=>item.id===folderScope);
  if (!folder || !await discard()) return;
  const name=await askFolderName('输入新的文件夹名称',folder.name);
  if (!name || name===folder.name) return;
  run(async()=>{
    check(await read(db.from('note_folders').update({name}).eq('id',folder.id).select('id')));
    folder.name=name;
    edit(active);
    message('文件夹已重命名。');
  });
};
$('folder-delete').onclick=async()=>{
  const folder=folders.find(item=>item.id===folderScope);
  if (!folder || !await discard() || !await ask('删除「'+folder.name+'」及其子文件夹？笔记会保留在未分类。')) return;
  run(async()=>{
    check(await read(db.from('note_folders').delete().eq('id',folder.id).select('id')));
    folderScope='';
    edit(null);
    try {await load()} catch {fail('文件夹已删除，请刷新核对列表。')}
    message('文件夹已删除，笔记保留在未分类。');
  });
};

function fail(text){throw new Error(text)}
async function read(request) {
  const owner=user;
  const {data,error}=await request;
  if(owner!==user)fail('登录状态已变更。');
  if(error) fail('请求失败，请检查网络或登录状态。重试写入前请核对云端记录。');
  return data;
}
async function run(task) {
  if(busy || saving)return;
  busy=true;
  message('处理中…');
  $('desk').inert=$('login').inert=$('logout').disabled=true;
  try {await task()} catch(e) {message(e.message || '请求失败，请重试。')}
  finally {busy=false;$('desk').inert=$('login').inert=$('logout').disabled=false}
}
async function load() {
  const all=[];
  for(let i=0;;i+=100){
    const page=await read(db.from('notes').select('*').order('updated_at',{ascending:false}).order('id').range(i,i+99));
    all.push(...page);
    if(page.length<100) break;
  }
  folders=await readFolders();
  if (folderScope && folderScope!=='all' && !folders.some(folder=>folder.id===folderScope)) folderScope='all';
  trash=all.filter(n=>n.deleted_at);
  notes=all.filter(n=>!n.deleted_at);
  edit(notes.find(note=>folderScope==='all' || (note.folder_id || '')===folderScope));
  message('');
}
async function enter() {
  const {data,error}=await db.auth.getUser();
  if(error || !data.user) fail('登录状态无法验证，请重新登录。');
  $('logout').hidden=false;
  $('login').hidden=true;
  const members=await read(db.from('notes_members').select('user_id').eq('user_id',data.user.id));
  if(!members.length) fail('此账号尚未获准使用笔记，请联系管理员。');
  user=data.user.id;
  await load();
  $('desk').hidden=false;
}
db.auth.onAuthStateChange((event,session)=>{
  if(event==='SIGNED_OUT'||(user && session?.user.id!==user)) {
    clear();
    message('会话已结束，请重新登录。');
  }
});
$('login').onsubmit=e=>{
  e.preventDefault();
  run(async()=>{
    const remember=$('remember').checked;
    const password=$('password').value;
    $('password').value='';
    forgetDevice();
    const {error}=await db.auth.signInWithPassword({email:$('email').value.trim(),password});
    if(error) fail('登录失败，请检查邮箱、密码或网络。');
    if(remember){
      const value=sessionStorage.getItem(sessionKey);
      if(value){ rememberDevice(true); loginStorage.setItem(sessionKey,value); }
    }
    await enter();
  });
};
$('logout').onclick=async()=>{if(await discard())run(async()=>{
  clear();
  const {error}=await db.auth.signOut({scope:'local'});
  forgetDevice();
  if(error){alert("本页已退出，服务端会话撤销未确认。");location.reload();return}
  message('已退出登录。');
})};
$('search').oninput=render;
$('add').onclick=async()=>{if(await discard()){edit(null);setView('detail');message('');$('title').focus()}};
$('back').onclick=async()=>{
  document.activeElement?.blur();
  if(dirty && !blocked && fields().title && !saving)await saveNote(false);
  if (!await discard()) return;
  if (dirty) edit(active);
  setView('list');
  document.activeElement?.blur();
  hideSlash();closeExtras();
};
$('reload').onclick=async()=>{if(await discard())run(load)};
$('folder-target').onchange=$('title').oninput=$('body').oninput=()=>{rememberEdit();dirty=true;$('state').textContent='未保存';$('state').dataset.dirty='true';message('');scheduleSave()};
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=''}};
$('mode').onclick=()=>{
  closeExtras();
  const preview=$('preview');
  preview.hidden=!preview.hidden;
  $('body').hidden=!preview.hidden;
  buildEditor();
  $('mode').textContent=preview.hidden?'预览':'编辑';
  $('format').hidden=!preview.hidden;
  releaseFiles();
  preview.replaceChildren();
  $('outline').open=false;
  if (!preview.hidden) {
    preview.dataset.title=$('title').value;
    renderMarkdownPreview($('body').value,preview);
    enhance(preview);resumeReading();
  }
};

const markdownFormats={
  quote:['> ','','引用',true],callout:['💡 ','','提示',true],warning:['⚠️ ','','注意',true],
  center:['::center ','','居中',true],right:['::right ','','右对齐',true],left:['','','正文',true],
  todo:['- [ ] ','','待办事项',true],
  wiki:['[[',']]','笔记标题',false],
  table:['| 项目 | ',' |\n| --- | --- |\n| 示例 | 内容 |','说明',true],
  h2:['## ','','二级标题',true], h3:['### ','','三级标题',true], ordered:['1. ','','列表项',true],
  heading: ['# ', '', '标题', true],
  bold: ['**', '**', '文字', false],
  list: ['- ', '', '列表项', true],
  code: ['```\n', '\n```', '代码', true]
};
$('format').onclick=event=>{
  const key=event.target.dataset.format;
  if(key==='table'||key==='code')return insertBlock(key);
  if(richFormat(key))return;
  const format=markdownFormats[key];
  if (!format) return;
  const textarea=$('body');
  const [prefix,suffix,placeholder,block]=format;
  const start=textarea.selectionStart;
  const end=textarea.selectionEnd;
  const selected=textarea.value.slice(start,end) || placeholder;
  const leading=block && start>0 && textarea.value[start-1]!=='\n'?'\n':'';
  const trailing=block && end<textarea.value.length && textarea.value[end]!=='\n'?'\n':'';
  const replacement=leading+prefix+selected+suffix+trailing;
  if (textarea.value.length-(end-start)+replacement.length>textarea.maxLength) {
    message('正文已接近长度上限，无法插入格式。');
    return;
  }
  textarea.setRangeText(replacement,start,end);
  textarea.focus();
  textarea.setSelectionRange(start+leading.length+prefix.length,start+leading.length+prefix.length+selected.length);
  textarea.dispatchEvent(new Event('input'));
  buildEditor(textarea.selectionStart,textarea.selectionEnd);
};

function renderMarkdownPreview(text,preview) {
  let code=null;
  let list=null;
  const source=text.split(/\r?\n/);
  for (const [index,line] of source.entries()) {
    if (/^```(?:[\w+-]+)? *$/.test(line)) {
      list=null;
      if (code) code=null;
      else {
        const pre=document.createElement('pre');
        code=document.createElement('code');
        pre.dataset.studio=studioKey(line.slice(3).trim())||'';pre.dataset.line=index;pre.append(code);
        preview.append(pre);
      }
      continue;
    }
    if (code) {
      code.append(line+'\n');
      continue;
    }
    if(line==='---'){preview.append(document.createElement('hr'));list=null;continue;}
    const special=line.match(/^(> |💡 |⚠️ |::center |::right )/);
    const heading=line.match(/^(#{1,3}) +/);
    const bullet=line.match(/^(?:[-*]|\d+\.) +/);
    const listType=/^\d/.test(line)?'ol':'ul';
    if(list && list.localName!==listType)list=null;
    if (bullet && !list) {
      list=document.createElement(listType);
      preview.append(list);
    }
    if (!bullet) list=null;
    const node=document.createElement(heading?'h'+heading[1].length:bullet?'li':'div');
    node.dataset.line=index;
    if(special)decorateLine(node,special[0]);
    const parts=line.slice((special || heading || bullet)?.[0].length || 0).split(/(\*\*[^*]+\*\*)/);
    for (let i=0;i<parts.length;i++) {
      if (i%2) {
        const strong=document.createElement('strong');
        strong.textContent=parts[i].slice(2,-2);
        node.append(strong);
      } else node.append(parts[i]);
    }
    if (!node.textContent) node.textContent=' ';
    (list || preview).append(node);
  }
}

document.addEventListener('keydown',event=>{
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase()!=='s' || $('desk').hidden) return;
  event.preventDefault();
  if (dirty && !busy) $('save').click();
});
const current = query => query.eq('id',active.id).eq('revision',active.revision);
function check(rows){
  if(rows.length!==1)fail('记录已变更或权限失效。请复制未保存的内容，再刷新核对。');
  return rows[0];
}
$('save').onclick=()=>saveNote(false);
$('remove').onclick=async()=>{
  if(active && await ask('移入回收站？未保存的修改不计入云端版本。'))run(async()=>{
    clearTimeout(timer);
    const row=check(await read(current(db.from('notes').update({deleted_at:new Date().toISOString()})).select()));
    trash.unshift(row);
    notes=notes.filter(n=>n.id!==row.id);
    edit(null);
    setView('list');
    message('已移入回收站。');
  });
};
$('backup').onclick=async()=>{
  if(!await ask('导出全部正常笔记的标题和正文，不含文件夹、附件、历史、回收站和草稿。文件含私人内容，请妥善保管。'))return;
  const blob=new Blob([JSON.stringify(notes.map(({title,body})=>({title,body})))],{type:'application/json'});
  if(blob.size>10000000) message("导出文件大于 10 MB，请分拆为多个 JSON 数组后导入。");
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download='CBB Home 笔记.json';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
};
$('restore').onclick=async()=>{if(await discard())$('file').click()};
$('file').onchange=()=>run(async()=>{
  const file=$('file').files[0];
  $('file').value='';
  if(!file||file.size>10000000)fail('请选择 10 MB 以内的 JSON 备份。');
  if (/\.md$/i.test(file.name)) {
    const body=await file.text();
    if(body.length>100000)fail('Markdown 正文过长');
    edit(null);setView('detail');
    $('title').value=file.name.slice(0,-3).slice(0,160);
    $('body').value=body;buildEditor();
    changed();
    return;
  }
  let rows;
  try{rows=JSON.parse(await file.text())}catch{fail('无效的 JSON 文件。')}
  if(!Array.isArray(rows)||!rows.length||!rows.every(n=>typeof n?.title==='string'&&n.title.trim()&&n.title.length<=160&&typeof n.body==='string'&&n.body.length<=100000))fail('备份为空或格式错误。');
  if(!await ask('将新增 '+rows.length+' 篇笔记，重复导入会生成副本。'))return message('已取消。');
  await read(db.from('notes').insert(rows.map(({title,body})=>({title,body}))));
  edit(null);
  try{await load()}catch{fail('导入已完成，请刷新查看，不要重复导入。')}
  message('导入完成。');
});
initHub();
initMobile();
initTools();
initWorkspace();
clear();
run(async()=>{
  if((await db.auth.getSession()).data.session)await enter();
  else message('');
});
