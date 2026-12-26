// Encrypted bodies stay encrypted in the normal editor, search, drafts, exports and snapshots.
const bytes64=bytes=>{
  let text='';
  for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(text);
};
const from64=value=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
async function noteKey(password,salt){
  const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function seal(text,password){
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},await noteKey(password,salt),new TextEncoder().encode(text));
  return 'SJ-LOCK-1:'+bytes64(salt)+':'+bytes64(iv)+':'+bytes64(new Uint8Array(cipher));
}
async function unseal(body,password){
  const [,salt,iv,data]=body.split(':');
  const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:from64(iv)},await noteKey(password,from64(salt)),from64(data));
  return new TextDecoder().decode(bytes);
}
function protect(){
  if(!fields().title)return message('请先填写标题。');
  if(saving||busy)return message('正在保存，请稍后再试。');
  clearTimeout(timer);
  const sealed=locked(active),box=panel(sealed?'解锁编辑':'单篇正文加密'),token=generation;
  if(!sealed)$('panel').addEventListener('close',()=>{if(token===generation&&dirty&&!saving)scheduleSave();},{once:true});
  const pass=inputBox('独立密码（至少 10 位）','','password'),repeat=inputBox('再次输入密码','','password'),status=node('p');
  pass.autocomplete=sealed?'current-password':'new-password';repeat.autocomplete='new-password';
  box.append(node('p','只加密当前正文。标题、附件、早期版本、既有草稿和备份可能仍含明文。忘记密码无法找回。'),pass);
  if(!sealed)box.append(repeat);
  async function write(text,password){
    if(token!==generation||!status.isConnected||saving||busy)return;
    status.textContent='正在保存…';
    try{
      const body=password?await seal(text,password):text;
      if(body.length>100000)throw Error('加密后超过容量，请缩短正文。');
      if(token!==generation||!status.isConnected||saving||busy)return;
      saving=true;clearTimeout(timer);
      try{
        const row={...fields(),body},table=db.from('notes');
        const saved=check(await read((active?current(table.update(row)):table.insert(row)).select()));
        if(token!==generation)return;
        try{localStorage.removeItem(draftPrefix()+draftId);}catch{}
        notes=[saved,...notes.filter(n=>n.id!==saved.id)];
        closePanel();edit(saved);autoBackup();message(password?'已加密保存。':'已解除保护。');
      }finally{saving=false;}
    }catch(e){status.textContent=e.message;}
  }
  const submit=button(sealed?'解锁':'加密保存',async()=>{
    const pw=pass.value;
    if(!sealed){
      if(pw.length<10||pw!==repeat.value){status.textContent='请输入两次一致的密码，至少 10 位。';return;}
      submit.disabled=true;await write($('body').value,pw);submit.disabled=false;return;
    }
    try{
      const plain=await unseal(active.body,pw);
      if(!status.isConnected||token!==generation)return;
      const area=node('textarea');area.value=plain;area.rows=12;area.setAttribute('aria-label','受保护正文');
      const save=button('加密保存并关闭',async()=>{area.disabled=save.disabled=true;await write(area.value,pw);area.disabled=save.disabled=false;});
      box.replaceChildren(node('p','本次解锁只在此窗口有效，关闭前请手动保存。'),area,save,button('解除保护',async()=>{if(await ask('将当前内容以明文保存？'))write(area.value,null);}),status);
    }catch{status.textContent='密码不正确或正文损坏。';}
  });
  box.append(submit,status);pass.focus();
}
function guardEditor(){
  const on=locked(active);
  $('desk').classList.toggle('sealed',on);
  $('lock-notice').hidden=!on;
  $('mode').disabled=on;
  $('body').disabled=on;
  $('title').readOnly=on;
  $('folder-target').disabled=on;
  $('save').disabled=on;
  if(on){$('blocks').replaceChildren();$('body').value='';}
}
function snapshotKey(){return 'cbb.recovery.'+user;}
function autoBackup(){
  if(!user||!prefs.autoBackup||!notes.length)return;
  try{
    const all=JSON.parse(localStorage.getItem(snapshotKey())||'[]'),time=Date.now();
    const rows=notes.map(({title,body,folder_id})=>({title,body,folder_id}));
    const entry={time,rows};
    if(all.length&&time-all[0].time<600000)all[0]=entry;else all.unshift(entry);
    localStorage.setItem(snapshotKey(),JSON.stringify(all.slice(0,3)));
  }catch{message('自动备份失败，请检查本机空间并导出笔记。');}
}
function snapshots(){
  const box=panel('备份与恢复');
  box.append(node('p','在这台设备保存最近三份笔记快照，每十分钟内的保存合为一份。包含标题与正文，不含附件、历史和回收站。普通笔记以明文保存在浏览器。'));
  box.append(button(prefs.autoBackup?'停止自动备份':'开启本机自动备份',()=>{
    prefs.autoBackup=!prefs.autoBackup;persist();autoBackup();snapshots();
  }));
  let all=[];
  try{all=JSON.parse(localStorage.getItem(snapshotKey())||'[]');}catch{}
  for(const {time,rows} of all){
    const details=node('details');details.append(node('summary',new Date(time).toLocaleString()+' · '+rows.length+' 篇'));
    details.append(button('导出快照',()=>download(new Blob([JSON.stringify(rows)],{type:'application/json'}),'笔记快照.json')));
    for(const row of rows)details.append(button('恢复副本 · '+row.title,async()=>{
      if(!await discard()||!await ask('新增一篇副本，原笔记保持不变？'))return;
      closePanel();run(async()=>{
        const saved=check(await read(db.from('notes').insert({...row,folder_id:folders.some(f=>f.id===row.folder_id)?row.folder_id:null}).select()));
        notes.unshift(saved);displayNote(saved);
      });
    }));
    box.append(details);
  }
  if(all.length)box.append(button('清除本机快照',async()=>{if(await ask('删除这台设备上此账号的自动备份？')){localStorage.removeItem(snapshotKey());snapshots();}}));
}
// New notes have no server revision. Only this tab may replay its own queued inserts.
const queuedHere=new Set();
async function retryOffline(){
  if(!user||!navigator.onLine||user==='demo')return;
  if($('decision')){$('decision').addEventListener("close",()=>setTimeout(retryOffline,0),{once:true});return;}
  if(busy||saving){setTimeout(retryOffline,700);return;}
  if(dirty&&!blocked&&fields().title&&queuedHere.has(draftPrefix()+draftId))await saveNote(true);
  const owner=user;
  for(const key of Object.keys(localStorage).filter(k=>k.startsWith(draftPrefix()))){
    if(owner!==user)return;
    if(key===draftPrefix()+draftId)continue;
    try{
      const d=JSON.parse(localStorage.getItem(key));
      if(!d.pending||!d.title)continue;
      if(!queuedHere.has(key))continue;
      const row={title:d.title,body:d.body,folder_id:d.folder_id};
      if(row.body.length>100000)continue;
      const table=db.from('notes');
      // Mark the attempt before sending, so an ambiguous insert is never retried blindly.
      queuedHere.delete(key);
      const result=await read((d.id?table.update(row).eq('id',d.id).eq('revision',d.revision):table.insert(row)).select());
      if(!result.length){message('离线内容与云端版本不同，已保留本机草稿。');continue;}
      localStorage.removeItem(key);
      notes=[result[0],...notes.filter(n=>n.id!==result[0].id)];
      if(d.id&&active?.id===d.id&&!dirty)edit(result[0]);
      else render();
      autoBackup();
    }catch{message('仍有离线草稿待恢复。');}
  }
}
