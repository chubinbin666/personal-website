// Portable, editable fenced blocks. Only the explicit sj-* types use the studio.
const studioTypes={
  math:['数学公式','\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}'],
  mind:['思维导图','mindmap\n  root((学习计划))\n    阅读\n      书单\n    实践\n      笔记'],
  flow:['流程图','flowchart TD\n  A[收集] --> B{已完成?}\n  B -->|是| C[归档]\n  B -->|否| D[继续处理]'],
  org:['组织架构图','flowchart TD\n  A[负责人] --> B[产品组]\n  A --> C[技术组]\n  C --> D[研发]'],
  timeline:['时间轴','timeline\n  title 成长记录\n  2025 : 开始学习\n  2026 : 第一次实践'],
  gantt:['甘特图','gantt\n  title 项目进度\n  dateFormat YYYY-MM-DD\n  section 计划\n  调研 :a, 2026-01-01, 3d\n  执行 :after a, 5d'],
  mermaid:['Mermaid','sequenceDiagram\n  用户->>工作台: 保存笔记\n  工作台-->>用户: 已保存'],
  board:['白板 / 手写','[]'],columns:['多栏排版','左栏内容\n:::栏\n右栏内容'],fold:['折叠内容','点击展开\n在这里写正文']
};
const studioKey=lang=>lang==='mermaid'?'mermaid':lang?.startsWith('sj-')&&Object.hasOwn(studioTypes,lang.slice(3))?lang.slice(3):null;
let diagramCount=0;
function renderStudio(host,key,source){
  host.className='studio-output';host.replaceChildren();
  if(key==='fold'||key==='columns'){
    const [head,...rest]=source.split('\n');
    const wrap=node(key==='fold'?'details':'div');host.append(wrap);
    if(key==='fold')wrap.append(node('summary',head||'展开内容'));
    else wrap.className='studio-columns';
    for(const part of key==='fold'?[rest.join('\n')]:source.split('\n:::栏\n')){
      const col=node('div');wrap.append(col);
      for(const line of part.split('\n')){
        const file=parseAttachment(line);
        if(file){const holder=node('div');col.append(holder);fetchFile(file.id,holder);continue;}
        const row=node('div');
        line.split(/(\*\*[^*]+\*\*)/).forEach((s,i)=>row.append(i%2?node('strong',s.slice(2,-2)):s));
        col.append(row);
      }
    }
    return;
  }
  if(key==='board'){
    const canvas=node('canvas');canvas.width=1000;canvas.height=620;host.append(canvas);
    try{paintBoard(canvas,JSON.parse(source));}catch{host.textContent='画布格式有误，请在源码中检查。';}
    return;
  }
  if(key==='math'){
    try{katex.render(source,host,{displayMode:true,output:'mathml',throwOnError:true,strict:'error',trust:false,maxExpand:400,maxSize:30});}
    catch{host.textContent='公式暂时无法显示，请检查 LaTeX 语法。';}
    return;
  }
  const id='sjgraph'+(++diagramCount);
  host.dataset.graph=id;
  if(source.length>12000||/%%\s*\{|^\s*---|<|(?:https?|data|javascript):/im.test(source)){
    host.textContent='请使用不含配置、外部资源或 HTML 的简短 Mermaid 图。';return;
  }
  host.textContent='正在绘图…';
  if(!window.mermaid){host.textContent="绘图组件未加载，请刷新页面。";return;}
  mermaid.render(id,source).then(({svg})=>{
    if(host.dataset.graph!==id||!host.isConnected)return;
    const img=node('img');img.alt=studioTypes[key][0];img.className='studio-graph';
    const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
    img.onload=img.onerror=()=>URL.revokeObjectURL(url);img.src=url;host.replaceChildren(img);
  }).catch(()=>{if(host.dataset.graph===id)host.textContent='绘图失败，请检查 Mermaid 语法。';});
}
function paintBoard(canvas,items){
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.lineJoin=ctx.lineCap='round';
  for(const item of items){
    if(!Array.isArray(item.points)||!item.points.length)continue;
    ctx.fillStyle=ctx.strokeStyle=item.color;ctx.lineWidth=item.width;
    const [x,y]=item.points[0],[u,v]=item.points.at(-1);
    if(item.tool==='text'){ctx.font='28px sans-serif';ctx.fillText(item.text,x,y);}
    else if(item.tool==='rect')ctx.strokeRect(x,y,u-x,v-y);
    else{
      ctx.beginPath();ctx.moveTo(x,y);
      if(item.tool==='line')ctx.lineTo(u,v);
      else for(const p of item.points)ctx.lineTo(p[0],p[1]);
      ctx.stroke();
    }
  }
}
function sketchEditor(box,source){
  const canvas=node('canvas');canvas.width=1000;canvas.height=620;canvas.className='sketch';
  const strokes=JSON.parse(source);
  const tool=selectBox('画笔工具',[['pen','手写'],['line','直线'],['rect','矩形'],['text','文字'],['erase','橡皮']], 'pen',v=>text.hidden=v!=='text');
  const color=inputBox('画笔颜色','#1850bc','color'),text=inputBox('文字内容');text.hidden=true;
  const size=selectBox('粗细',[['3','细'],['7','中'],['14','粗']],'7',()=>{});
  let path;
  const redraw=()=>paintBoard(canvas,strokes);
  function position(e){
    const r=canvas.getBoundingClientRect();return [Math.round((e.clientX-r.left)*1000/r.width),Math.round((e.clientY-r.top)*620/r.height)];
  }
  canvas.onpointerdown=e=>{
    if(!e.isPrimary)return;
    canvas.setPointerCapture(e.pointerId);
    path={tool:tool.value,width:tool.value==='erase'?30:+size.value,color:tool.value==='erase'?'#ffffff':color.value,points:[position(e)]};
    if(tool.value==='text')path.text=text.value;
    strokes.push(path);redraw();
  };
  canvas.onpointermove=e=>{
    if(!path||!e.isPrimary||path.tool==='text')return;
    if(['line','rect'].includes(path.tool))path.points[1]=position(e);
    else path.points.push(position(e));
    redraw();
  };
  canvas.onpointerup=canvas.onpointercancel=()=>path=null;
  box.append(groupRow(tool,size,color,button('撤销一笔',()=>{strokes.pop();redraw();}),button('导出 PNG',()=>canvas.toBlob(blob=>download(blob,'白板.png')))),text,canvas);
  redraw();return ()=>JSON.stringify(strokes);
}
function studioDialog(key,source=studioTypes[key][1],save){
  const box=panel(studioTypes[key][0]),body=$('body'),token=generation;
  const a=body.selectionStart,b=body.selectionEnd,original=body.value;
  const hint=node('p');let value;
  if(key==='board'){
    try{value=sketchEditor(box,source);}catch{box.append('画布格式有误，请检查源码。');return;}
  }else{
    const input=node('textarea'),preview=node('section');
    input.rows=7;input.value=source;input.setAttribute('aria-label','内容源码');value=()=>input.value;
    const help=key==='math'?'输入 LaTeX 表达式，无需美元符号。':key==='columns'?'用单独一行 :::栏 分栏，可插入已上传图片。':key==='fold'?'首行是折叠标题，下面是正文。':'编辑 Mermaid 文本，下方会显示图形。';
    box.append(node('p',help),input,preview);
    let delay;
    input.oninput=()=>{clearTimeout(delay);delay=setTimeout(()=>{if(preview.isConnected)renderStudio(preview,key,input.value);},380);};
    if(['columns','fold'].includes(key)){
      const files=splitDocument(original).filter(p=>p.type==='file');
      files.forEach((file,i)=>box.append(button('插入附件 '+(i+1),()=>{input.setRangeText('\n'+file.raw+'\n',input.selectionStart,input.selectionEnd,'end');input.oninput();})));
    }
    renderStudio(preview,key,source);
  }
  box.append(hint,button(save?'应用修改':'插入笔记',()=>{
    if(token!==generation||body.value!==original){hint.textContent='正文已改变，请重新打开。';return;}
    const text=value(),raw=fence+'sj-'+key+'\n'+text+'\n'+fence;
    if(text.includes(fence)||original.length-(save?source.length:b-a)+(save?text.length:raw.length+2)>body.maxLength){hint.textContent='内容太长或包含代码围栏，请精简后再试。';return;}
    closePanel();
    if(save)save(raw);
    else{body.setSelectionRange(a,b);insert('\n'+raw+'\n');}
  }));
}
function studioMenu(){
  const box=panel('插入内容');
  for(const [key,[name]] of Object.entries(studioTypes))box.append(button(name,()=>studioDialog(key)));
  box.append(button('导入 Excel 表格',importBook),button('字数、快捷键与水印',documentSettings));
}
function documentSettings(){
  const box=panel('文档工具'),text=$('body').value.replace(/^<!--sj:.*-->$/gm,'').replace(/^```sj-board\n.*\n```/gm,'');
  const count=Array.from(text.replace(/\s/g,'')).length;
  box.append(node('p',count+' 字符 · '+text.split('\n').filter(x=>x.trim()).length+' 段（按非空行） · 约 '+Math.ceil(count/350)+' 分钟阅读'));
  const mark=inputBox('水印文字（留空关闭）',prefs.watermark||'');mark.maxLength=32;
  box.append('本机阅读与打印水印',mark,node('p','快捷键使用 Ctrl / ⌘ + Shift + 字母。留空禁用。'));
  const entries=[['math','公式'],['board','白板'],['flow','流程图'],['columns','分栏'],['table','表格']].map(([key,label])=>{
    const input=inputBox(label,prefs.hotkeys?.[key]||'');input.maxLength=1;box.append(groupRow(label,input));return [key,input];
  });
  const hint=node('p');
  box.append(hint,button('保存设置',()=>{
    const pairs=entries.map(([k,el])=>[k,el.value.toLowerCase()]).filter(pair=>pair[1]);
    if(pairs.some(([,v])=>!/[a-z]/.test(v))||new Set(pairs.map(x=>x[1])).size!==pairs.length){hint.textContent='请输入不重复的英文字母。';return;}
    prefs.hotkeys=Object.fromEntries(pairs);prefs.watermark=mark.value.trim();persist();updatePaper();closePanel();
  }));
}
function richPaste(data){
  const html=data.getData('text/html');
  if(!html||html.length>1000000)return data.getData('text/plain');
  const t=node('template');t.innerHTML=html;
  function encode(n){
    if(n.nodeType===3)return n.data.replace(/\s+/g,' ');
    if(n.nodeType!==1||n.matches('script,style,noscript,iframe,object,svg,template'))return '';
    if(n.tagName==='BR')return '\n';
    if(n.tagName==='TABLE'){
      const rows=Array.from(n.rows,r=>Array.from(r.cells,c=>c.textContent.trim().replace(/\n/g,' ').replaceAll('|','&#124;')));
      if(!rows.length||!rows[0].length)return '';
      const width=Math.max(...rows.map(x=>x.length));
      rows.splice(1,0,Array(width).fill('---'));
      return '\n'+rows.map(row=>'| '+row.concat(Array(width-row.length).fill('')).join(' | ')+' |').join('\n')+'\n';
    }
    let s=Array.from(n.childNodes,encode).join('');
    if(!s.trim())return s;
    if(n.matches('strong,b')||Number(n.style.fontWeight)>=600)s='**'+s+'**';
    for(const [sel,key] of [['i,em','i'],['u','u'],['s,del','s'],['mark','mark'],['sup','sup'],['sub','sub']])if(n.matches(sel))s='<'+key+'>'+s+'</'+key+'>';
    if(n.matches('h1,h2,h3'))return '#'.repeat(+n.tagName[1])+' '+s.trim()+'\n';
    if(n.matches('li'))return (n.parentElement?.tagName==='OL'?(Array.from(n.parentElement.children).indexOf(n)+1)+'. ':'- ')+s.trim()+'\n';
    if(n.matches('blockquote'))return '> '+s.trim()+'\n';
    return n.matches('p,div,section')?s.trim()+'\n':s;
  }
  return Array.from(t.content.childNodes,encode).join('').trim()||data.getData('text/plain');
}
function paragraphMenu(row){
  const field=row.parentElement,body=$('body');
  const model=proseModel(field),index=Array.from(field.children).indexOf(row);
  const lines=model.text.split('\n'),line=lines[index];
  if(line===undefined)return;
  const box=panel('段落操作'),base=field.base(),token=generation;
  function commit(){
    if(!field.isConnected||token!==generation)return;
    const value=lines.join('\n');
    if(body.value.length-model.text.length+value.length>body.maxLength)return message('正文过长。');
    closePanel();body.setRangeText(value,base,base+model.text.length,'end');changed();buildEditor();
  }
  box.append(button('＋ 在下方插入',()=>{
    closePanel();const at=base+lines.slice(0,index+1).join('\n').length;body.setSelectionRange(at,at);studioMenu();
  }),button('复制此段',()=>{lines.splice(index,0,line);commit();}));
  for(const [label,d] of [['上移',-1],['下移',1]])if(lines[index+d]!==undefined)box.append(button(label,()=>{[lines[index],lines[index+d]]=[lines[index+d],lines[index]];commit();}));
  for(const [label,prefix] of [['正文',''],['一级标题','# '],['二级标题','## '],['列表','- '],['待办','- [ ] '],['引用','> ']])box.append(button(label,()=>{lines[index]=prefix+line.replace(prefixRE,'');commit();}));
  box.append(button('折叠此段',()=>{lines[index]=fence+'sj-fold\n'+line.slice(0,16)+'\n'+line+'\n'+fence;commit();}),
    button('删除此段',async()=>{if(await ask('删除这个段落？')){lines.splice(index,1);commit();}}));
}
function initStudio(){
  window.mermaid?.initialize({startOnLoad:false,securityLevel:'strict',theme:'neutral',htmlLabels:false,flowchart:{htmlLabels:false},suppressErrorRendering:true});
  $('studio').onclick=studioMenu;
  const plus=button('＋',()=>{if(current?.isConnected)paragraphMenu(current);});plus.id='block-plus';plus.hidden=true;
  plus.setAttribute('aria-label','段落操作');document.body.append(plus);
  let current;
  function locate(row){
    if(!row||!row.isConnected||!row.closest('#blocks')){plus.hidden=true;return;}
    current=row;
    const r=row.getBoundingClientRect();
    plus.style.left=Math.max(0,r.left-28)+'px';plus.style.top=r.top+'px';plus.hidden=r.top<96||r.top>innerHeight-40;
  }
  $('blocks').addEventListener('pointermove',e=>{if(e.pointerType==='mouse')locate(e.target.closest('.prose > div'));});
  $('blocks').addEventListener('click',e=>locate(e.target.closest('.prose > div')));
  $('blocks').addEventListener('contextmenu',e=>{
    const row=e.target.closest('.prose > div');
    if(row&&getSelection().isCollapsed){e.preventDefault();paragraphMenu(row);}
  });
  window.addEventListener('scroll',()=>plus.hidden=true,{passive:true});
  document.addEventListener('pointerdown',e=>{if(e.target!==plus)plus.hidden=true;});
  document.addEventListener('keydown',e=>{
    if(!e.target.closest('.prose,#body')||!e.shiftKey||!(e.ctrlKey||e.metaKey)||e.isComposing)return;
    const key=Object.keys(prefs.hotkeys||{}).find(k=>prefs.hotkeys[k]===e.key.toLowerCase());
    if(key){e.preventDefault();if(key==='table')insertBlock('table');else if(Object.hasOwn(studioTypes,key))studioDialog(key);}
  });
}
