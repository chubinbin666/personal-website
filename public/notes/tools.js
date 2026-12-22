// Session-local edit history. Do not mix notes, accounts or restored revisions.
let trail=[],cursor=-1,replaying=false;
function rememberEdit(reset=false){
  if(replaying)return;
  if(reset){trail=[];cursor=-1;}
  const state=[$('title').value,$('body').value,$('folder-target').value];
  if(trail[cursor]?.every((v,i)=>v===state[i]))return;
  trail.splice(cursor+1);
  trail.push(state);
  if(trail.length>60)trail.shift();
  cursor=trail.length-1;
}
function stepEdit(delta){
  const state=trail[cursor+delta];
  if(!state||composing)return;
  cursor+=delta;replaying=true;
  try{
    if(!$('preview').hidden)$('mode').click();
    [$('title').value,$('body').value,$('folder-target').value]=state;
    buildEditor();changed();
  }finally{replaying=false;}
}
const markers={i:'斜体',u:'下划线',s:'删除线',mark:'高亮',red:'红色',blue:'蓝色',green:'绿色'};
function decorated(parent,value,depth=0){
  if(depth>10){parent.append(value);return;}
  const re=/<(i|u|s|mark|red|blue|green)>([^\n]+?)<\/\1>/g;
  let last=0;
  for(const m of value.matchAll(re)){
    if(m.index>last)parent.append(value.slice(last,m.index));
    const span=node('span');span.dataset.style=m[1];
    decorated(span,m[2],depth+1);parent.append(span);last=m.index+m[0].length;
  }
  if(last<value.length)parent.append(value.slice(last));
}
function decorateTree(parent){
  const walk=document.createTreeWalker(parent,NodeFilter.SHOW_TEXT),texts=[];
  while(walk.nextNode())if(walk.currentNode.data.includes('<')&&!walk.currentNode.parentElement.closest('pre,table'))texts.push(walk.currentNode);
  for(const t of texts){const f=document.createDocumentFragment();decorated(f,t.data);t.replaceWith(f);}
}
let selectionSpan;
function showPalette(){
  const bar=$('palette21'),s=getSelection();
  if(!s.rangeCount||s.isCollapsed||!s.anchorNode.parentElement?.closest('.prose')||s.anchorNode.parentElement.closest('.prose')!==s.focusNode.parentElement?.closest('.prose')){
    bar.hidden=true;return;
  }
  const field=s.anchorNode.parentElement.closest('.prose');
  field.capture();
  const body=$('body'),a=body.selectionStart,b=body.selectionEnd;
  if(a===b||body.value.slice(a,b).includes('\n')){bar.hidden=true;return;}
  selectionSpan=[a,b];
  const r=s.getRangeAt(0).getBoundingClientRect();
  bar.hidden=false;
  bar.style.left=Math.max(5,Math.min(innerWidth-bar.offsetWidth-5,r.left))+'px';
  bar.style.top=(r.top>(visualViewport?.offsetTop||0)+64?r.top-53:r.bottom+8)+'px';
}
function applyMark(key){
  if(!selectionSpan)return;
  const [a,b]=selectionSpan,body=$('body'),text=body.value;
  if(a!==body.selectionStart||b!==body.selectionEnd)return;
  const l=key==='b'?'**':'<'+key+'>',r=key==='b'?'**':'</'+key+'>';
  const unwrap=text.slice(0,a).endsWith(l)&&text.slice(b).startsWith(r);
  if(!unwrap&&text.length+l.length+r.length>body.maxLength)return message('正文长度超限。');
  const chosen=text.slice(a,b);
  const start=unwrap?a-l.length:a+l.length;
  body.value=unwrap?text.slice(0,a-l.length)+chosen+text.slice(b+r.length):text.slice(0,a)+l+chosen+r+text.slice(b);
  changed();buildEditor(start,start+chosen.length);
}
function searchBody(){
  const box=panel('查找与替换'),query=node('input'),replace=node('input'),results=node('section');
  query.placeholder='查找正文';replace.placeholder='替换为（可留空）';
  function runSearch(){
    results.replaceChildren();
    if(!query.value)return;
    const raw=$('body').value,term=query.value;
    const matches=[];
    // Keep file identifiers, layout metadata and style delimiters intact.
    const guard=/\[\[附件:[^\]]+\]\]|<!--sj:[^\n]*?-->|<\/?(?:mark|red|blue|green|i|s|u)>/g;
    const spans=[...raw.matchAll(guard)];
    for(let i=raw.indexOf(term);i>=0;i=raw.indexOf(term,i+term.length)){
      if(!spans.some(m=>i<m.index+m[0].length && i+term.length>m.index))matches.push(i);
    }
    results.append(node('p','共 '+matches.length+' 处'));
    function apply(indices){
      if(raw!==$('body').value)return runSearch();
      let next='',last=0;
      for(const i of indices){next+=raw.slice(last,i)+replace.value;last=i+term.length;}
      next+=raw.slice(last);
      if(next.length>100000)return alertLimit(results);
      if(!$('preview').hidden)$('mode').click();
      $('body').value=next;changed();buildEditor();runSearch();
    }
    if(matches.length)results.append(button('全部替换',async()=>{if(await ask('替换 '+matches.length+' 处内容？'))apply(matches);}));
    for(const i of matches.slice(0,80)){
      const b=button('',()=>apply([i]));
      b.append(raw.slice(Math.max(0,i-14),i),node('mark',term),raw.slice(i+term.length,i+term.length+14),' · 替换');results.append(b);
    }
  }
  function alertLimit(el){el.prepend('替换后超过 10 万字。');}
  box.append(query,replace,results);query.oninput=runSearch;query.focus();
}
function readingKey(){return 'cbb.read.'+user+'.'+active?.id;}
function initTools(){
  const bar=node('div');bar.id='palette21';bar.hidden=true;document.body.append(bar);
  for(const [k,label] of Object.entries({b:'加粗',...markers})){
    const b=button(label,()=>applyMark(k));b.dataset.style=k;bar.append(b);
  }
  bar.onpointerdown=e=>e.preventDefault();
  document.addEventListener('selectionchange',showPalette);
  window.addEventListener('scroll',()=>bar.hidden=true);
  $('undo').onclick=()=>stepEdit(-1);$('redo').onclick=()=>stepEdit(1);
  $('find').onclick=searchBody;
  document.addEventListener('keydown',e=>{
    if($('desk').hidden||document.querySelector('dialog[open]')||!e.target.closest('article')||!(e.ctrlKey||e.metaKey))return;
    const k=e.key.toLowerCase();
    if(k==='z'||k==='y'){e.preventDefault();stepEdit(k==='y'||e.shiftKey?1:-1);}
    if(k==='f'){e.preventDefault();searchBody();}
  });
  window.addEventListener('scroll',()=>{
    if(user&&active&&!$('preview').hidden&&(!mobileLayout.matches||$('desk').dataset.view==='detail')){
      try{localStorage.setItem(readingKey(),scrollY);}catch{}
    }
  },{passive:true});
  $('batch').onclick=()=>{
    bulkMode=!bulkMode;chosenNotes.clear();render();
  };
  $('bulk-move').onclick=()=>pickTarget([...chosenNotes]);
  $('bulk-delete').onclick=()=>batchNotes([...chosenNotes],null,true);
}
function resumeReading(){
  if(!active)return;
  try{
    const y=Number(localStorage.getItem(readingKey())),token=generation;
    if(y>0)requestAnimationFrame(()=>{if(token===generation&&!$('preview').hidden)scrollTo(0,y);});
  }catch{}
}
let bulkMode=false,dragged=null;
const chosenNotes=new Set();
function descendants(id){
  const set=new Set([id]);
  for(let i=0;i<3;i++)for(const f of folders)if(set.has(f.parent_id))set.add(f.id);
  return set;
}
async function batchNotes(ids,target,remove=false){
  if(!ids.length)return message('请先选择笔记。');
  if(remove&&!await ask('把 '+ids.length+' 篇笔记移入回收站？'))return;
  if(!await discard())return;
  closePanel();
  run(async()=>{
    let done=0;
    try{
      for(const id of ids){
        const n=notes.find(x=>x.id===id);
        const patch=remove?{deleted_at:new Date().toISOString()}:{folder_id:target||null};
        check(await read(db.from('notes').update(patch).eq('id',id).eq('revision',n.revision).select()));
        done++;
      }
    }finally{
      chosenNotes.clear();bulkMode=false;folderScope='all';await load();
      message('已处理 '+done+' 篇。');
    }
  });
}
async function moveFolder(id,parent){
  const root=folders.find(f=>f.id===id),dest=folders.find(f=>f.id===parent);
  const ids=descendants(id),delta=(dest?.depth||0)+1-root.depth;
  if(ids.has(parent)||folders.some(f=>ids.has(f.id)&&f.depth+delta>3)){
    closePanel();return message('不能移到自身或子目录，也不能超过三级。');
  }
  if(!await discard())return;
  closePanel();
  run(async()=>{
    await read(db.rpc('move_note_folder',{source_id:id,target_id:parent||null}));
    collapsed.delete(parent);await load();message('文件夹已移动。');
  });
}
function pickTarget(ids,folder=false){
  if(!ids.length)return message('请先选择笔记。');
  const box=panel('选择移动位置');
  for(const f of [{id:'',name:folder?'顶层':'未分类'},...orderedFolders()]){
    if(folder&&descendants(ids[0]).has(f.id))continue;
    box.append(button(f.id?folderName(f.id):f.name,()=>folder?moveFolder(ids[0],f.id):batchNotes(ids,f.id)));
  }
}
function libraryItem(b,item,folder){
  let timer,x,y,held=false;
  const menu=()=>{
    if(!item.id)return;
    const box=panel(folder?item.name:item.title);
    box.append(button('移动到…',()=>pickTarget([item.id],folder)));
    if(folder){
      for(const [label,id] of [['新建子文件夹','folder-create'],['重命名','folder-rename'],['删除文件夹','folder-delete']]){
        if(item.depth===3&&id==='folder-create')continue;
        box.append(button(label,()=>{closePanel();folderScope=item.id;render();$(id).click();}));
      }
    }else{
      for(const copy of [false,true])box.append(button(copy?'复制笔记':'重命名',async()=>{
        const title=await ask('笔记标题',copy?item.title+' 副本':item.title);
        if(!title||!await discard())return;
        closePanel();
        run(async()=>{
          const table=db.from('notes');
          const query=copy?table.insert({title,body:item.body,folder_id:item.folder_id}):table.update({title}).eq('id',item.id).eq('revision',item.revision);
          const saved=check(await read(query.select()));
          await load();edit(saved);
        });
      }));
      box.append(button('移入回收站',()=>batchNotes([item.id],null,true)));
    }
  };
  b.oncontextmenu=e=>{e.preventDefault();clearTimeout(timer);menu();};
  b.addEventListener('touchstart',e=>{
    held=false;if(e.touches.length!==1)return;
    x=e.touches[0].clientX;y=e.touches[0].clientY;
    timer=setTimeout(()=>{held=true;menu();},550);
  },{passive:true});
  b.ontouchmove=e=>{if(Math.hypot(e.touches[0].clientX-x,e.touches[0].clientY-y)>10)clearTimeout(timer);};
  b.ontouchcancel=b.ontouchend=()=>clearTimeout(timer);
  b.addEventListener('click',e=>{if(held){held=false;e.stopImmediatePropagation();}},true);
  b.draggable=!!item.id&&!mobileLayout.matches;
  b.ondragstart=e=>{dragged={id:item.id,folder};e.dataTransfer.setData('text/plain',folder?item.name:item.title);};
  b.ondragend=()=>dragged=null;
  if(folder){
    b.ondragover=e=>{if(dragged)e.preventDefault();};
    b.ondrop=e=>{
      if(!dragged)return;
      e.preventDefault();
      if(dragged.folder)moveFolder(dragged.id,item.id);else batchNotes([dragged.id],item.id);
    };
  }
}
function zoomImage(img){
  const box=panel('图片预览'),stage=node('div'),pic=node('img'),slider=node('input');
  stage.className='zoom-stage';pic.src=img.src;pic.alt=img.alt;
  slider.type='range';slider.min=50;slider.max=400;slider.value=100;slider.setAttribute('aria-label','缩放图片');
  slider.oninput=()=>pic.style.width=slider.value+'%';
  let dist,size;
  function gap(e){const [a,b]=e.touches;return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);}
  stage.ontouchstart=e=>{if(e.touches.length===2){dist=gap(e);size=+slider.value;}};
  stage.addEventListener('touchmove',e=>{
    if(e.touches.length!==2||!dist)return;
    e.preventDefault();slider.value=size*gap(e)/dist;slider.oninput();
  },{passive:false});
  pic.ondblclick=()=>{slider.value=+slider.value===100?200:100;slider.oninput();};
  stage.append(pic);box.append(slider,stage);
}
function codeTools(code,bar,grid,block){
  const layer=node('pre');
  layer.className='highlight21';layer.setAttribute('aria-hidden','true');
  const wrap=node('div');wrap.className='syntax';grid.append(wrap);wrap.append(layer,code);
  function color(){
    layer.replaceChildren();
    const re=/(\/\/[^\n]*|#[^\n]*|"[^"\n]*"|'[^'\n]*'|\b(?:const|let|var|function|return|async|await|def|class|if|else|for|while|import|from|select|where|insert|into|true|false|null|\d+)\b)/gi;
    code.value.split(re).forEach((v,i)=>{
      if(i%2){
        const token=node('span',v);token.className=/^['"]/.test(v)?'string':/^[#/]/.test(v)?'comment':'keyword';layer.append(token);
      }else layer.append(v);
    });
    layer.scrollLeft=code.scrollLeft;
  }
  code.onscroll=()=>layer.scrollLeft=code.scrollLeft;
  code.addEventListener('input',color);color();
  code.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&!e.isComposing){
      e.preventDefault();
      const line=code.value.slice(0,code.selectionStart).split('\n').pop();
      code.setRangeText('\n'+line.match(/^\s*/)[0]+(/[{:[]\s*$/.test(line)?'  ':''),code.selectionStart,code.selectionEnd,'end');
      code.dispatchEvent(new Event('input'));
    }
    if(e.key==='Escape'&&block.classList.contains('wide'))wide.click();
    if(e.key==='Tab')color();
  });
  const wide=button('全屏',()=>{
    wide.textContent=block.classList.toggle('wide')?'退出全屏':'全屏';code.focus();
  });
  bar.insertBefore(wide,bar.lastChild);
}
function layoutSheet(table,widths,merges){
  table.style.minWidth=widths.reduce((a,b)=>a+b,0)+'px';
  const group=node('colgroup');
  widths.forEach(w=>{const col=node('col');col.style.width=w+'px';group.append(col);});table.prepend(group);
  for(const [r,c,h,w] of merges){
    const cell=table.rows[r]?.cells[c];
    if(!cell||!table.rows[r+h-1]?.cells[c+w-1])continue;
    cell.colSpan=w;cell.rowSpan=h;
    for(let y=r;y<r+h;y++)for(let x=c;x<c+w;x++)if(x!==c||y!==r)table.rows[y].cells[x].hidden=true;
  }
}
function sheetMeta(text,cols){
  const fallback={widths:Array(cols).fill(140),merges:[]};
  if(!text)return fallback;
  try{
    const {widths,merges}=JSON.parse(text.slice(7,-3));
    if(widths.length!==cols||!widths.every(n=>Number.isInteger(n)&&n>=90&&n<=640)||!Array.isArray(merges)||merges.length>750)return fallback;
    if(!merges.every(a=>Array.isArray(a)&&a.length===4&&a.every(n=>Number.isInteger(n)&&n>=0)&&a[2]&&a[3]&&a[2]*a[3]<=1500))return fallback;
    return {widths,merges};
  }catch{return fallback;}
}
function sheetControls(table,bar,rows,separator,meta,update,draw){
  let r=0,c=0;
  const {widths,merges}=meta;
  function refresh(){update();draw();}
  function unmerge(){merges.length=0;}
  function shift(axis,index,delta){
    for(let i=merges.length-1;i>=0;i--){
      const m=merges[i];
      if(index<m[axis]||index===m[axis]&&delta>0)m[axis]+=delta;
      else if(index<m[axis]+m[axis+2])merges.splice(i,1);
    }
  }
  table.addEventListener('focusin',e=>{
    const cell=e.target.closest('td,th');
    if(cell){r=cell.parentNode.rowIndex;c=cell.cellIndex;}
  });
  function addRow(index){
    if((rows.length+2)*widths.length>1500)return message('表格已达上限。');
    shift(0,index,1);rows.splice(index,0,widths.map(()=>''));refresh();
  }
  function addCol(index){
    if((rows.length+1)*(widths.length+1)>1500)return message('表格已达上限。');
    shift(1,index,1);widths.splice(index,0,140);separator.splice(index,0,'---');rows.forEach(row=>row.splice(index,0,''));refresh();
  }
  function merge(h,w){
    if(!rows[r+h-1]||c+w>widths.length)return message('请先选择旁边有单元格的位置。');
    if(merges.some(([y,x,a,b])=>r<y+a&&r+h>y&&c<x+b&&c+w>x))return message('请先拆分已合并的单元格。');
    const y=r+h-1,x=c+w-1;
    if(rows[y][x]){rows[r][c]+=' '+rows[y][x];rows[y][x]='';}
    merges.push([r,c,h,w]);refresh();
  }
  const remove=bar.lastChild;bar.replaceChildren(node('span','表格'));
  const menu=node('select');menu.setAttribute('aria-label','表格操作');
  const commands={
    '下方插行':()=>addRow(r+1),'右侧插列':()=>addCol(c+1),
    '向右合并':()=>merge(1,2),'向下合并':()=>merge(2,1),
    '拆分全部':()=>{unmerge();refresh();},
    '删除本行':async()=>{if(!r)return message('请选中表头以外的行。');if(await ask('删除选中行？')){rows.splice(r,1);shift(0,r,-1);r=0;refresh();}},
    '删除本列':async()=>{if(widths.length>1&&await ask('删除选中列？')){widths.splice(c,1);separator.splice(c,1);rows.forEach(row=>row.splice(c,1));shift(1,c,-1);c=0;refresh();}}
  };
  menu.add(new Option('选中格操作',''));
  Object.keys(commands).forEach(label=>menu.add(new Option(label,label)));
  menu.onchange=()=>{const action=commands[menu.value];menu.value='';action?.();};
  bar.append(button('＋ 行',()=>addRow(rows.length)),button('＋ 列',()=>addCol(widths.length)),menu,remove);
  table.onpaste=e=>{
    const text=e.clipboardData.getData('text/plain');
    if(!text.includes('\t')&&!text.includes('\n'))return;
    e.preventDefault();
    const data=text.replace(/\r/g,'').replace(/\n$/,'').split('\n').map(x=>x.split('\t'));
    const cols=Math.max(widths.length,c+data.reduce((m,a)=>Math.max(m,a.length),0));
    if((Math.max(rows.length,r+data.length)+1)*cols>1500||text.length>100000)return message('表格过大，请分批粘贴。');
    for(let i=merges.length-1;i>=0;i--){
      const [y,x,h,w]=merges[i];
      if(data.some((row,j)=>r+j>=y&&r+j<y+h&&c<x+w&&c+row.length>x))merges.splice(i,1);
    }
    while(widths.length<cols){widths.push(140);separator.push('---');rows.forEach(row=>row.push(''));}
    data.forEach((row,i)=>{
      if(!rows[r+i])rows.push(widths.map(()=>''));
      row.forEach((v,j)=>rows[r+i][c+j]=v.replaceAll('|','&#124;'));
    });
    refresh();
  };
  table.onpointerdown=e=>{
    const handle=e.target.closest('.grip');if(!handle)return;
    const index=handle.parentNode.cellIndex,x=e.clientX,w=widths[index];
    handle.setPointerCapture(e.pointerId);
    handle.onpointermove=event=>{
      widths[index]=Math.round(Math.max(90,Math.min(640,w+event.clientX-x)));
      table.querySelectorAll('col')[index].style.width=widths[index]+'px';
      table.style.minWidth=widths.reduce((a,b)=>a+b,0)+'px';
    };
    handle.onlostpointercapture=()=>{handle.onpointermove=null;update();};
  };
}
