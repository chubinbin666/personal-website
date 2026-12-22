const base = 'https://wqfpfhxquviecghyklox.supabase.co';
const apikey = 'sb_publishable_UX8ZK9BYCArAwyB4PWc9AQ_uKBCC6gy';
const db = supabase.createClient(base, apikey, {
  auth: { storage: loginStorage, detectSessionInUrl:false, storageKey:sessionKey }
});
const $ = id => document.getElementById(id);
let folders=[], folderScope="all";
let notes=[], active=null, dirty=false, busy=false, user=null;
const message = text => $('msg').textContent=text;
window.addEventListener("pageshow", e => { if(e.persisted) location.reload(); });
const discard = () => !dirty || confirm('放弃尚未保存的修改？');
function clear() {
  user=null;
  notesAppearance(null);
  notes=[];
  $('list').replaceChildren();
  $('search').value='';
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
  active=note;
  dirty=false;
  $('title').value=note?.title || '';
  renderFolderPicker(note ? note.folder_id : folderScope);
  $('body').value=note?.body || '';
  $('state').textContent=note?'云端笔记':'新笔记';
  $('state').dataset.dirty='false';
  $('note-menu').hidden=!note;
  $('note-menu').open=false;
  $('outline').hidden=true;
  $('outline').open=false;
  $('outline-list').replaceChildren();
  $('preview').replaceChildren();
  $('preview').hidden=true;
  $('body').hidden=false;
  $('format').hidden=false;
  $('mode').textContent='预览';
  render();
}
function render() {
  renderFolders();
  const list=$('list');
  const scroll=list.scrollTop;
  list.replaceChildren();
  const term=$('search').value.trim().toLowerCase();
  for (const note of notes) {
    if (folderScope!=='all' && (note.folder_id || '')!==folderScope) continue;
    if (!(note.title+' '+note.body).toLowerCase().includes(term)) continue;
    const b=document.createElement('button');
    const title=document.createElement('b');
    title.textContent=note.title;
    const summary=document.createElement('span');
    summary.className='summary';
    summary.textContent=note.body.replace(/\s+/g,' ').trim().slice(0,120) || '空白笔记';
    b.append(title,summary);
    b.setAttribute('aria-current',String(note.id===active?.id));
    const time=document.createElement('time');
    time.textContent=new Date(note.updated_at).toLocaleString('zh-CN');
    b.append(time);
    b.onclick=()=>{if(discard()){message('');edit(note);setView('detail');if(mobileLayout.matches)$('mode').focus({preventScroll:true})}};
    list.append(b);
  }
  list.scrollTop=scroll;
  if(!list.childElementCount) list.textContent=term?'没有匹配的笔记':'暂无笔记，开始写第一篇吧。';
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
  for (const folder of [{id:'all',name:'全部笔记'},{id:'',name:'未分类'},...orderedFolders()]) {
    const button=document.createElement('button');
    button.type='button';
    button.textContent=folder.name;
    button.dataset.depth=folder.depth || 0;
    button.setAttribute('aria-current',String(folderScope===folder.id));
    button.onclick=()=>{
      if (folderScope===folder.id || !discard()) return;
      folderScope=folder.id;
      if (dirty || !active) edit(active);
      else render();
      tree.querySelector('[aria-current=true]')?.focus({preventScroll:true});
    };
    tree.append(button);
  }
  $('folder-current').textContent=folderScope==='all'?'全部笔记':folderName(folderScope);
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

function askFolderName(label, initial='') {
  const name=prompt(label,initial)?.trim();
  if (!name) return null;
  if (name.length>80) {
    message('文件夹名称最多 80 个字符。');
    return null;
  }
  return name;
}

$('folder-create').onclick=()=>{
  if (!discard()) return;
  const parent=folders.find(folder=>folder.id===folderScope);
  if (parent?.depth===3) return;
  const name=askFolderName(parent?'输入子文件夹名称':'输入文件夹名称');
  if (!name) return;
  run(async()=>{
    const created=check(await read(db.from('note_folders')
      .insert({name,parent_id:parent?.id || null,depth:(parent?.depth || 0)+1})
      .select('id,parent_id,depth,name')));
    folders.push(created);
    folderScope=created.id;
    edit(null);
    message('文件夹已创建。');
  });
};
$('folder-rename').onclick=()=>{
  const folder=folders.find(item=>item.id===folderScope);
  if (!folder || !discard()) return;
  const name=askFolderName('输入新的文件夹名称',folder.name);
  if (!name || name===folder.name) return;
  run(async()=>{
    check(await read(db.from('note_folders').update({name}).eq('id',folder.id).select('id')));
    folder.name=name;
    edit(active);
    message('文件夹已重命名。');
  });
};
$('folder-delete').onclick=()=>{
  const folder=folders.find(item=>item.id===folderScope);
  if (!folder || !discard() || !confirm('删除此文件夹及其子文件夹？里面的笔记会保留在未分类。')) return;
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
  const {data,error}=await request;
  if(error) fail('请求失败，请检查网络或登录状态。重试写入前请核对云端记录。');
  return data;
}
async function run(task) {
  if(busy)return;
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
  notes=all;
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
$('logout').onclick=()=>{if(discard())run(async()=>{
  clear();
  const {error}=await db.auth.signOut({scope:'local'});
  forgetDevice();
  if(error){alert("本页已退出，服务端会话撤销未确认。");location.reload();return}
  message('已退出登录。');
})};
$('search').oninput=render;
$('add').onclick=()=>{if(discard()){edit(null);setView('detail');message('');$('title').focus()}};
$('back').onclick=()=>{
  if (!discard()) return;
  if (dirty) edit(active);
  setView('list');
  const selection=$('list').querySelector('[aria-current=true]') || $('search');
  selection.focus({preventScroll:true});
};
$('reload').onclick=()=>{if(discard())run(load)};
$('folder-target').onchange=$('title').oninput=$('body').oninput=()=>{dirty=true;$('state').textContent='未保存';$('state').dataset.dirty='true';message('')};
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=''}};
$('mode').onclick=()=>{
  const preview=$('preview');
  preview.hidden=!preview.hidden;
  $('body').hidden=!preview.hidden;
  $('mode').textContent=preview.hidden?'预览':'编辑';
  $('format').hidden=!preview.hidden;
  preview.replaceChildren();
  const outline=$('outline');
  const links=$('outline-list');
  links.replaceChildren();
  outline.hidden=true;
  if (!preview.hidden) {
    renderMarkdownPreview($('body').value,preview);
    for (const heading of preview.querySelectorAll('h1,h2,h3')) {
      const link=document.createElement('button');
      link.type='button';
      link.textContent=heading.textContent;
      link.dataset.level=heading.tagName.slice(1);
      heading.tabIndex=-1;
      link.onclick=()=>{
        heading.focus({preventScroll:true});
        heading.scrollIntoView({block:'start'});
      };
      links.append(link);
    }
    outline.hidden=!links.childElementCount;
  }
};

const markdownFormats={
  heading: ['# ', '', '标题', true],
  bold: ['**', '**', '文字', false],
  list: ['- ', '', '列表项', true],
  code: ['```\n', '\n```', '代码', true]
};
$('format').onclick=event=>{
  const format=markdownFormats[event.target.dataset.format];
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
};

function renderMarkdownPreview(text,preview) {
  let code=null;
  let list=null;
  for (const line of text.split(/\r?\n/)) {
    if (/^```(?:[\w+-]+)? *$/.test(line)) {
      list=null;
      if (code) code=null;
      else {
        const pre=document.createElement('pre');
        code=document.createElement('code');
        pre.append(code);
        preview.append(pre);
      }
      continue;
    }
    if (code) {
      code.append(line+'\n');
      continue;
    }
    const heading=line.match(/^(#{1,3}) +/);
    const bullet=line.match(/^[-*] +/);
    if (bullet && !list) {
      list=document.createElement('ul');
      preview.append(list);
    }
    if (!bullet) list=null;
    const node=document.createElement(heading?'h'+heading[1].length:bullet?'li':'div');
    const parts=line.slice((heading || bullet)?.[0].length || 0).split(/(\*\*[^*]+\*\*)/);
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
$('save').onclick=()=>run(async()=>{
  const row={title:$('title').value.trim(),body:$('body').value,folder_id:$('folder-target').value || null};
  if(!row.title)fail('请输入标题。');
  const table=db.from('notes');
  const query=active?current(table.update(row)):table.insert(row);
  $('state').textContent='正在保存…';
  let saved;
  try {saved=check(await read(query.select()))}
  catch(error) {
    $('state').textContent='保存失败 · 未保存';
    $('state').dataset.dirty='true';
    throw error;
  }
  notes=[saved,...notes.filter(n=>n.id!==saved.id)];
  edit(saved);
  $('state').textContent='已保存';
  message('已保存到云端。');
});
$('remove').onclick=()=>{
  if(active && confirm('永久删除这篇笔记及未保存修改？'))run(async()=>{
    check(await read(current(db.from('notes').delete()).select()));
    notes=notes.filter(n=>n.id!==active.id);
    edit(null);
    setView('list');
    message('已删除。');
  });
};
$('backup').onclick=()=>{
  if(!confirm('导出当前列表中的全部已加载笔记，不含未保存修改。文件含私人内容，请妥善保管。'))return;
  const blob=new Blob([JSON.stringify(notes.map(({title,body})=>({title,body})))],{type:'application/json'});
  if(blob.size>10000000) message("导出文件大于 10 MB，请分拆为多个 JSON 数组后导入。");
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download='CBB Home 笔记.json';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
};
$('restore').onclick=()=>{if(discard())$('file').click()};
$('file').onchange=()=>run(async()=>{
  const file=$('file').files[0];
  $('file').value='';
  if(!file||file.size>10000000)fail('请选择 10 MB 以内的 JSON 备份。');
  let rows;
  try{rows=JSON.parse(await file.text())}catch{fail('无效的 JSON 文件。')}
  if(!Array.isArray(rows)||!rows.length||!rows.every(n=>typeof n?.title==='string'&&n.title.trim()&&n.title.length<=160&&typeof n.body==='string'&&n.body.length<=100000))fail('备份为空或格式错误。');
  if(!confirm('将新增 '+rows.length+' 篇笔记，重复导入会生成副本。'))return message('已取消。');
  await read(db.from('notes').insert(rows.map(({title,body})=>({title,body}))));
  edit(null);
  try{await load()}catch{fail('导入已完成，请刷新查看，不要重复导入。')}
  message('导入完成。');
});
clear();
run(async()=>{
  if((await db.auth.getSession()).data.session)await enter();
  else message('');
});
