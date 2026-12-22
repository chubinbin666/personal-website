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
const inks=['black', 'gray', 'red', 'orange', 'green', 'teal', 'blue', 'purple', 'pink'],highlights=['rose', 'peach', 'mark', 'mint', 'aqua', 'sky', 'lavender', 'blush', 'silver'];
function decorated(parent,value,depth=0){
  if(depth>10){parent.append(value);return;}
  const re=/<(sup|sub|i|u|s|black|red|orange|amber|green|teal|blue|purple|pink|gray|rose|peach|mark|mint|aqua|sky|lavender|blush|silver)>([^\n]+?)<\/\1>/g;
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
let selectedRun,brush=null;
function dismissPalette(){
  $('palette21').hidden=true;
  getSelection().removeAllRanges();
  selectedRun=null;
}
function showPalette(){
  const bar=$('palette21'),s=getSelection();
  if(!s.rangeCount||s.isCollapsed){bar.hidden=true;return;}
  const range=s.getRangeAt(0);
  const field=(range.commonAncestorContainer.nodeType===1?range.commonAncestorContainer:range.commonAncestorContainer.parentElement)?.closest('.prose');
  if(!field||!range.toString()){bar.hidden=true;return;}
  selectedRun={field,range:range.cloneRange(),reverse:s.anchorNode===range.endContainer&&s.anchorOffset===range.endOffset};
  const r=range.getBoundingClientRect(),v=window.visualViewport;
  if(r.bottom<(v?.offsetTop||0)||r.top>(v?.offsetTop||0)+(v?.height||innerHeight)){bar.hidden=true;return;}
  for(const b of bar.querySelectorAll('button[data-style]')){
    const key=b.dataset.style;
    const start=range.startContainer;
    const parent=(start.nodeType===1?start:start.parentElement)?.closest(key==='b'?'b':'[data-style='+key+']');
    b.setAttribute('aria-pressed',String(!!parent?.contains(range.endContainer)));
  }
  const left=v?.offsetLeft||0,top=v?.offsetTop||0;
  const bottom=top+(v?.height||innerHeight),width=v?.width||innerWidth;
  const format=$('format').getBoundingClientRect();
  const safe=Math.max(top+5,format.bottom+4);
  bar.hidden=false;bar.classList.remove('docked');
  bar.style.maxWidth=Math.max(1,width-10)+'px';
  const height=bar.offsetHeight;
  const above=r.top-height-14,below=r.bottom+14;
  let y;
  if(above>=safe)y=above;
  else if(below+height<=bottom-6)y=below;
  else if(r.top-top>=height+14)y=above;
  else{
    // Even a screen-long selection leaves the sticky format strip available.
    bar.classList.add('docked');
    y=Math.max(top,Math.min(format.top,bottom-bar.offsetHeight));
    if(y+bar.offsetHeight>r.top&&y<r.bottom){
      y=top;
      if(r.top>=top+bar.offsetHeight)y=r.top-bar.offsetHeight-2;
    }
  }
  bar.style.left=Math.max(left+5,Math.min(left+width-bar.offsetWidth-5,r.left))+'px';
  bar.style.top=y+'px';
}
// Offsets are local to each visible row. Prefixes and blank rows stay intact.
function rowRuns(row,range){
  function offset(container,index,fallback){
    if(!row.contains(container))return fallback;
    const before=document.createRange();
    before.selectNodeContents(row);before.setEnd(container,index);
    return before.toString().length;
  }
  const start=offset(range.startContainer,range.startOffset,0);
  const end=offset(range.endContainer,range.endOffset,row.textContent.length);
  const runs=[],walker=document.createTreeWalker(row,NodeFilter.SHOW_TEXT);
  let n,pos=0;
  while((n=walker.nextNode())){
    const styles=[];
    for(let p=n.parentElement;p!==row;p=p.parentElement){
      if(p.dataset.style)styles.push(p.dataset.style);
      else if(p.matches('b,strong'))styles.push('b');
    }
    const origin=pos,stop=origin+n.length;
    for(const cut of [start,end,stop]){
      if(cut<=pos||cut>stop)continue;
      runs.push({text:n.data.slice(pos-origin,cut-origin),styles:[...styles],selected:pos>=start&&pos<end});
      pos=cut;
    }
  }
  return runs;
}
function formatRow(row,runs,family,key,clear){
  const fragment=document.createDocumentFragment();
  let first,last,prev;
  for(const run of runs){
    let styles=run.styles;
    if(run.selected){
      if(key==='plain')styles=[];
      else if(key==='paint')styles=[...brush];
      else{
        styles=styles.filter(k=>!family.includes(k));
        if(!clear)styles.push(key);
      }
    }
    const signature=styles.join(',')+run.selected;
    if(prev?.signature===signature){prev.text.appendData(run.text);continue;}
    let el=document.createTextNode(run.text);
    prev={signature,text:el};
    if(run.selected){first??=el;last=el;}
    for(const k of [...styles.filter(k=>k!=='b'),...styles.filter(k=>k==='b')]){
      const wrap=node(k==='b'?'b':'span');
      if(k!=='b')wrap.dataset.style=k;
      wrap.append(el);el=wrap;
    }
    fragment.append(el);
  }
  return {row,first,last,fragment,previous:[...row.childNodes]};
}
function applyMark(key){
  if(!selectedRun?.field.isConnected||composing)return;
  const {field,range,reverse}=selectedRun;
  const rows=[];
  for(const row of field.children){
    if(!range.intersectsNode(row))continue;
    const runs=rowRuns(row,range);
    if(runs.some(r=>r.selected))rows.push({row,runs});
  }
  if(!rows.length)return;
  if(key==='copyStyle'){
    brush=rows[0].runs.find(r=>r.selected).styles.slice();
    $('brush').textContent='套用格式';
    message('选中另一段文字，再点「套用格式」。');return;
  }
  if(key==='paint'&&!brush)return;
  const family=highlights.includes(key)||key==='clearMark'?highlights:
    inks.includes(key)||key==='clearInk'?[...inks,'amber']:[key];
  const clear=key.startsWith('clear')||rows.every(({runs})=>runs.every(r=>!r.selected||r.styles.includes(key)));
  const edits=rows.map(({row,runs})=>formatRow(row,runs,family,key,clear));
  const x=scrollX,y=scrollY;
  for(const {row,fragment} of edits)row.replaceChildren(fragment);
  const body=$('body');
  if(body.value.length+proseModel(field).text.length-field.rawLength()>body.maxLength){
    for(const {row,previous} of edits)row.replaceChildren(...previous);
    return message('正文长度超限。');
  }
  const first=edits[0].first,last=edits.at(-1).last;
  const selection=getSelection();
  if(reverse)selection.setBaseAndExtent(last,last.length,first,0);
  else selection.setBaseAndExtent(first,0,last,last.length);
  // Save without refocusing the editor or starting keyboard caret tracking.
  field.syncFormat();
  if(key==='paint'){brush=null;$('brush').textContent='格式刷';}
  showPalette();
  function restore(){
    if(field.isConnected&&!selection.isCollapsed&&selection.anchorNode===(reverse?last:first)&&
      selection.focusNode===(reverse?first:last)&&scrollY!==y)window.scrollTo(x,y);
  }
  restore();requestAnimationFrame(()=>{restore();requestAnimationFrame(restore);});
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
    const guard=/\[\[附件:[^\]]+\]\]|<!--sj:[^\n]*?-->|<\/?(?:black|red|orange|amber|green|teal|blue|purple|pink|gray|rose|peach|mark|mint|aqua|sky|lavender|blush|silver|i|s|u)>/g;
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
  const actions=node('div');bar.append(actions);
  for(const [k,label] of Object.entries({b:'加粗',i:'斜体',u:'下划线',s:'删除线'})){
    const b=button(label,()=>applyMark(k));b.dataset.style=k;actions.append(b);
  }
  for(const [key,label] of [['sup','上标'],['sub','下标']]){
    const b=button(label,()=>applyMark(key));b.dataset.style=key;actions.append(b);
  }
  const painter=button('格式刷',()=>applyMark(brush?'paint':'copyStyle'));painter.id='brush';
  const close=button('×',dismissPalette);close.setAttribute('aria-label','关闭格式栏');
  actions.append(painter,button('清格式',()=>applyMark('plain')),close);
  for(const keys of [highlights,inks]){
    const bg=keys===highlights,line=node('div');
    line.append(button(bg?'取消高亮':'默认字色',()=>applyMark(bg?'clearMark':'clearInk')));
    keys.forEach((key,i)=>{
      const label=(bg?'高亮':'字色')+(bg?'红橙黄绿青蓝紫粉灰':'黑灰红橙绿青蓝紫粉')[i];
      const b=button(bg?'':'A',()=>applyMark(key));
      b.dataset.style=key;b.title=label;b.setAttribute('aria-label',label);line.append(b);
    });
    bar.append(line);
  }
  bar.onpointerdown=e=>e.preventDefault();
  document.addEventListener('selectionchange',showPalette);
  let retry;
  function refresh(){
    clearTimeout(retry);
    requestAnimationFrame(showPalette);
    retry=setTimeout(showPalette,160);
  }
  // Some touch keyboards leave only a caret after a double tap.
  let lastTap;
  function selectWord(target){
    const s=getSelection(),n=s.focusNode;
    if(composing||!s.isCollapsed||n?.nodeType!==3||!target.closest('.prose')?.contains(n)||!Intl.Segmenter)return;
    const index=Math.min(s.focusOffset,n.length-1);
    if(index<0)return;
    const words=new Intl.Segmenter('zh',{granularity:'word'}).segment(n.data);
    let word=words.containing(index);
    if(!word?.isWordLike&&index>0)word=words.containing(index-1);
    if(word?.isWordLike)s.setBaseAndExtent(n,word.index,n,word.index+word.segment.length);
  }
  document.addEventListener('dblclick',e=>selectWord(e.target));
  document.addEventListener('touchend',e=>{
    const t=e.changedTouches[0],row=e.target.closest('.prose > div');
    if(!row||!t||e.touches.length){lastTap=null;return;}
    const now=performance.now();
    if(lastTap?.row===row&&now-lastTap.time<350&&Math.hypot(lastTap.x-t.clientX,lastTap.y-t.clientY)<16){
      lastTap=null;
      setTimeout(()=>{if(row.isConnected&&getSelection().focusNode&&row.contains(getSelection().focusNode))selectWord(row);},60);
    }else lastTap={row,x:t.clientX,y:t.clientY,time:now};
  },{passive:true});
  for(const event of ['pointerup','touchend','dblclick','keyup']){
    document.addEventListener(event,e=>{
      if(e.target.closest('.prose'))refresh();
    },{passive:true});
  }
  function reposition(){
    if(getSelection().isCollapsed)return;
    bar.hidden=true;clearTimeout(retry);
    retry=setTimeout(showPalette,90);
  }
  window.addEventListener('scroll',reposition,{passive:true});
  visualViewport?.addEventListener('resize',refresh);
  visualViewport?.addEventListener('scroll',refresh);
  document.addEventListener('pointerdown',e=>{
    if(!bar.contains(e.target)){bar.hidden=true;clearTimeout(retry);}
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!bar.hidden)dismissPalette();});
  $('undo').onclick=()=>stepEdit(-1);$('redo').onclick=()=>stepEdit(1);
  $('find').onclick=searchBody;
  document.addEventListener('keydown',e=>{
    if(locked(active)||$('desk').hidden||document.querySelector('dialog[open]')||!e.target.closest('article')||!(e.ctrlKey||e.metaKey))return;
    const k=e.key.toLowerCase();
    if(k==='z'||k==='y'){e.preventDefault();stepEdit(k==='y'||e.shiftKey?1:-1);}
    if(k==='f'){e.preventDefault();searchBody();}
  });
  let frame;
  window.addEventListener('scroll',()=>{
    if(!user||!active||$('preview').hidden||(mobileLayout.matches&&$('desk').dataset.view!=='detail'))return;
    const key=readingKey(),y=scrollY;
    clearTimeout(frame);
    frame=setTimeout(()=>{try{localStorage.setItem(key,y);}catch{}},160);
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
    box.append(button(folder?'文件夹外观':'图标与封面',()=>customize(item,folder)));
    if(folder)box.append(button('在此目录搜索',()=>{folderScope=item.id;scopeOnly=true;closePanel();render();$('search').focus();}));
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
    const {widths,merges,view}=JSON.parse(text.slice(7,-3));
    if(widths.length!==cols||!widths.every(n=>Number.isInteger(n)&&n>=90&&n<=640)||!Array.isArray(merges)||merges.length>750)return fallback;
    if(!merges.every(a=>Array.isArray(a)&&a.length===4&&a.every(n=>Number.isInteger(n)&&n>=0)&&a[2]&&a[3]&&a[2]*a[3]<=1500))return fallback;
    return {widths,merges,view:view&&typeof view==='object'&&!Array.isArray(view)?view:{}};
  }catch{return fallback;}
}
function sheetControls(table,bar,rows,separator,meta,update,draw){
  let r=0,c=0;
  const {widths,merges}=meta;
  function refresh(){update();draw();}
  function unmerge(){merges.length=0;}
  function shift(axis,index,delta){
    shiftSheetView(meta.view,axis,index,delta);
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
  bar.append(button('＋ 行',()=>addRow(rows.length)),button('＋ 列',()=>addCol(widths.length)),menu,button('表格工具',()=>sheetSettings(table,rows,meta,r,c,refresh)),remove);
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
    const edge=e.target.closest(".row-grip");
    if(edge){
      const tr=edge.closest("tr"),index=tr.rowIndex,y=e.clientY,h=tr.offsetHeight;
      meta.view??={};meta.view.heights??={};
      edge.setPointerCapture(e.pointerId);
      edge.onpointermove=ev=>{const n=Math.round(Math.max(36,Math.min(300,h+ev.clientY-y)));meta.view.heights[index]=n;tr.style.height=n+"px";};
      edge.onlostpointercapture=()=>{edge.onpointermove=null;update();};return;
    }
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
